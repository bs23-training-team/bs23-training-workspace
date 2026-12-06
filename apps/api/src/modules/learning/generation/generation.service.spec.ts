import { BadRequestException } from '@nestjs/common';

import type { LessonGenerationRequest } from '@bs23/contracts';

import {
    GenerationFailureKind,
    GenerationProviderError,
    type GenerationProvider,
    type GenerationProviderRequest,
    type GenerationProviderResponse,
} from './generation-provider.port.js';
import { validateAssignmentContent } from './generation-output.js';
import {
    DEFAULT_ASSIGNMENT_PROMPT_VERSION,
    GenerationPromptService,
} from './generation-prompt.service.js';
import { GenerationService, MAX_GENERATION_ATTEMPTS } from './generation.service.js';
import { MockGenerationProvider } from './mock-generation.provider.js';

const REQUEST: LessonGenerationRequest = {
    lessonId: 'lesson-1',
    kind: 'ASSIGNMENT',
    sourceEventId: null,
    lessonTitle: 'Retries and idempotency',
    lessonContent: 'A lesson about how a retry works and why an idempotency key matters.',
};

const VALID_OUTPUT = {
    instructions: 'Write a note about the retry.',
    deliverables: [{ title: 'Note', description: 'A markdown file.' }],
    outcome: 'The trainee can explain a retry.',
    rubric: {
        criteria: [
            {
                criterion: 'Explains the retry',
                description: 'Names the trigger and the effect.',
                marks: 10,
                weight: 1,
            },
        ],
        totalMarks: 10,
    },
};

/** A provider that records what it was asked and returns a scripted outcome. */
class ScriptedProvider implements GenerationProvider {
    readonly requests: GenerationProviderRequest[] = [];

    constructor(
        private readonly outcomes: unknown[],
    ) {}

    async generate(request: GenerationProviderRequest): Promise<GenerationProviderResponse> {
        this.requests.push(request);
        const outcome = this.outcomes[this.requests.length - 1] ?? this.outcomes.at(-1);
        if (outcome instanceof Error) {
            throw outcome;
        }
        return { content: outcome, provider: 'scripted', model: 'scripted-v1' };
    }
}

describe('GenerationService', () => {
    let prompts: GenerationPromptService;

    beforeEach(() => {
        prompts = new GenerationPromptService();
    });

    const serviceWith = (provider: GenerationProvider) =>
        new GenerationService(provider, prompts);

    // ------------------------------------------------------------------
    // Success
    // ------------------------------------------------------------------

    it('generates a valid assignment and reports how it was produced', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        const result = await service.generate(REQUEST, { workspaceId: 'ws1' });

        expect(result.kind).toBe('ASSIGNMENT');
        expect(result.content.instructions).toBe('Write a note about the retry.');
        expect(result.content.deliverables).toHaveLength(1);
        expect(result.content.rubric.criteria[0].marks).toBe(10);
        expect(result.content.rubric.totalMarks).toBe(10);
        expect(result.provider).toBe('scripted');
        expect(result.model).toBe('scripted-v1');
        expect(result.promptVersion).toBe(DEFAULT_ASSIGNMENT_PROMPT_VERSION);
        expect(result.jobVersion).toBe('assignment-job.v1');
        expect(result.contentHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('sends the lesson and the title to the provider', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        await serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' });

        const messages = provider.requests[0].messages;
        expect(messages[0].role).toBe('system');
        expect(messages[1].role).toBe('user');
        expect(messages[1].content).toContain('Retries and idempotency');
        expect(messages[1].content).toContain('an idempotency key matters');
    });

    it('accepts a contract-shaped output with several criteria', async () => {
        const provider = new ScriptedProvider([
            {
                instructions: 'Do the work.',
                deliverables: [
                    { title: 'One', description: 'First thing.' },
                    { title: 'Two', description: 'Second thing.' },
                ],
                outcome: 'The trainee can do the work.',
                rubric: {
                    criteria: [
                        { criterion: 'A', description: 'a', marks: 3, weight: 0.25 },
                        { criterion: 'B', description: 'b', marks: 3, weight: 0.25 },
                        { criterion: 'C', description: 'c', marks: 3, weight: 0.25 },
                        { criterion: 'D', description: 'd', marks: 3, weight: 0.25 },
                    ],
                    totalMarks: 12,
                },
            },
        ]);

        const result = await serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' });
        expect(result.content.deliverables).toHaveLength(2);
        expect(result.content.rubric.criteria).toHaveLength(4);
        expect(result.content.rubric.totalMarks).toBe(12);
    });

    // ------------------------------------------------------------------
    // Validation
    // ------------------------------------------------------------------

    it('rejects malformed output instead of returning it as a success', async () => {
        const provider = new ScriptedProvider(['not an object']);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/not usable/);
    });

    it('rejects output that is missing a required field', async () => {
        const provider = new ScriptedProvider([{ ...VALID_OUTPUT, outcome: undefined }]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/content\.outcome/);
    });

    it('rejects an empty deliverables list', async () => {
        const provider = new ScriptedProvider([
            { ...VALID_OUTPUT, deliverables: [] },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/content\.deliverables/);
    });

    it('rejects a rubric whose marks do not add up to the total', async () => {
        const provider = new ScriptedProvider([
            {
                ...VALID_OUTPUT,
                rubric: {
                    criteria: [
                        { criterion: 'A', description: 'a', marks: 5, weight: 1 },
                    ],
                    totalMarks: 10,
                },
            },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/totalMarks/);
    });

    it('rejects a rubric whose weights do not add up to 1', async () => {
        const provider = new ScriptedProvider([
            {
                ...VALID_OUTPUT,
                rubric: {
                    criteria: [
                        { criterion: 'A', description: 'a', marks: 5, weight: 0.5 },
                        { criterion: 'B', description: 'b', marks: 5, weight: 0.2 },
                    ],
                    totalMarks: 10,
                },
            },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/weights that add up to 1/);
    });

    it('rejects an invalid enum value for the kind', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        await expect(
            serviceWith(provider).generate(
                { ...REQUEST, kind: 'QUIZ' as never },
                { workspaceId: 'ws1' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('rejects an unsupported field in the generated content', async () => {
        const provider = new ScriptedProvider([
            { ...VALID_OUTPUT, answerKey: ['a'] },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/unsupported field/);
    });

    it('rejects a negative weight', async () => {
        const provider = new ScriptedProvider([
            {
                ...VALID_OUTPUT,
                rubric: {
                    criteria: [
                        { criterion: 'A', description: 'a', marks: 10, weight: -1 },
                    ],
                    totalMarks: 10,
                },
            },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/weight/);
    });

    it('rejects a criterion that repeats another', async () => {
        const provider = new ScriptedProvider([
            {
                ...VALID_OUTPUT,
                rubric: {
                    criteria: [
                        { criterion: 'Same', description: 'a', marks: 5, weight: 0.5 },
                        { criterion: 'same', description: 'b', marks: 5, weight: 0.5 },
                    ],
                    totalMarks: 10,
                },
            },
        ]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow(/repeat a criterion/);
    });

    // ------------------------------------------------------------------
    // Retries
    // ------------------------------------------------------------------

    it('retries a transient provider failure and succeeds', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.TRANSIENT,
                'The AI provider is unavailable.',
            ),
            VALID_OUTPUT,
        ]);
        const service = serviceWith(provider);

        const result = await service.generate(REQUEST, { workspaceId: 'ws1' });

        expect(result.content.instructions).toBe('Write a note about the retry.');
        expect(provider.requests).toHaveLength(2);
    });

    it('retries a malformed answer and succeeds', async () => {
        const provider = new ScriptedProvider([{ instructions: 'no rubric' }, VALID_OUTPUT]);
        const service = serviceWith(provider);

        const result = await service.generate(REQUEST, { workspaceId: 'ws1' });

        expect(result.content.rubric.totalMarks).toBe(10);
        expect(provider.requests).toHaveLength(2);
    });

    it('stops after the attempt limit and reports the final reason', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.TRANSIENT,
                'The AI provider is unavailable.',
            ),
        ]);
        const service = serviceWith(provider);

        await expect(
            service.generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow('The AI provider is unavailable.');

        expect(provider.requests).toHaveLength(MAX_GENERATION_ATTEMPTS);
    });

    it('does not retry a permanent provider failure', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.PERMANENT,
                'The AI provider rejected the request.',
            ),
        ]);
        const service = serviceWith(provider);

        await expect(
            service.generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow('The AI provider rejected the request.');

        expect(provider.requests).toHaveLength(1);
    });

    it('does not retry an invalid request', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        await expect(
            service.generate({ ...REQUEST, lessonContent: '  ' }, { workspaceId: 'ws1' }),
        ).rejects.toThrow(BadRequestException);
        expect(provider.requests).toHaveLength(0);
    });

    // ------------------------------------------------------------------
    // Idempotency
    // ------------------------------------------------------------------

    it('returns the same result for a repeated idempotency key without calling the provider again', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        const first = await service.generate(REQUEST, {
            workspaceId: 'ws1',
            idempotencyKey: 'req-1',
        });
        const second = await service.generate(REQUEST, {
            workspaceId: 'ws1',
            idempotencyKey: 'req-1',
        });

        expect(second).toEqual(first);
        expect(provider.requests).toHaveLength(1);
    });

    it('treats the same lesson and content as the same generation without a key', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        await service.generate(REQUEST, { workspaceId: 'ws1' });
        await service.generate(REQUEST, { workspaceId: 'ws1' });

        expect(provider.requests).toHaveLength(1);
    });

    it('does not share a result across workspaces', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        await service.generate(REQUEST, { workspaceId: 'ws1' });
        await service.generate(REQUEST, { workspaceId: 'ws2' });

        expect(provider.requests).toHaveLength(2);
    });

    it('generates once for two concurrent requests with the same key', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        const service = serviceWith(provider);

        const [first, second] = await Promise.all([
            service.generate(REQUEST, { workspaceId: 'ws1', idempotencyKey: 'req-1' }),
            service.generate(REQUEST, { workspaceId: 'ws1', idempotencyKey: 'req-1' }),
        ]);

        expect(first).toEqual(second);
        expect(provider.requests).toHaveLength(1);
    });

    it('does not cache a failed generation', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.PERMANENT,
                'The AI provider rejected the request.',
            ),
        ]);
        const service = serviceWith(provider);

        await expect(
            service.generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow();
        await expect(
            service.generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow();
        // Two calls, two provider calls: the failure was not remembered as a result.
        expect(provider.requests).toHaveLength(2);
    });

    it('succeeds on a later call after an earlier failure', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.PERMANENT,
                'The AI provider rejected the request.',
            ),
            VALID_OUTPUT,
        ]);
        const service = serviceWith(provider);

        await expect(
            service.generate(REQUEST, { workspaceId: 'ws1' }),
        ).rejects.toThrow();

        const second = await service.generate(REQUEST, { workspaceId: 'ws1' });
        expect(second.content.rubric.totalMarks).toBe(10);
    });

    // ------------------------------------------------------------------
    // Errors
    // ------------------------------------------------------------------

    it('does not leak the provider message into the error', async () => {
        const provider = new ScriptedProvider([
            new GenerationProviderError(
                GenerationFailureKind.PERMANENT,
                'The AI provider rejected the request.',
                'openrouter 401 for key sk-live-SECRET on host internal-1.corp',
            ),
        ]);
        const service = serviceWith(provider);

        const error = await service
            .generate(REQUEST, { workspaceId: 'ws1' })
            .then(() => null)
            .catch((raised: unknown) => raised as Error);

        expect(error).toBeInstanceOf(Error);
        expect(error?.message).not.toContain('SECRET');
        expect(error?.message).not.toContain('internal-1.corp');
        expect(error?.message).toBe('The AI provider rejected the request.');
    });

    it('does not quote the raw provider output in a validation error', async () => {
        const provider = new ScriptedProvider([
            {
                ...VALID_OUTPUT,
                instructions: 'SECRET LESSON TEXT',
                deliverables: 'not an array',
            },
        ]);
        const service = serviceWith(provider);

        const error = await service
            .generate(REQUEST, { workspaceId: 'ws1' })
            .then(() => null)
            .catch((raised: unknown) => raised as Error);

        expect(error).toBeInstanceOf(Error);
        expect(error?.message).not.toContain('SECRET LESSON TEXT');
        expect(error?.message).toContain('content.deliverables');
    });

    it('requires a workspace', async () => {
        const provider = new ScriptedProvider([VALID_OUTPUT]);
        await expect(
            serviceWith(provider).generate(REQUEST, { workspaceId: '' }),
        ).rejects.toThrow(BadRequestException);
    });
});

describe('GenerationPromptService', () => {
    it('uses the default version when none is asked for', () => {
        const prompts = new GenerationPromptService();
        const built = prompts.build({ lessonTitle: 'T', lessonContent: 'C' });
        expect(built.promptVersion).toBe(DEFAULT_ASSIGNMENT_PROMPT_VERSION);
    });

    it('records the version that was used', () => {
        const prompts = new GenerationPromptService();
        prompts.register({
            version: 'assignment.v2',
            kind: 'ASSIGNMENT',
            system: 'new system',
            user: () => 'new user',
        });


        const built = prompts.build({ lessonTitle: 'T', lessonContent: 'C' }, 'assignment.v2');
        expect(built.promptVersion).toBe('assignment.v2');
        expect(built.messages[0].content).toBe('new system');
    });

    it('does not let a version be replaced', () => {
        const prompts = new GenerationPromptService();
        expect(() =>
            prompts.register({
                version: DEFAULT_ASSIGNMENT_PROMPT_VERSION,
                kind: 'ASSIGNMENT',
                system: 'other',
                user: () => 'other',
            }),
        ).toThrow(/already registered/);
    });

    it('falls back to the default for an unknown version', () => {
        const prompts = new GenerationPromptService();
        const built = prompts.build({ lessonTitle: 'T', lessonContent: 'C' }, 'assignment.v99');
        expect(built.promptVersion).toBe(DEFAULT_ASSIGNMENT_PROMPT_VERSION);
    });

    it('states the output format in the system prompt', () => {
        const prompts = new GenerationPromptService();
        const built = prompts.build({ lessonTitle: 'T', lessonContent: 'C' });
        expect(built.messages[0].content).toContain('totalMarks');
        expect(built.messages[0].content).toContain('deliverables');
        expect(built.messages[0].content).toContain('weight');
    });
});

describe('MockGenerationProvider', () => {
    it('produces a valid assignment without a network call', async () => {
        const provider = new MockGenerationProvider();
        const response = await provider.generate({
            kind: 'ASSIGNMENT',
            messages: [
                { role: 'system', content: 'system' },
                { role: 'user', content: 'Lesson title: Retries\n\nbody' },
            ],
            promptVersion: 'assignment.v1',
            jobVersion: 'assignment-job.v1',
        });

        const content = validateAssignmentContent(response.content);
        expect(content.outcome).toContain('Retries');
        expect(provider.callCount).toBe(1);
    });
});
