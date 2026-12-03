import { afterEach, describe, expect, it, vi } from 'vitest';

import { OpenRouterGenerationProvider } from './openrouter-generation.provider.js';

const REQUEST = { kind: 'ASSIGNMENT' as const, messages: [], promptVersion: 'p', jobVersion: 'j' };
const answer = () => new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }));

describe('OpenRouterGenerationProvider', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('allows two minutes and uses the default model when the variable is empty', async () => {
        vi.stubEnv('E05_GENERATION_MODEL', '');
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        const fetch = vi.fn().mockResolvedValue(answer());
        vi.stubGlobal('fetch', fetch);

        const result = await new OpenRouterGenerationProvider('key').generate(REQUEST);

        expect(timeout).toHaveBeenCalledWith(120_000);
        expect(result.model).toBe('openai/gpt-4.1-mini');
        expect(JSON.parse(fetch.mock.calls[0]![1].body as string).model).toBe('openai/gpt-4.1-mini');
    });
});
