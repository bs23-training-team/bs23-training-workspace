import { Injectable, Logger } from '@nestjs/common';

import {
    GenerationFailureKind,
    GenerationProviderError,
    type GenerationProvider,
    type GenerationProviderRequest,
    type GenerationProviderResponse,
} from './generation-provider.port.js';

/** The default remote endpoint and model. E03 uses the same provider. */
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
/** `gpt-4o-mini` kept returning fewer than the 15 questions a quiz needs; this one returns them all. */
const DEFAULT_MODEL = 'openai/gpt-4.1-mini';
/** A 15-question quiz with explanations takes 30 to 50 seconds to write. */
const DEFAULT_TIMEOUT_MS = 120_000;

/**
 * The provider that talks to OpenRouter.
 *
 * ## Why it is shaped like this
 *
 * It follows E03's `assessment/openrouter.ts` conventions: a JSON-mode chat completion, an
 * `AbortSignal.timeout`, and a raw `unknown` result. The two differences that matter:
 *
 * - The API key is read from the environment **inside** the provider and is never logged, never
 *   returned and never part of an error message.
 * - A provider failure is translated into a {@link GenerationProviderError} that says whether a
 *   retry could help. E03's helper throws a plain `Error`, which tells the caller nothing about
 *   whether to try again.
 */
@Injectable()
export class OpenRouterGenerationProvider implements GenerationProvider {
    private readonly logger = new Logger(OpenRouterGenerationProvider.name);

    constructor(
        private readonly apiKey: string | undefined = process.env.OPENROUTER_API_KEY,
        // `||`, not `??`: `.env.example` ships the variable empty, which means "the default".
        private readonly model: string = process.env.E05_GENERATION_MODEL || DEFAULT_MODEL,
        private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
    ) {}

    /** Whether this provider can actually be used. A missing key means the mock is used instead. */
    get isConfigured(): boolean {
        return typeof this.apiKey === 'string' && this.apiKey.length > 0;
    }

    async generate(request: GenerationProviderRequest): Promise<GenerationProviderResponse> {
        if (!this.apiKey) {
            // A permanent failure: no key will not appear while the request is running.
            throw new GenerationProviderError(
                GenerationFailureKind.PERMANENT,
                'No AI provider is configured for assignment generation.',
            );
        }

        const started = performance.now();

        try {
            const content = await this.requestJson(request);
            this.logger.log(
                `Assignment generation completed in ${Math.round(performance.now() - started)} ms ` +
                    `(prompt ${request.promptVersion}).`,
            );
            return { content, provider: 'openrouter', model: this.model };
        } catch (error) {
            if (error instanceof GenerationProviderError) {
                throw error;
            }
            this.logger.warn(
                `Assignment generation failed after ${Math.round(performance.now() - started)} ms.`,
            );
            // The provider's own message is kept off the error the caller sees. It is logged by
            // Nest's own error handling, and it may name internal hosts.
            throw new GenerationProviderError(
                GenerationFailureKind.TRANSIENT,
                'The AI provider could not be reached.',
            );
        }
    }

    private async requestJson(request: GenerationProviderRequest): Promise<unknown> {
        const response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json',
            },
            signal: AbortSignal.timeout(this.timeoutMs),
            body: JSON.stringify({
                model: this.model,
                response_format: { type: 'json_object' },
                messages: request.messages,
            }),
        });

        if (!response.ok) {
            // 429 and 5xx are worth another try; 4xx is not.
            const transient = response.status === 429 || response.status >= 500;
            throw new GenerationProviderError(
                transient
                    ? GenerationFailureKind.TRANSIENT
                    : GenerationFailureKind.PERMANENT,
                'The AI provider rejected the request.',
            );
        }

        const result = (await response.json()) as {
            choices?: { message?: { content?: unknown } }[];
        };
        const content = result?.choices?.[0]?.message?.content;

        if (typeof content !== 'string') {
            throw new GenerationProviderError(
                GenerationFailureKind.TRANSIENT,
                'The AI provider returned no content.',
            );
        }

        // The remote model was asked for a JSON object, but what comes back is still text: it is
        // parsed here and handed on as `unknown` for the validator to judge.
        try {
            return JSON.parse(content) as unknown;
        } catch {
            throw new GenerationProviderError(
                GenerationFailureKind.TRANSIENT,
                'The AI provider returned a malformed response.',
            );
        }
    }
}
