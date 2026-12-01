import { Injectable } from '@nestjs/common';

import { significantWords } from '../quiz/quiz-grounding.js';

import {
    GenerationFailureKind,
    GenerationProviderError,
    type GenerationProvider,
    type GenerationProviderRequest,
    type GenerationProviderResponse,
} from './generation-provider.port.js';

/**
 * A deterministic provider that produces a valid assignment without calling anything.
 *
 * ## Why it exists
 *
 * The generation flow must be testable without an API key and without a network. This provider
 * produces the same content for the same prompt every time, so a test can assert on exact
 * values.
 *
 * It is also the provider used when no AI key is configured: a developer running the API locally
 * still gets a working assignment flow instead of an error.
 */
@Injectable()
export class MockGenerationProvider implements GenerationProvider {
    /** The provider name recorded on the job. */
    readonly provider = 'mock';
    /** The model name recorded on the job. */
    readonly model = 'mock-assignment-v1';

    /** How many times the provider has been called. A test asserts on it. */
    private calls = 0;

    get callCount(): number {
        return this.calls;
    }

    /**
     * What the next call returns, or what it throws.
     *
     * A test sets this to script the provider. When it is not set, the provider returns a valid
     * assignment derived from the prompt.
     */
    nextOutcome: (() => unknown) | null = null;

    constructor() {
        this.nextOutcome = null;
    }

    async generate(request: GenerationProviderRequest): Promise<GenerationProviderResponse> {
        this.calls += 1;

        if (this.nextOutcome) {
            const outcome = this.nextOutcome();
            if (outcome instanceof Error) {
                throw outcome;
            }
            return {
                content: outcome,
                provider: this.provider,
                model: this.model,
            };
        }

        return {
            content: this.isQuizPrompt(request)
                ? this.validQuizBatch(request)
                : this.validAssignment(request),
            provider: this.provider,
            model: this.model,
        };
    }

    /**
     * Whether the prompt asks for questions rather than for an assignment.
     *
     * The two prompts are told apart by their job version: `quiz-job.v1` is the quiz shape, and
     * `assignment-job.v1` is the assignment shape. The mock is deterministic and never guesses.
     */
    private isQuizPrompt(request: GenerationProviderRequest): boolean {
        return request.jobVersion.startsWith('quiz-job');
    }

    /**
     * A valid quiz batch: 8 theoretical and 7 analytical questions, four options A to D, one
     * correct answer each, one mark each, with an explanation.
     *
     * The questions are derived from the lesson, so the grounding check passes: each question
     * names a term the lesson uses.
     */
    private validQuizBatch(request: GenerationProviderRequest) {
        const title = this.lessonTitle(request);
        const terms = this.lessonTerms(request);

        const questions = Array.from({ length: 15 }, (_, index) => {
            const category = index < 8 ? 'THEORETICAL' : 'ANALYTICAL';
            const term = terms[index % terms.length] ?? title;
            const questionText =
                category === 'THEORETICAL'
                    ? `Which statement about ${term} is correct?`
                    : `Given ${term}, which analysis follows from it?`;

            return {
                category,
                text: questionText,
                options: [
                    { label: 'A', text: `${term} is the core idea of this lesson.`, isCorrect: true },
                    { label: 'B', text: `${term} is unrelated to this lesson.`, isCorrect: false },
                    { label: 'C', text: `${term} is only a passing mention here.`, isCorrect: false },
                    { label: 'D', text: `${term} is the opposite of what is taught.`, isCorrect: false },
                ],
                correctOption: 'A',
                marks: 1,
                explanation: `The lesson sets out ${term}, so the first option is the one it supports.`,
            };
        });

        return { questions };
    }

    /**
     * The significant words of the lesson, used to make the mock's questions grounded.
     *
     * A real provider reads the lesson; the mock only needs enough of it to produce questions that
     * the grounding check accepts.
     *
     * The words are taken from the **lesson body** — the part of the user message after the
     * `Lesson content:` marker — and with the same rule the grounding check uses,
     * `significantWords`. Picking a word from the prompt's own frame, or a stop word, would build
     * a question the check then rejects: that would be a failure of the mock, not of the check.
     */
    private lessonTerms(request: GenerationProviderRequest): string[] {
        const terms = [...significantWords(this.lessonBody(request))];
        return terms.length ? terms.slice(0, 8) : ['lesson'];
    }

    /**
     * The lesson markdown, as it appears in the user message of the prompt.
     *
     * The user message is `Lesson title: …`, then a blank line, then `Lesson content:`, then the
     * markdown. The mock reads the markdown itself, so a question it writes is grounded in the
     * same text the grounding check reads.
     */
    private lessonBody(request: GenerationProviderRequest): string {
        const user = request.messages.find((message) => message.role === 'user');
        const content = user?.content ?? '';

        const marker = 'Lesson content:';
        const at = content.indexOf(marker);
        if (at === -1) {
            return content;
        }
        return content.slice(at + marker.length);
    }

    /**
     * A valid assignment whose content comes from the prompt, so a test can show that the
     * generated text is derived from the lesson and not invented.
     */
    private validAssignment(request: GenerationProviderRequest) {
        const title = this.lessonTitle(request);

        return {
            instructions:
                `Write a short design note for "${title}" that explains one failure mode and how you would detect it in production.`,
            deliverables: [
                {
                    title: 'Design note',
                    description:
                        'A markdown document of at most 800 words covering the failure mode, its detection and one mitigation.',
                },
            ],
            outcome: `The trainee can reason about the reliability of "${title}".`,
            rubric: {
                criteria: [
                    {
                        criterion: 'Identifies the failure mode',
                        description:
                            'Names a realistic failure mode of the design and describes its trigger.',
                        marks: 5,
                        weight: 0.5,
                    },
                    {
                        criterion: 'Proposes a mitigation',
                        description:
                            'Proposes a concrete mitigation and explains why it addresses the failure mode.',
                        marks: 5,
                        weight: 0.5,
                    },
                ],
                totalMarks: 10,
            },
        };
    }

    /** The lesson title is the first line of the user message of the prompt, without its label. */
    private lessonTitle(request: GenerationProviderRequest): string {
        const user = request.messages.find((message) => message.role === 'user');
        const firstLine = user?.content.split('\n').find((line) => line.trim().length > 0);
        const label = 'Lesson title:';
        const raw = firstLine?.trim() ?? 'the lesson';
        return raw.startsWith(label) ? raw.slice(label.length).trim() || 'the lesson' : raw;
    }
}

/**
 * A provider that fails on every call, with a given failure kind.
 *
 * A test uses it for the retry-exhaustion and the permanent-failure cases without having to
 * script the mock.
 */
export class FailingGenerationProvider implements GenerationProvider {
    constructor(
        readonly kind: GenerationFailureKind = GenerationFailureKind.TRANSIENT,
        readonly message = 'The AI provider is unavailable.',
    ) {}

    async generate(): Promise<GenerationProviderResponse> {
        throw new GenerationProviderError(this.kind, this.message);
    }
}
