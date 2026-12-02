import { Inject, Injectable } from '@nestjs/common';

import {
    QUIZ_GATEWAY,
    QuizGatewayError,
    type QuizActor,
    type QuizAnswer,
    type QuizAttemptView,
    type QuizGateway,
    type QuizView,
} from './quiz-gateway.port.js';

/**
 * What E05 offers a trainee for the quiz of a topic.
 *
 * It is E05's own shape, not E03's: the trainee reads it through the roadmap, and E05 decides
 * what of the quiz the trainee may see. The question set itself stays E03's.
 */
export interface TopicQuizResult {
    /** The topic the quiz belongs to. */
    moduleId: string;
    /** The quiz, or null when the topic has none. */
    quiz: QuizView | null;
    /** The trainee's attempts of this quiz, newest first. */
    attempts: QuizAttemptView[];
}

/**
 * The quiz part of the roadmap, as E05 offers it.
 *
 * ## What this service does
 *
 * It gives a trainee the quiz of a topic, lets them start an attempt, hand in their answers and
 * read the status of an attempt. Every one of those calls goes through E03's interface: this
 * service holds no quiz data of its own and makes no decision about grading.
 *
 * ## What it deliberately does not do
 *
 * It does not write to E03's tables, it does not re-implement E03's attempt limit or its
 * lifecycle, and it does not turn a quiz result into a mastery. The mastery of a topic is set
 * when an assessment is finalised (FR-ASM-06), and a provisional attempt does not count
 * (SRS EXAM-03).
 */
@Injectable()
export class QuizService {
    constructor(
        @Inject(QUIZ_GATEWAY) private readonly gateway: QuizGateway,
    ) {}

    /** The quiz of a topic, with the trainee's attempts of it. */
    async getTopicQuiz(actor: QuizActor, moduleId: string): Promise<TopicQuizResult> {
        const quiz = await this.gateway.findQuizForModule(actor, moduleId);
        const attempts = quiz
            ? await this.attemptsOf(actor, quiz.questionSetId)
            : [];

        return { moduleId, quiz, attempts };
    }

    /** Start an attempt of the quiz of a topic. */
    async startAttempt(actor: QuizActor, moduleId: string): Promise<QuizAttemptView> {
        const quiz = await this.requireQuiz(actor, moduleId);
        return this.gateway.startAttempt(actor, quiz.questionSetId);
    }

    /** Hand in the answers of an attempt. */
    async submitAttempt(
        actor: QuizActor,
        attemptId: string,
        answers: QuizAnswer[],
    ): Promise<QuizAttemptView> {
        return this.gateway.submitAttempt(actor, attemptId, answers);
    }

    /**
     * The status of one attempt of the trainee.
     *
     * An attempt that does not exist, or that belongs to another trainee, is a **404** and not an
     * empty answer: "there is no such attempt of yours" is what the caller is told. Answering
     * `200 null` would say the same thing more weakly, and would make a client that forgets to
     * check for `null` look as though the attempt had no status at all.
     */
    async getAttempt(actor: QuizActor, attemptId: string): Promise<QuizAttemptView> {
        const attempt = await this.gateway.findAttempt(actor, attemptId);
        if (!attempt) {
            throw new QuizGatewayError('This attempt does not exist.', 404);
        }
        return attempt;
    }

    /** The attempts of the trainee for a quiz, newest first. */
    private async attemptsOf(
        actor: QuizActor,
        questionSetId: string,
    ): Promise<QuizAttemptView[]> {
        return this.gateway.listAttempts(actor, questionSetId);
    }

    /** The quiz of a topic, or a failure when the topic has none. */
    private async requireQuiz(actor: QuizActor, moduleId: string): Promise<QuizView> {
        const quiz = await this.gateway.findQuizForModule(actor, moduleId);
        if (!quiz) {
            throw new QuizGatewayError('This topic has no quiz.', 404);
        }
        return quiz;
    }
}
