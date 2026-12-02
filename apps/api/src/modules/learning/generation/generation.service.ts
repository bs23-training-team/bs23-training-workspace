import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    OnModuleDestroy,
} from '@nestjs/common';

import type { LessonGenerationRequest, LessonGenerationResult } from '@bs23/contracts';

import { hashLessonContent } from '../content/lesson-content.port.js';
import {
    GENERATION_PROVIDER,
    GenerationProviderError,
    type GenerationProvider,
} from './generation-provider.port.js';
import {
    GenerationValidationError,
    validateAssignmentContent,
} from './generation-output.js';
import {
    GENERATION_JOB_VERSION,
    GenerationPromptService,
} from './generation-prompt.service.js';

/**
 * How many times the provider may be called for one generation.
 *
 * This is the job's attempt limit, and it matches `maxAttempts` on
 * `LessonGenerationRecordDto`. It is **not** the trainee's submission limit, which is
 * `maxSubmissions` on `LessonAssignmentDto`.
 *
 * Three attempts is enough to ride out a transient failure and one malformed answer, and small
 * enough that a broken prompt does not burn a provider's quota.
 */
export const MAX_GENERATION_ATTEMPTS = 3;

/**
 * The generation engine.
 *
 * ## The flow
 *
 * ```
 *   request → validate input → resolve prompt → call provider → parse
 *           → validate the content → typed result
 * ```
 *
 * Every step is allowed to fail, and every failure is reported as itself: a provider failure is
 * not a validation failure, and an invalid request is neither.
 *
 * ## What this service does not do
 *
 * It does not persist anything. The job row (`LessonGenerationRecordDto`) and the assignment it
 * produces are written by the assignment service, because there is no table for them yet — see
 * the report. This service produces the content and the metadata that describe how it was
 * produced.
 */
@Injectable()
export class GenerationService implements OnModuleDestroy {
    private readonly logger = new Logger(GenerationService.name);

    /**
     * The results of the generations that are in flight or have finished, by request key.
     *
     * This is **in-memory and per-process**. It stops the same request from generating twice
     * inside one API process. It is not durable: a restart empties it, and a second API process
     * does not see it. A durable, cross-process guarantee needs a table and a unique index on
     * `(workspaceId, lessonId, kind, idempotencyKey)`, which is E11 schema work.
     */
    private readonly results = new Map<string, LessonGenerationResult>();

    /** The generations that are running, by request key. */
    private readonly inFlight = new Map<string, Promise<LessonGenerationResult>>();

    constructor(
        @Inject(GENERATION_PROVIDER) private readonly provider: GenerationProvider,
        private readonly prompts: GenerationPromptService,
    ) {}

    onModuleDestroy(): void {
        this.results.clear();
        this.inFlight.clear();
    }

    /**
     * Generate the assignment for a lesson.
     *
     * The request carries no workspace: the caller supplies it separately, because identity comes
     * from the session and not from the body (docs/architecture.md §3.3 rule 7).
     *
     * @throws BadRequestException when the request is not usable.
     * @throws ServiceUnavailableException when the provider could not produce an assignment.
     */
    async generate(
        request: LessonGenerationRequest,
        options: { workspaceId: string; idempotencyKey?: string } = {
            workspaceId: '',
        },
    ): Promise<LessonGenerationResult> {
        this.requireRequest(request);
        this.requireWorkspace(options.workspaceId);

        const key = this.requestKey(options.workspaceId, request, options.idempotencyKey);

        // The same request, twice, in one process: the second call waits for the first and then
        // gets its result, rather than calling the provider a second time.
        const running = this.inFlight.get(key);
        if (running) {
            this.logger.log(`Reusing the generation already running for ${key}.`);
            return running;
        }

        // The same request, once already finished: the finished result is returned as it is.
        const finished = this.results.get(key);
        if (finished) {
            this.logger.log(`Reusing the finished generation for ${key}.`);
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

    /** Whether a request key has a finished result. A test and a PM route use it. */
    hasResult(workspaceId: string, request: LessonGenerationRequest, idempotencyKey?: string) {
        return this.results.has(this.requestKey(workspaceId, request, idempotencyKey));
    }

    /** Forget the cached results. A test uses it; the module uses it on shutdown. */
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
     * the reason of the final attempt, not a generic "it failed".
     */
    private async run(request: LessonGenerationRequest): Promise<LessonGenerationResult> {
        const built = this.prompts.build(
            {
                lessonTitle: request.lessonTitle,
                lessonContent: request.lessonContent,
            },
            this.promptVersionOf(request),
        );

        const contentHash = this.contentHash(request);

        let lastError: unknown;

        for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS; attempt += 1) {
            try {
                const response = await this.provider.generate({
                    kind: request.kind,
                    messages: built.messages,
                    promptVersion: built.promptVersion,
                    jobVersion: GENERATION_JOB_VERSION,
                });

                const content = validateAssignmentContent(response.content);

                return {
                    kind: request.kind,
                    content,
                    provider: response.provider,
                    model: response.model,
                    promptVersion: built.promptVersion,
                    jobVersion: GENERATION_JOB_VERSION,
                    contentHash,
                };
            } catch (error) {
                lastError = error;

                if (!this.isRetryable(error)) {
                    throw this.asServiceError(error);
                }

                this.logger.warn(
                    `Assignment generation attempt ${attempt} of ${MAX_GENERATION_ATTEMPTS} failed: ${this.reasonOf(error)}`,
                );
            }
        }

        throw this.asServiceError(lastError);
    }

    /**
     * Whether a failure is worth another attempt.
     *
     * A provider failure is retryable when the provider said it was transient. A validation
     * failure is retryable once: a model that produced a malformed answer may produce a good one
     * next time, and the retry is bounded by the attempt limit anyway.
     *
     * A malformed *request* is never retryable: the same input will fail the same way.
     */
    private isRetryable(error: unknown): boolean {
        if (error instanceof GenerationProviderError) {
            return error.retryable;
        }
        if (error instanceof GenerationValidationError) {
            return true;
        }
        return false;
    }

    /**
     * Turn the failure into the error the caller sees.
     *
     * The message is the sanitized one: it says what went wrong, and never what the provider
     * said about it.
     */
    private asServiceError(error: unknown): Error {
        if (error instanceof GenerationProviderError) {
            return new Error(error.message);
        }
        if (error instanceof GenerationValidationError) {
            return new Error(error.message);
        }
        // Anything else is a bug rather than a provider problem, and it is reported as such
        // rather than being disguised as a provider failure.
        return error instanceof Error ? error : new Error('The generation failed.');
    }

    /** A short, safe description of a failure, for the log. */
    private reasonOf(error: unknown): string {
        if (error instanceof GenerationProviderError) {
            return error.message;
        }
        if (error instanceof GenerationValidationError) {
            return error.message;
        }
        return 'An unexpected error.';
    }

    // ------------------------------------------------------------------
    // The input
    // ------------------------------------------------------------------

    /** Reject a request that cannot produce an assignment. */
    private requireRequest(request: LessonGenerationRequest): void {
        if (!request || typeof request !== 'object') {
            throw new BadRequestException('A generation request is required.');
        }
        if (request.kind !== 'ASSIGNMENT') {
            throw new BadRequestException('Only assignment generation is supported.');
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
        if (
            request.sourceEventId !== null &&
            typeof request.sourceEventId !== 'string'
        ) {
            throw new BadRequestException('The source event must be a string or null.');
        }
    }

    /** A generation belongs to a workspace. A request without one is refused. */
    private requireWorkspace(workspaceId: string): void {
        if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
            throw new BadRequestException('A workspace is required.');
        }
    }

    /**
     * The prompt version to use.
     *
     * The request does not name one: it is resolved from the prompt service, which is the only
     * place that knows which versions exist.
     */
    private promptVersionOf(_request: LessonGenerationRequest): string | undefined {
        return undefined;
    }

    /**
     * The hash of the lesson content the run was based on.
     *
     * It is the SHA-256 of the **markdown alone**, and not of the lesson id, the title or the
     * prompt. That is what lets an assignment and a quiz made from the same lesson carry the
     * same hash, and it is what binds a piece of generated content to the text E04 holds:
     * when E04 overwrites that text, the hash changes.
     */
    private contentHash(request: LessonGenerationRequest): string {
        return hashLessonContent(request.lessonContent);
    }

    /**
     * The key that identifies "the same generation".
     *
     * With an idempotency key, two requests with the same key are the same request. Without one,
     * two requests for the same lesson, kind and content are the same request — which is what
     * stops a double click from generating twice.
     */
    private requestKey(
        workspaceId: string,
        request: LessonGenerationRequest,
        idempotencyKey?: string,
    ): string {
        const scope = idempotencyKey?.trim()
            ? `key:${idempotencyKey.trim()}`
            : `content:${this.contentHash(request)}`;
        return `${workspaceId} ${request.lessonId} ${request.kind} ${scope}`;
    }
}
