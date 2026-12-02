import {
    InMemoryLessonContentPort,
    hashLessonContent,
    type LessonContent,
} from '../content/lesson-content.port.js';
import {
    type GenerationProvider,
    type GenerationProviderResponse,
} from '../generation/generation-provider.port.js';

import { QuizAdminService } from './quiz-admin.service.js';
import { QuizGenerationService } from './quiz-generation.service.js';
import { QuizPromptService } from './quiz-prompt.service.js';
import {
    InMemoryQuizSetRequestPort,
    QUIZ_SET_REQUEST_PORT,
} from './quiz-set-request.port.js';

/**
 * The lesson every test generates from.
 *
 * The words in it are the ones the questions are built from, so the grounding check passes for a
 * well-formed batch.
 */
const LESSON = [
    'An idempotency key stops a duplicate request from being processed twice.',
    'A retry is safe when the operation is idempotent.',
].join('\n');

const LESSON_CONTENT: LessonContent = {
    workspaceId: 'ws1',
    courseId: 'course-1',
    moduleId: 'module-1',
    lessonId: 'lesson-1',
    title: 'Retries and idempotency',
    markdown: LESSON,
    contentHash: hashLessonContent(LESSON),
};

/** A provider that returns a well-formed batch of fifteen questions. */
class FixedProvider implements GenerationProvider {
    async generate(): Promise<GenerationProviderResponse> {
        return {
            content: {
                questions: [
                    ...Array.from({ length: 8 }, (_, index) =>
                        question('THEORETICAL', index),
                    ),
                    ...Array.from({ length: 7 }, (_, index) =>
                        question('ANALYTICAL', index + 8),
                    ),
                ],
            },
            provider: 'fixed',
            model: 'fixed-v1',
        };
    }
}

/** One well-formed question. */
function question(category: 'THEORETICAL' | 'ANALYTICAL', index: number) {
    return {
        category,
        text: `Question ${index} about the idempotency key and the retry?`,
        options: [
            { label: 'A', text: `It stops a duplicate request ${index}`, isCorrect: true },
            { label: 'B', text: `It encrypts the request ${index}`, isCorrect: false },
            { label: 'C', text: `It signs the request ${index}`, isCorrect: false },
            { label: 'D', text: `It caches the request ${index}`, isCorrect: false },
        ],
        correctOption: 'A',
        marks: 1,
        explanation: `The lesson says an idempotency key stops a duplicate request ${index}.`,
    };
}

/** The whole PM side, wired the way the module wires it. */
function build() {
    const lessons = new InMemoryLessonContentPort();
    lessons.registerLesson(LESSON_CONTENT);

    const quizSets = new InMemoryQuizSetRequestPort();
    const generation = new QuizGenerationService(
        new FixedProvider(),
        new QuizPromptService(),
    );
    const service = new QuizAdminService(generation, lessons, quizSets);

    return { service, lessons, quizSets };
}

const PM = { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' as const };
const OTHER_PM = { accountId: 'PM002', workspaceId: 'ws2', role: 'PM' as const };

describe('QuizAdminService', () => {
    // ------------------------------------------------------------------
    // Generating a quiz
    // ------------------------------------------------------------------

    it('generates a batch of fifteen questions and reports the counts', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(outcome.status).toBe('SUCCEEDED');
        expect(outcome.questions).toHaveLength(15);
        expect(outcome.totalCount).toBe(15);
        expect(outcome.theoreticalCount).toBe(8);
        expect(outcome.analyticalCount).toBe(7);
        expect(outcome.totalMarks).toBe(15);
    });

    it('reports the provider, the model and the versions it used', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(outcome.provider).toBe('fixed');
        expect(outcome.model).toBe('fixed-v1');
        expect(outcome.promptVersion).toBe('quiz.v1');
        expect(outcome.planVersion).toBe('quiz-plan.v1');
    });

    it('binds the batch to the hash of the lesson markdown', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(outcome.contentHash).toBe(hashLessonContent(LESSON));
        expect(outcome.request.contentVersion).toBe(hashLessonContent(LESSON));
    });

    it('refuses a lesson of another workspace', async () => {
        const { service } = build();

        await expect(
            service.generateQuizForLesson(OTHER_PM, { lessonId: 'lesson-1' }),
        ).rejects.toThrow(/Lesson content not found/);
    });

    it('refuses a lesson that does not exist', async () => {
        const { service } = build();

        await expect(
            service.generateQuizForLesson(PM, { lessonId: 'lesson-missing' }),
        ).rejects.toThrow(/Lesson content not found/);
    });

    it('refuses a caller who is not a project manager', async () => {
        const { service } = build();

        await expect(
            service.generateQuizForLesson(
                { accountId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
                { lessonId: 'lesson-1' },
            ),
        ).rejects.toThrow(/project manager/);
    });

    // ------------------------------------------------------------------
    // The request to E03
    // ------------------------------------------------------------------

    it('offers E03 the batch as a request, with the questions and their answers', async () => {
        const { service, quizSets } = build();

        await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        const requests = quizSets.recordedRequests();
        expect(requests).toHaveLength(1);

        const request = requests[0];
        expect(request.lessonId).toBe('lesson-1');
        expect(request.courseId).toBe('course-1');
        expect(request.moduleId).toBe('module-1');
        expect(request.questions).toHaveLength(15);
        expect(request.questions[0].correctOption).toBe('A');
        expect(request.questions[0].marks).toBe(1);
        expect(request.questions[0].explanation).not.toBe('');
    });

    it('asks E03 for an AI draft, not for an approved pool', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        // A batch E05 generated and E03 has not reviewed is a draft. Whether it becomes an
        // approved pool is E03's decision, not E05's.
        expect(outcome.request.source).toBe('AI_DRAFT');
        expect(outcome.request.type).toBe('FULL_TOPIC');
    });

    it('keeps the requests of two workspaces apart', async () => {
        const { service, lessons, quizSets } = build();
        // The same lesson exists in the second workspace as well.
        lessons.registerLesson({ ...LESSON_CONTENT, workspaceId: 'ws2' });

        await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });
        await service.generateQuizForLesson(
            { ...PM, workspaceId: 'ws2' },
            { lessonId: 'lesson-1' },
        );

        // The same lesson, the same content version, two workspaces: neither request replaces the
        // other.
        const requests = quizSets.recordedRequests();
        expect(requests).toHaveLength(2);
    });

    it('reports what E03 said it did', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, { lessonId: 'lesson-1' });

        expect(outcome.receipt.questionSetId).not.toBe('');
        expect(outcome.receipt.questionCount).toBe(15);
        expect(outcome.receipt.contentVersion).toBe(hashLessonContent(LESSON));
    });

    it('passes the attempt limit and the duration to E03', async () => {
        const { service } = build();

        const outcome = await service.generateQuizForLesson(PM, {
            lessonId: 'lesson-1',
            durationMin: 25,
            attemptLimit: 2,
        });

        expect(outcome.request.durationMin).toBe(25);
        expect(outcome.request.attemptLimit).toBe(2);
    });

    it('previews the request without asking E03 for anything', async () => {
        const { service, quizSets } = build();

        const request = await service.previewQuizSetRequest(PM, { lessonId: 'lesson-1' });

        expect(request.questions).toHaveLength(15);
        expect(quizSets.recordedRequests()).toHaveLength(0);
    });

    // ------------------------------------------------------------------
    // The port
    // ------------------------------------------------------------------

    it('resolves the port by its token', () => {
        const { quizSets } = build();
        expect(quizSets).toBeInstanceOf(InMemoryQuizSetRequestPort);
        expect(QUIZ_SET_REQUEST_PORT.toString()).toContain('E05_QUIZ_SET_REQUEST_PORT');
    });
});

describe('InMemoryLessonContentPort', () => {
    it('finds a lesson of the workspace', async () => {
        const port = new InMemoryLessonContentPort();
        port.registerLesson(LESSON_CONTENT);

        const found = await port.findLessonContent('ws1', 'lesson-1');
        expect(found?.markdown).toBe(LESSON);
        expect(found?.contentHash).toBe(hashLessonContent(LESSON));
    });

    it('does not find a lesson of another workspace', async () => {
        const port = new InMemoryLessonContentPort();
        port.registerLesson(LESSON_CONTENT);

        const found = await port.findLessonContent('ws2', 'lesson-1');
        expect(found).toBeNull();
    });

    it('does not find a lesson that does not exist', async () => {
        const port = new InMemoryLessonContentPort();
        expect(await port.findLessonContent('ws1', 'lesson-missing')).toBeNull();
    });

    it('lists the registered lesson ids', () => {
        const port = new InMemoryLessonContentPort();
        port.registerLesson(LESSON_CONTENT);
        expect(port.registeredLessonIds()).toEqual(['lesson-1']);
    });
});

describe('hashLessonContent', () => {
    it('is the sha-256 of the markdown, in lowercase hex', () => {
        expect(hashLessonContent('hello')).toBe(
            '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
        );
    });

    it('changes when the markdown changes', () => {
        expect(hashLessonContent('a')).not.toBe(hashLessonContent('b'));
    });

    it('does not change when the markdown is the same', () => {
        expect(hashLessonContent('a')).toBe(hashLessonContent('a'));
    });
});
