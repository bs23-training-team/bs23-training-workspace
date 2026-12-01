import { Injectable } from '@nestjs/common';

import {
    QuizGatewayError,
    type QuizActor,
    type QuizAnswer,
    type QuizAttemptView,
    type QuizGateway,
    type QuizView,
} from './quiz-gateway.port.js';

/**
 * The quiz gateway that runs while E03 exposes no service to call.
 *
 * ## What it is
 *
 * A deterministic, in-memory implementation of the interface E05 needs from E03. It holds quizzes
 * and attempts in the memory of the API process and applies the rules E03's own service would
 * apply: the attempt limit, the workspace check, and the ownership check on an attempt.
 *
 * It is used in the tests, and it is what the API runs with until E03 exports a course-quiz
 * service.
 *
 * ## What it is not
 *
 * It is **not** an E03 implementation and it does not replace one. The `QuestionSet`,
 * `Question`, `Attempt` and `Response` rows in E03's schema section remain E03's, and this file
 * creates no table, no migration and no duplicate model. When E03 exports its service, the
 * adapter swaps to it and this file goes away.
 */
@Injectable()
export class InMemoryQuizGateway implements QuizGateway {
    private readonly quizzes = new Map<string, QuizView>();
    private readonly attempts = new Map<string, QuizAttemptView>();
    private readonly answers = new Map<string, QuizAnswer[]>();

    private counter = 0;

    /** Register a quiz. A test uses it to set up a topic with a quiz. */
    registerQuiz(quiz: QuizView): void {
        this.quizzes.set(quiz.questionSetId, quiz);
    }

    /** The quizzes that are registered. A test uses it to check the setup. */
    registeredQuizIds(): string[] {
        return [...this.quizzes.keys()];
    }

    async findQuizForModule(actor: QuizActor, moduleId: string): Promise<QuizView | null> {
        for (const quiz of this.quizzes.values()) {
            if (quiz.moduleId === moduleId) {
                return quiz;
            }
        }
        return null;
    }

    async startAttempt(actor: QuizActor, questionSetId: string): Promise<QuizAttemptView> {
        const quiz = this.quizzes.get(questionSetId);
        if (!quiz) {
            throw new QuizGatewayError('This quiz is not available.', 404);
        }

        const existing = [...this.attempts.values()].filter(
            (attempt) =>
                attempt.questionSetId === questionSetId && attempt.userId === actor.userId,
        );

        if (existing.length >= quiz.attemptLimit) {
            throw new QuizGatewayError(
                'The number of attempts for this quiz has been reached.',
                409,
            );
        }

        this.counter += 1;
        const now = new Date().toISOString();
        const attempt: QuizAttemptView = {
            id: `attempt_${this.counter.toString(36).padStart(6, '0')}`,
            questionSetId,
            userId: actor.userId,
            attemptNo: existing.length + 1,
            status: 'IN_PROGRESS',
            finalScore: null,
            isFinalised: false,
            startedAt: now,
            submittedAt: null,
        };

        this.attempts.set(attempt.id, attempt);
        return attempt;
    }

    async submitAttempt(
        actor: QuizActor,
        attemptId: string,
        answers: QuizAnswer[],
    ): Promise<QuizAttemptView> {
        const attempt = this.requireOwnAttempt(actor, attemptId);

        if (attempt.isFinalised) {
            throw new QuizGatewayError('This attempt has already been handed in.', 409);
        }

        this.answers.set(attempt.id, answers);

        const submittedAt = new Date().toISOString();
        const updated: QuizAttemptView = {
            ...attempt,
            status: 'SUBMITTED',
            finalScore: 0,
            // The attempt is handed in, so it is closed: a second hand-in is refused.
            isFinalised: true,
            submittedAt,
        };
        this.attempts.set(attempt.id, updated);
        return updated;
    }

    async findAttempt(actor: QuizActor, attemptId: string): Promise<QuizAttemptView | null> {
        const attempt = this.attempts.get(attemptId);
        if (!attempt || attempt.userId !== actor.userId) {
            return null;
        }
        return attempt;
    }

    async listAttempts(actor: QuizActor, questionSetId: string): Promise<QuizAttemptView[]> {
        return [...this.attempts.values()]
            .filter(
                (attempt) =>
                    attempt.questionSetId === questionSetId && attempt.userId === actor.userId,
            )
            .sort((left, right) => right.attemptNo - left.attemptNo);
    }

    /** The answers that were handed in for an attempt. A test uses it. */
    submittedAnswers(attemptId: string): QuizAnswer[] {
        return this.answers.get(attemptId) ?? [];
    }

    /**
     * An attempt must belong to the trainee who asks for it, and to no one else.
     *
     * This is the ownership check E03's own service would apply. E05 applies it again on its own
     * side because the rule is about the trainee, not about E03's storage.
     */
    private requireOwnAttempt(actor: QuizActor, attemptId: string): QuizAttemptView {
        const attempt = this.attempts.get(attemptId);
        if (!attempt) {
            throw new QuizGatewayError('This attempt does not exist.', 404);
        }
        if (attempt.userId !== actor.userId) {
            throw new QuizGatewayError('This attempt does not exist.', 404);
        }
        return attempt;
    }
}
