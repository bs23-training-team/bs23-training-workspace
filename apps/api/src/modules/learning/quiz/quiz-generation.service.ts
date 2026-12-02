import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import { hashLessonContent } from '../content/lesson-content.port.js';
import {
    GENERATION_PROVIDER,
    GenerationProviderError,
    type GenerationProvider,
} from '../generation/generation-provider.port.js';

import { QuizGroundingError, validateQuizGrounding } from './quiz-grounding.js';
import { QuizValidationError, validateQuizContent, type QuizContent } from './quiz-output.js';
import {
    QUIZ_JOB_VERSION,
    QuizPromptService,
    type QuizPromptTemplate,
} from './quiz-prompt.service.js';
import { buildQuizPlan, type QuizPlan } from './quiz-plan.js';

/**
 * How many times the provider may be called for one quiz batch.
 *
 * The same bound as the assignment generation: enough to ride out a transient failure and one
 * malformed answer, small enough that a broken prompt does not burn a provider's quota.
 */
export const MAX_QUIZ_GENERATION_ATTEMPTS = 3;

/**
 * The most lesson content that is sent to the provider.
 *
 * A training lesson is a few thousand characters, so 20,000 characters is well past what an
 * ordinary lesson needs and well within what a provider will accept in one request. It is a
 * bound on the **request**, not on the lesson: the grounding check still sees the whole lesson.
 */
export const MAX_QUIZ_LESSON_CONTENT = 20_000;

/**
 * What a quiz generation produced.
 *
 * It is the **content** of a batch, not a question set: no `QuestionSet`, `Question` or
 * `QuestionOption` row is created here. Turning it into E03's rows is E03's work.
 */
export interface QuizGenerationResult {
    /** The validated questions, in order. */
    questions: QuizContent['questions'];
    /** How many questions the batch holds. */
    totalCount: number;
    /** How many `THEORETICAL` questions the batch holds. */
    theoreticalCount: number;
    /** How many `ANALYTICAL` questions the batch holds. */
    analyticalCount: number;
    /** The marks the whole batch is worth. */
    totalMarks: number;
    /** The provider that produced it. */
    provider: string;
    /** The model of that provider. */
    model: string;
    /** The version of the prompt that was used. */
    promptVersion: string;
    /** The version of the job shape that was used. */
    jobVersion: string;
    /** The version of the plan the batch was validated against. */
    planVersion: string;
    /** The hash of the lesson content the batch was made from. */
    contentHash: string;
}

/**
 * The quiz generation engine.
 *
 * ## The flow
 *
 * ```
 *   request → validate input → resolve prompt → call provider → parse
 *           → structural validation → grounding validation → typed result
 * ```
 *
 * ## The batch is all or nothing
 *
 * A batch that fails either validation is rejected **entirely**. The failure carries **no
 * questions and zero counts**, so a caller that does not check the status cannot mistake a
 * rejected batch for a small one. There is no partial batch and no repair pass.
 *
 * ## What this service does not do
 *
 * It does not persist anything, and it does not create E03's rows. The quiz it produces is E05's
 * content, offered to E03 as a request (see `quiz-set-request.port.ts`).
 */
@Injectable()
export class QuizGenerationService {
    private readonly logger = new Logger(QuizGenerationService.name);

    /**
     * The results of the generations that have finished, by request key.
     *
     * **In-memory and per-process**: it stops the same request from generating twice inside one
     * API process. It is not durable, and a durable, cross-process guarantee needs a table and a
     * unique index on `(workspaceId, lessonId, kind, idempotencyKey)`, which is E11 schema work.
     */
    private readonly results = new Map<string, QuizGenerationResult>();

    /** The generations that are running, by request key. */
    private readonly inFlight = new Map<string, Promise<QuizGenerationResult>>();

    constructor(
        @Inject(GENERATION_PROVIDER) private readonly provider: GenerationProvider,
        private readonly prompts: QuizPromptService,
    ) {}

    /**
     * Generate a batch of questions for a lesson.
     *
     * @throws BadRequestException when the request is not usable.
     * @throws QuizValidationError when the batch did not pass the structural validation.
     * @throws QuizGroundingError when a question was not grounded in the lesson.
     * @throws Error when the provider could not produce a batch.
     */
    async generate(
        request: {
            lessonId: string;
            lessonTitle: string;
            lessonContent: string;
            sourceEventId?: string | null;
        },
        options: { workspaceId: string; idempotencyKey?: string } = { workspaceId: '' },
    ): Promise<QuizGenerationResult> {
        this.requireRequest(request);
        this.requireWorkspace(options.workspaceId);

        const key = this.requestKey(options.workspaceId, request, options.idempotencyKey);

        // The same request, twice, in one process: the second call waits for the first.
        const running = this.inFlight.get(key);
        if (running) {
            this.logger.log(`Reusing the quiz generation already running for ${key}.`);
            return running;
        }

        // The same request, once already finished: the finished result is returned as it is.
        const finished = this.results.get(key);
        if (finished) {
            this.logger.log(`Reusing the finished quiz generation for ${key}.`);
            return finished;
        }

        const work = this.run(request).then(
            (result) => {
                this.results.set(key, result);
                return result;
            },
            (error: unknown) => {
                // A failed generation is not cached: the next call may succeed.
                throw error;
            },
        );

        this.inFlight.set(key, work);

        try {
            return await work;
        } finally {
            this.inFlight.delete(key);
        }
    }

    /** Whether a request key has a finished result. */
    hasResult(
        workspaceId: string,
        request: { lessonId: string; lessonTitle: string; lessonContent: string },
        idempotencyKey?: string,
    ): boolean {
        return this.results.has(this.requestKey(workspaceId, request, idempotencyKey));
    }

    /** Forget the cached results. A test uses it. */
    clearResults(): void {
        this.results.clear();
    }

    // ------------------------------------------------------------------
    // The flow
    // ------------------------------------------------------------------

    /**
     * Run the generation, with the bounded retries.
     *
     * The last failure is preserved: when every attempt is used up, the error that is raised is
     * the reason of the final attempt.
     */
    private async run(request: {
        lessonId: string;
        lessonTitle: string;
        lessonContent: string;
    }): Promise<QuizGenerationResult> {
        const built = this.prompts.build({
            lessonTitle: request.lessonTitle,
            lessonContent: this.boundedContent(request.lessonContent),
        });

        const contentHash = this.contentHash(request);

        let lastError: unknown;

        for (let attempt = 1; attempt <= MAX_QUIZ_GENERATION_ATTEMPTS; attempt += 1) {
            try {
                const response = await this.provider.generate({
                    kind: 'ASSIGNMENT',
                    messages: built.messages,
                    promptVersion: built.promptVersion,
                    jobVersion: QUIZ_JOB_VERSION,
                });

                // The structural validation and the grounding validation both reject the whole
                // batch. There is no partial result.
                const content = validateQuizContent(response.content, built.plan);
                validateQuizGrounding(content, request.lessonContent);

                return {
                    questions: content.questions,
                    totalCount: content.totalCount,
                    theoreticalCount: content.theoreticalCount,
                    analyticalCount: content.analyticalCount,
                    totalMarks: content.totalMarks,
                    provider: response.provider,
                    model: response.model,
                    promptVersion: built.promptVersion,
                    jobVersion: QUIZ_JOB_VERSION,
                    planVersion: built.plan.version,
                    contentHash,
                };
            } catch (error) {
                lastError = error;

                if (!this.isRetryable(error)) {
                    throw this.asServiceError(error);
                }

                this.logger.warn(
                    `Quiz generation attempt ${attempt} of ${MAX_QUIZ_GENERATION_ATTEMPTS} failed: ${this.reasonOf(error)}`,
                );
            }
        }

        throw this.asServiceError(lastError);
    }

    /**
     * Whether a failure is worth another attempt.
     *
     * A provider failure is retryable when the provider said it was transient. A validation
     * failure is retryable: a model that produced a malformed batch may produce a good one next
     * time, and the retry is bounded anyway.
     *
     * A malformed *request* is never retryable: the same input will fail the same way.
     */
    private isRetryable(error: unknown): boolean {
        if (error instanceof GenerationProviderError) {
            return error.retryable;
        }
        if (error instanceof QuizValidationError || error instanceof QuizGroundingError) {
            return true;
        }
        return false;
    }

    /**
     * Turn the failure into the error the caller sees.
     *
     * The message is sanitized: it says what went wrong, and never what the provider said about
     * it.
     */
    private asServiceError(error: unknown): Error {
        if (
            error instanceof GenerationProviderError ||
            error instanceof QuizValidationError ||
            error instanceof QuizGroundingError
        ) {
            return error;
        }
        return error instanceof Error ? error : new Error('The quiz generation failed.');
    }

    /** A short, safe description of a failure, for the log. */
    private reasonOf(error: unknown): string {
        if (
            error instanceof GenerationProviderError ||
            error instanceof QuizValidationError ||
            error instanceof QuizGroundingError
        ) {
            return error.message;
        }
        return 'An unexpected error.';
    }

    /** Reject a request that cannot produce a batch. */
    private requireRequest(request: {
        lessonId: string;
        lessonTitle: string;
        lessonContent: string;
    }): void {
        if (!request || typeof request !== 'object') {
            throw new BadRequestException('A quiz generation request is required.');
        }
        if (typeof request.lessonId !== 'string' || !request.lessonId.trim()) {
            throw new BadRequestException('A lesson is required.');
        }
        if (typeof request.lessonTitle !== 'string' || !request.lessonTitle.trim()) {
            throw new BadRequestException('A lesson title is required.');
        }
        if (typeof request.lessonContent !== 'string' || !request.lessonContent.trim()) {
            throw new BadRequestException('Lesson content is required.');
        }
    }

    /** A generation belongs to a workspace. A request without one is refused. */
    private requireWorkspace(workspaceId: string): void {
        if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
            throw new BadRequestException('A workspace is required.');
        }
    }

    /**
     * The lesson content as it is sent to the provider.
     *
     * The content is cut to a length that a training lesson fits inside comfortably, so that a
     * lesson that is far too long — or a caller who sends a megabyte of text as "a lesson" — does
     * not turn into an unbounded request to the provider.
     *
     * The cut is made **here**, and not in the prompt service, because this is where the provider
     * is called: the grounding check still runs against the **full** content, so a question is
     * still judged against the whole lesson rather than against its first few thousand
     * characters.
     */
    private boundedContent(lessonContent: string): string {
        if (lessonContent.length <= MAX_QUIZ_LESSON_CONTENT) {
            return lessonContent;
        }
        return `${lessonContent.slice(0, MAX_QUIZ_LESSON_CONTENT)}\n\n[the lesson was cut here]`;
    }

    /**
     * The hash of the lesson content the run was based on.
     *
     * It is the **same hash** the assignment generation records: the SHA-256 of the markdown
     * alone, and not of the lesson id, the title or the prompt. That is what lets an assignment
     * and a quiz made from the same lesson carry the same `contentHash`, and it is what E03's
     * `QuestionSet.contentVersion` holds.
     */
    private contentHash(request: { lessonContent: string }): string {
        return hashLessonContent(request.lessonContent);
    }

    /** The key that identifies "the same generation". */
    private requestKey(
        workspaceId: string,
        request: { lessonId: string; lessonContent: string },
        idempotencyKey?: string,
    ): string {
        const scope = idempotencyKey?.trim()
            ? `key:${idempotencyKey.trim()}`
            : `content:${this.contentHash(request as never)}`;
        return `${workspaceId} ${request.lessonId} QUIZ ${scope}`;
    }
}

export { buildQuizPlan };
export type { QuizPlan, QuizPromptTemplate };
