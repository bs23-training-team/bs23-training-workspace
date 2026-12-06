import { HttpException } from '@nestjs/common';

/**
 * The E05 boundary over E03's quiz engine.
 *
 * ## The state of the integration, stated plainly
 *
 * **E03 does not currently expose an interface that E05 can call.** This is not a matter of
 * wiring: the `AssessmentModule` in `apps/api/src/modules/assessment/assessment.module.ts` has no
 * `exports:` array, so none of its providers are importable by another module. Every route E03
 * exposes lives under `/assessment/intakes/:id/...` and operates on `ExpertiseVersion` — an
 * intake and skills assessment — not on the course-level `QuestionSet` that E05's roadmap
 * quizzes would use.
 *
 * The course-quiz models do exist in the schema (`QuestionSet`, `Question`, `QuestionOption`,
 * `Attempt`, `Response`, all in E03's section), but **no service reads or writes them** for a
 * course quiz: the only code anywhere that touches `prisma.attempt` is
 * `apps/api/src/modules/reports/reports.aggregator.ts`, which reads attempts for a report.
 *
 * So the honest position is:
 *
 * - E05 **consumes** quizzes; it never owns them. The models stay E03's.
 * - The agreed direction is one-way: *"E05 mounts E03 exams"*. E05 writes no `QuestionSet`,
 *   `Question`, `QuestionOption`, `Attempt` or `Response` row.
 * - Until E03 exports a course-quiz service, E05 talks to this port, and the port has a
 *   deterministic implementation for the tests.
 *
 * ## What E03 has to provide for this to go live
 *
 * A service exported from `AssessmentModule`, with at least:
 *
 * - `findQuizForModule(workspaceId, moduleId)` — the published `QuestionSet` of a topic;
 * - `startAttempt(workspaceId, userId, questionSetId)` — an `Attempt` row, honouring
 *   `attemptLimit`;
 * - `submitAttempt(workspaceId, userId, attemptId, responses)` — the graded `Attempt`;
 * - `findAttempt(workspaceId, userId, attemptId)` — the status and the result.
 *
 * Each of those must apply E03's own rules: the attempt limit, the workspace check, the
 * lifecycle of an attempt, and the exclusion of provisional attempts from mastery
 * (SRS EXAM-03). E05 must not re-implement them.
 */

/** Who is asking E03 for a quiz. */
export interface QuizActor {
    /** The trainee's id. */
    userId: string;
    /** The workspace the quiz belongs to. */
    workspaceId: string;
    /** The role of the caller. A quiz is only taken by a trainee. */
    role: 'USER';
}

/** One question of a quiz, as E05 shows it to a trainee. */
export interface QuizQuestionView {
    id: string;
    type: string;
    text: string;
    /** The options of the question, without saying which one is correct. */
    options: { id: string; text: string }[];
}

/** The quiz of a topic, as E05 shows it to a trainee. */
export interface QuizView {
    /** The id of the `QuestionSet`. It is E03's. */
    questionSetId: string;
    title: string;
    /** The topic the quiz belongs to. */
    moduleId: string;
    /** How long the quiz may take, in minutes. */
    durationMin: number;
    /** How many times the quiz may be attempted. */
    attemptLimit: number;
    /** The questions, in order. */
    questions: QuizQuestionView[];
}

/** One answer to one question. */
export interface QuizAnswer {
    questionId: string;
    /** The chosen option, for a multiple-choice question. */
    selectedOptionId?: string;
    /** The written answer, for a short-answer question. */
    answerText?: string;
}

/** A running attempt of a quiz. */
export interface QuizAttemptView {
    id: string;
    questionSetId: string;
    userId: string;
    /** The workspace the attempt belongs to. */
    workspaceId: string;
    /** The attempt number for this `(userId, questionSetId)`. */
    attemptNo: number;
    /** The status, as E03 reports it. */
    status: string;
    /** The score, once the attempt has been graded. */
    finalScore: number | null;
    /** Whether E03 has finalised the attempt. */
    isFinalised: boolean;
    startedAt: string;
    submittedAt: string | null;
}

/** The DI token of the {@link QuizGateway} port. */
export const QUIZ_GATEWAY = Symbol('E05_QUIZ_GATEWAY');

/**
 * The quiz interface of E03, as E05 needs it.
 *
 * Every method is scoped to a workspace and a trainee. E05 never passes a workspace it did not
 * get from the session.
 */
export interface QuizGateway {
    /** The published quiz of a topic, or null when the topic has none. */
    findQuizForModule(actor: QuizActor, moduleId: string): Promise<QuizView | null>;

    /** Start an attempt of a quiz. */
    startAttempt(actor: QuizActor, questionSetId: string): Promise<QuizAttemptView>;

    /** Hand in the answers of an attempt, and get the graded attempt back. */
    submitAttempt(
        actor: QuizActor,
        attemptId: string,
        answers: QuizAnswer[],
    ): Promise<QuizAttemptView>;

    /** The status of an attempt. */
    findAttempt(actor: QuizActor, attemptId: string): Promise<QuizAttemptView | null>;

    /**
     * The attempts the trainee has made of a quiz, newest first.
     *
     * E03's own service would offer this alongside `findAttempt`; it is listed separately because
     * a trainee's attempt history is part of the roadmap, not of a single attempt.
     */
    listAttempts(actor: QuizActor, questionSetId: string): Promise<QuizAttemptView[]>;
}

/**
 * The quiz interface failed.
 *
 * The message is safe to show: it says what could not be done, not what E03's internals said.
 *
 * ## Why it is an `HttpException`
 *
 * The failures E05 expects are **domain** failures, not crashes: a topic has no quiz, the attempt
 * limit is reached, an attempt belongs to someone else. Each of them has a meaning in HTTP — 404,
 * 409, 400 — and each of them must reach the caller as that status. A plain `Error` would leave
 * NestJS's exception filter with nothing but a 500, which says "the server broke" for what are
 * in fact ordinary, expected outcomes.
 *
 * So the error carries its status, and it *is* an `HttpException`: NestJS maps it to that status
 * without any further wiring, and the message reaches the client unchanged.
 */
export class QuizGatewayError extends HttpException {
    constructor(
        message: string,
        /** The HTTP status the failure maps to. */
        readonly httpStatus: number = 502,
    ) {
        super(message, httpStatus);
        this.name = 'QuizGatewayError';
    }
}
