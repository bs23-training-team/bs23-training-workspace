import { CourseLessonContentAdapter } from '../content/course-lesson-content.adapter.js';
import { MockGenerationProvider } from '../generation/mock-generation.provider.js';

import { QuizAdminService } from './quiz-admin.service.js';
import { QuizGenerationService } from './quiz-generation.service.js';
import { QuizPromptService } from './quiz-prompt.service.js';
import { InMemoryQuizSetRequestPort } from './quiz-set-request.port.js';

/**
 * The E04 lesson content, all the way through the quiz generation.
 *
 * ## What this test is about
 *
 * The adapter is the seam between E04's lesson and E05's generation. This test joins the two
 * ends: an E04-shaped lesson goes in, and a **real** batch of questions comes out, checked
 * against the 15-question contract.
 *
 * The provider is the mock, so what is proved here is the **plumbing and the validation**, not
 * the model. That is stated plainly rather than glossed over.
 */
describe('E04 lesson content -> quiz generation', () => {
    const LESSON = {
        workspaceId: 'ws1',
        courseId: 'course-1',
        moduleId: 'module-1',
        lessonId: 'lesson-1',
        title: 'Async JavaScript',
        markdown: [
            '# Async JavaScript',
            '',
            'A promise is an object that represents the eventual completion of an asynchronous',
            'operation. A promise is in one of three states: pending, fulfilled or rejected.',
            'The `then` method registers a callback that runs when the promise settles.',
            'An `async` function always returns a promise, and `await` pauses it until the',
            'promise settles. Event loops schedule microtasks for promise callbacks.',
        ].join('\n'),
    };

    const PM = { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' } as const;

    /** An adapter over a stub of E04's `getLessonContent`. */
    function adapterFor(lesson: typeof LESSON | null): CourseLessonContentAdapter {
        return new CourseLessonContentAdapter({
            getLessonContent: vi.fn(async () => lesson),
        });
    }

    function serviceFor(adapter: CourseLessonContentAdapter): QuizAdminService {
        const provider = new MockGenerationProvider();
        const generation = new QuizGenerationService(provider, new QuizPromptService());
        return new QuizAdminService(
            generation,
            adapter,
            new InMemoryQuizSetRequestPort(),
        );
    }

    it('generates a batch that satisfies the 15-question contract', async () => {
        const service = serviceFor(adapterFor(LESSON));

        const outcome = await service.generateQuizForLesson(PM, {
            lessonId: 'lesson-1',
            courseId: 'course-1',
            moduleId: 'module-1',
        });

        // The counts of the contract: 15 questions, 8 theoretical and 7 analytical.
        expect(outcome.totalCount).toBe(15);
        expect(outcome.theoreticalCount).toBe(8);
        expect(outcome.analyticalCount).toBe(7);
        expect(outcome.totalCount).toBe(outcome.theoreticalCount + outcome.analyticalCount);

        // Every question: four options, exactly one correct, one mark, an explanation.
        for (const question of outcome.questions) {
            expect(question.options).toHaveLength(4);
            expect(question.options.filter((option) => option.isCorrect)).toHaveLength(1);
            expect(question.marks).toBe(1);
            expect(question.explanation.length).toBeGreaterThan(0);
            expect(['THEORETICAL', 'ANALYTICAL']).toContain(question.category);
        }

        // The categories are in the planned order: the first eight are theoretical.
        expect(outcome.questions.slice(0, 8).every((q) => q.category === 'THEORETICAL')).toBe(true);
        expect(outcome.questions.slice(8).every((q) => q.category === 'ANALYTICAL')).toBe(true);
    });

    it('binds the batch to the hash of the lesson markdown E04 returned', async () => {
        const service = serviceFor(adapterFor(LESSON));

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(outcome.contentHash).toMatch(/^[0-9a-f]{64}$/);
        // The same hash the request to E03 carries as the content version.
        expect(outcome.request.contentVersion).toBe(outcome.contentHash);
    });

    it('passes E04\'s markdown to the provider', async () => {
        // A provider that records what it was asked to write about.
        const seen: { content: string }[] = [];
        const recordingProvider = {
            async generate(request: { messages: { content: string }[] }) {
                seen.push({ content: request.messages.map((m) => m.content).join('\n') });
                return {
                    content: validBatch(),
                    provider: 'recording',
                    model: 'recording-v1',
                };
            },
        };
        const generation = new QuizGenerationService(
            recordingProvider as never,
            new QuizPromptService(),
        );
        const service = new QuizAdminService(
            generation,
            adapterFor(LESSON),
            new InMemoryQuizSetRequestPort(),
        );

        await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(seen).toHaveLength(1);
        // The markdown E04 returned is in the request, and so is the lesson's title.
        expect(seen[0].content).toContain('A promise is an object that represents');
        expect(seen[0].content).toContain('Async JavaScript');
    });

    it('reports a lesson that E04 does not have as not found', async () => {
        const service = serviceFor(adapterFor(null));

        await expect(
            service.generateQuizForLesson(PM, { lessonId: 'lesson-1' }),
        ).rejects.toThrow('Lesson content not found.');
    });

    it('keeps the error E04 raised', async () => {
        const service = serviceFor(
            new CourseLessonContentAdapter({
                getLessonContent: vi.fn(async () => {
                    throw new Error('File storage is not configured.');
                }),
            }),
        );

        await expect(
            service.generateQuizForLesson(PM, { lessonId: 'lesson-1' }),
        ).rejects.toThrow('File storage is not configured.');
    });

    /** A batch that satisfies the 15-question contract, for a provider that records the request. */
    function validBatch(): unknown {
        // The grounding check is a lexical overlap heuristic: the questions have to share words
        // with the lesson. These do, because they are about the lesson.
        const questions = Array.from({ length: 15 }, (_, index) => ({
            category: index < 8 ? 'THEORETICAL' : 'ANALYTICAL',
            text:
                index < 8
                    ? `What does the lesson say about a promise ${index + 1}?`
                    : `How would you apply the promise states of the lesson ${index + 1}?`,
            options: [
                { label: 'A', text: 'A promise is pending, fulfilled or rejected.', isCorrect: true },
                { label: 'B', text: 'An event loop schedules microtasks.', isCorrect: false },
                { label: 'C', text: 'The await keyword pauses an async function.', isCorrect: false },
                { label: 'D', text: 'The then method registers a callback.', isCorrect: false },
            ],
            correctOption: 'A',
            marks: 1,
            explanation:
                'The lesson says a promise is in one of three states: pending, fulfilled or rejected.',
        }));
        return { questions };
    }
});
