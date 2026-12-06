import type { LessonGenerationKind } from '@bs23/contracts';

/**
 * The AI provider that produces the content of a lesson assignment.
 *
 * ## Why this is a port
 *
 * The generation orchestration must not know which AI service produced the text. E03's
 * `openRouterJson` is one implementation; a deterministic mock is another. Both are reached
 * through this interface, so the orchestration, the prompt service and the validator are all
 * testable without a network call and without an API key.
 *
 * The provider returns **untrusted** output. It is `unknown` on purpose: the provider hands back
 * whatever the remote model produced, and the validator is the only thing that decides whether
 * that is a usable assignment. A provider that is handed a typed return type will encourage
 * callers to trust it.
 *
 * ## The failure contract
 *
 * A provider throws {@link GenerationProviderError} to report a failure. The error says whether
 * the failure is **transient** (worth retrying) or **permanent** (not worth retrying), and it
 * carries a message that is safe to show to a PM. The raw provider message never leaves this
 * module: it is logged server-side and reduced to a sanitized form here.
 */
export interface GenerationProviderRequest {
    /** The kind of content being generated. `ASSIGNMENT` is the only kind E05 generates. */
    kind: LessonGenerationKind;
    /** The fully-built prompt messages, system first. */
    messages: GenerationPromptMessage[];
    /** The version of the prompt that was used, so the provider can report it back. */
    promptVersion: string;
    /** The version of the job shape that was used. */
    jobVersion: string;
}

/**
 * One message of a prompt.
 *
 * The same shape E03 sends to the provider (`assessment/openrouter.ts`), so the two modules can
 * share an HTTP client without E05 inventing a second message format.
 */
export interface GenerationPromptMessage {
    role: 'system' | 'user';
    content: string;
}

/**
 * What a provider gives back.
 *
 * `content` is the raw, unparsed model output. `provider` and `model` identify what produced it,
 * and they are recorded on the generation job.
 */
export interface GenerationProviderResponse {
    /** The raw provider output. Untrusted: it may be a string of JSON, or anything else. */
    content: unknown;
    /** Which provider produced the content, e.g. 'openrouter'. */
    provider: string;
    /** Which model of that provider, e.g. 'openai/gpt-4o-mini'. */
    model: string;
}

/**
 * Why a provider call failed, and whether it is worth trying again.
 *
 * `TRANSIENT` covers the failures that a retry can fix: a timeout, a rate limit, a 5xx. A
 * malformed answer is **not** a provider failure — it is a validation failure, and the
 * orchestration decides separately whether that is retryable.
 */
export enum GenerationFailureKind {
    /** The call may succeed if it is tried again. */
    TRANSIENT = 'TRANSIENT',
    /** The call will not succeed if it is tried again. */
    PERMANENT = 'PERMANENT',
}

/**
 * A provider failure, already sanitized.
 *
 * The `message` is safe to record on the job and to show a PM. It never contains the API key,
 * the raw request, or the provider's stack trace.
 */
export class GenerationProviderError extends Error {
    constructor(
        readonly kind: GenerationFailureKind,
        message: string,
        /** The provider's own words. Server-side only: it is logged, never returned. */
        readonly providerMessage?: string,
    ) {
        super(message);
        this.name = 'GenerationProviderError';
    }

    /** Whether trying again could succeed. */
    get retryable(): boolean {
        return this.kind === GenerationFailureKind.TRANSIENT;
    }
}

/**
 * The provider port.
 *
 * The injection token is {@link GENERATION_PROVIDER}, so a test can supply a mock without
 * touching the orchestration.
 */
export interface GenerationProvider {
    /**
     * Produce the content for one generation.
     *
     * The implementation either resolves with a response, or rejects with a
     * {@link GenerationProviderError}. It must not resolve with a "failed" response: a provider
     * that cannot produce content fails loudly.
     */
    generate(request: GenerationProviderRequest): Promise<GenerationProviderResponse>;
}

/** The DI token of the {@link GenerationProvider} port. */
export const GENERATION_PROVIDER = Symbol('E05_GENERATION_PROVIDER');
