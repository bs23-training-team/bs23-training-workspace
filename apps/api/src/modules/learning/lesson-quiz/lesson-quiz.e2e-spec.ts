import { randomUUID } from 'node:crypto';

import { beforeAll, afterAll, describe, expect, it } from 'vitest';

import { PrismaService } from '../../../prisma/prisma.service.js';
import { createTestPrisma } from '../../growth-core/testing/test-db.js';
import type { LessonContentPort } from '../content/lesson-content.port.js';
import { hashLessonContent } from '../content/lesson-content.port.js';
import { LessonQuizService } from './lesson-quiz.service.js';
import type { LearnerActor } from '../learning.actor.js';

/**
 * The lesson quiz against a REAL PostgreSQL database.
 *
 * The point of this suite is the persistence: every write is read back with a SECOND Prisma
 * client, so a row that only exists in the service's memory cannot pass. The unit suite
 * (lesson-quiz.service.spec.ts) uses a stub and cannot show that the quiz really survives a
 * restart.
 *
 * The catalog rows (course, topic, lesson, assignment) are E04's tables and E05 never writes
 * them through a service, so this test builds them itself, in its own temporary workspace, and
 * removes them again.
 *
 * Needs the local database. Run: pnpm --filter api test:e2e
 */

describe('lesson quiz (database)', () => {
    const tag = randomUUID().slice(0, 6);
    const WS = `ws-e05q-${tag}`;
    const PM = `E05QPM${tag}`;
    const LEARNER = `E05QU1${tag}`;
    const OTHER_LEARNER = `E05QU2${tag}`;

    let prisma: PrismaService;
    /** A second client, so a read-back never comes from the same object that wrote. */
    let reader: PrismaService;
    let service: LessonQuizService;

    const actor = (userId = LEARNER, workspaceId = WS): LearnerActor => ({
        role: 'USER',
        userId,
        workspaceId,
    });

    let courseId = '';
    let moduleId = '';
    let lessonId = '';

    /** The lesson content the port hands to the service. */
    const contentPort: LessonContentPort = {
        findLessonContent: async (workspaceId: string, id: string) => ({
            workspaceId,
            courseId,
            moduleId,
            lessonId: id,
            title: 'E05 Lesson One',
            markdown: '# E05 Lesson One\n\nThe lesson of the E05 quiz test.',
            contentHash: hashLessonContent(
                '# E05 Lesson One\n\nThe lesson of the E05 quiz test.',
            ),
        }),
    };

    /** A generation provider that always answers the same batch. */
    const generation = {
        generate: async () => ({
            questions: [
                {
                    position: 1,
                    category: 'THEORETICAL' as const,
                    text: 'What is E05?',
                    options: [
                        { label: 'A', text: 'A learning module', isCorrect: true },
                        { label: 'B', text: 'A database', isCorrect: false },
                        { label: 'C', text: 'A report', isCorrect: false },
                        { label: 'D', text: 'A payment', isCorrect: false },
                    ],
                    correctLabel: 'A',
                    marks: 1,
                    explanation: 'E05 owns the learning.',
                },
                {
                    position: 2,
                    category: 'ANALYTICAL' as const,
                    text: 'Where is the lesson quiz stored?',
                    options: [
                        { label: 'A', text: 'In memory', isCorrect: false },
                        { label: 'B', text: 'In PostgreSQL', isCorrect: true },
                        { label: 'C', text: 'On the client', isCorrect: false },
                        { label: 'D', text: 'In a cookie', isCorrect: false },
                    ],
                    correctLabel: 'B',
                    marks: 1,
                    explanation: 'The lesson quiz is durable.',
                },
            ],
            totalCount: 2,
            theoreticalCount: 1,
            analyticalCount: 1,
            totalMarks: 2,
            contentHash: hashLessonContent(
                '# E05 Lesson One\n\nThe lesson of the E05 quiz test.',
            ),
        }),
    };

    beforeAll(async () => {
        prisma = createTestPrisma();
        reader = createTestPrisma();

        // The service is built by hand: the point of this suite is the database, not the wiring.
        // The unit suite covers the wiring.
        service = new LessonQuizService(prisma, contentPort, generation as never);

        await prisma.workspace.create({ data: { id: WS, name: 'E05 Quiz Test', slug: WS } });

        await prisma.pm.create({
            data: {
                pmId: PM,
                workspaceId: WS,
                email: `${PM.toLowerCase()}@e05.invalid`,
                name: 'E05 Quiz PM',
                mustChangePassword: false,
                emailVerified: true,
            },
        });

        const user = {
            workspaceId: WS,
            resource: 'TRAINEE' as const,
            pmId: PM,
            position: 'BACKEND' as const,
            attendanceMode: 'PHYSICAL' as const,
            onboardDate: new Date('2026-01-01T00:00:00Z'),
            mustChangePassword: false,
            emailVerified: true,
        };
        await prisma.user.create({
            data: {
                ...user,
                userId: LEARNER,
                email: `${LEARNER.toLowerCase()}@e05.invalid`,
                name: 'E05 Quiz Learner',
            },
        });
        await prisma.user.create({
            data: {
                ...user,
                userId: OTHER_LEARNER,
                email: `${OTHER_LEARNER.toLowerCase()}@e05.invalid`,
                name: 'E05 Quiz Other',
            },
        });

        const course = await prisma.course.create({
            data: {
                workspaceId: WS,
                title: `E05 Quiz Course ${tag}`,
                slug: `e05-quiz-course-${tag}`,
                description: 'A course for the lesson quiz test.',
                targetSkills: [],
                isApproved: true,
                approvedById: PM,
                createdById: PM,
            },
        });
        courseId = course.id;

        const topic = await prisma.courseModule.create({
            data: {
                workspaceId: WS,
                courseId,
                title: 'E05 Quiz Topic',
                description: 'The topic of the lesson quiz test.',
                order: 1,
            },
        });
        moduleId = topic.id;

        const lesson = await prisma.lessonContent.create({
            data: {
                workspaceId: WS,
                moduleId,
                title: 'E05 Lesson One',
                order: 1,
                filePath: 'lessons/one.md',
                references: [],
            },
        });
        lessonId = lesson.id;

        await prisma.courseAssignment.create({
            data: {
                workspaceId: WS,
                courseId,
                userId: LEARNER,
                assignedById: PM,
                source: 'DIRECT',
            },
        });
    });

    afterAll(async () => {
        // Only what this test created. The order follows the RESTRICT foreign keys.
        await prisma.lessonQuizResponse.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuizAttempt.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuizOption.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuizQuestion.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuiz.deleteMany({ where: { workspaceId: WS } });
        await prisma.courseAssignment.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonContent.deleteMany({ where: { workspaceId: WS } });
        await prisma.courseModule.deleteMany({ where: { workspaceId: WS } });
        await prisma.course.deleteMany({ where: { workspaceId: WS } });
        await prisma.user.deleteMany({ where: { workspaceId: WS } });
        await prisma.pm.deleteMany({ where: { workspaceId: WS } });
        await prisma.workspace.deleteMany({ where: { id: WS } });

        await prisma.$disconnect();
        await reader.$disconnect();
    });

    // ------------------------------------------------------------------

    it('generates the quiz of a lesson once and stores it', async () => {
        const result = await service.getLessonQuiz(actor(), lessonId);

        expect(result.quiz).not.toBeNull();
        expect(result.quiz?.questions).toHaveLength(2);

        // The quiz is a row of its own, read back with a second client.
        const stored = await reader.lessonQuiz.findFirst({ where: { lessonId, workspaceId: WS } });
        expect(stored).not.toBeNull();
        expect(stored?.totalQuestions).toBe(2);

        const questions = await reader.lessonQuizQuestion.findMany({ where: { quizId: stored!.id } });
        expect(questions).toHaveLength(2);

        const options = await reader.lessonQuizOption.findMany({
            where: { questionId: questions[0].id },
        });
        expect(options).toHaveLength(4);
    });

    it('never regenerates a quiz that is already stored', async () => {
        const before = await reader.lessonQuiz.count({ where: { lessonId, workspaceId: WS } });

        await service.getLessonQuiz(actor(), lessonId);
        await service.getLessonQuiz(actor(), lessonId);

        const after = await reader.lessonQuiz.count({ where: { lessonId, workspaceId: WS } });
        expect(after).toBe(before);
    });

    it('gives every learner the same one quiz of the lesson', async () => {
        const first = await service.getLessonQuiz(actor(), lessonId);
        const second = await service.getLessonQuiz(actor(), lessonId);

        // The same lesson has exactly one quiz: the second read is the first one.
        expect(second.quiz?.id).toBe(first.quiz?.id);

        const stored = await reader.lessonQuiz.findMany({ where: { lessonId, workspaceId: WS } });
        expect(stored).toHaveLength(1);
    });

    it('stores an attempt and grades it for real', async () => {
        const started = await service.startAttempt(actor(), lessonId);
        expect(started.status).toBe('IN_PROGRESS');
        expect(started.totalMarks).toBe(2);

        const stored = await reader.lessonQuizAttempt.findFirst({ where: { id: started.id } });
        expect(stored).not.toBeNull();
        expect(stored?.status).toBe('IN_PROGRESS');

        const result = await service.submitAttempt(actor(), started.id, [
            { questionId: (await service.getLessonQuiz(actor(), lessonId)).quiz!.questions[0].id, selectedOptionId: null },
        ]);
        // Nothing was answered, so nothing is correct.
        expect(result.score).toBe(0);
        expect(result.totalMarks).toBe(2);
        expect(result.responses).toHaveLength(2);

        // The responses are rows of their own, read back with a second client.
        const responses = await reader.lessonQuizResponse.findMany({
            where: { attemptId: started.id },
        });
        expect(responses).toHaveLength(2);
        expect(responses.every((response) => response.isCorrect === false)).toBe(true);

        const handedIn = await reader.lessonQuizAttempt.findFirst({ where: { id: started.id } });
        expect(handedIn?.status).toBe('SUBMITTED');
        expect(handedIn?.score).toBe(0);
    });

    it('grades a right answer as right', async () => {
        const quiz = await service.getLessonQuiz(actor(), lessonId);
        const question = quiz.quiz!.questions[0];
        const correct = await reader.lessonQuizOption.findFirst({
            where: { questionId: question.id, isCorrect: true },
        });

        const started = await service.startAttempt(actor(), lessonId);
        const result = await service.submitAttempt(actor(), started.id, [
            { questionId: question.id, selectedOptionId: correct!.id },
        ]);

        expect(result.score).toBe(1);
        expect(result.responses[0].isCorrect).toBe(true);
        expect(result.responses[0].correctLabel).toBe('A');
        expect(result.responses[0].explanation).toBe('E05 owns the learning.');
    });

    it('refuses a second attempt while one is open', async () => {
        await service.startAttempt(actor(), lessonId);
        await expect(service.startAttempt(actor(), lessonId)).rejects.toThrow();
    });

    it('refuses a learner who is not assigned to the course', async () => {
        await expect(service.getLessonQuiz(actor(OTHER_LEARNER), lessonId)).rejects.toThrow();
    });

    it('404s a lesson that does not exist', async () => {
        await expect(service.getLessonQuiz(actor(), 'does-not-exist')).rejects.toThrow();
    });

    // ------------------------------------------------------------------
    // The concurrency and the isolation
    // ------------------------------------------------------------------

    it('creates only one quiz when several requests generate at the same time', async () => {
        // A lesson of its own, so the race is about a quiz that does not exist yet.
        const raceLesson = await prisma.lessonContent.create({
            data: {
                workspaceId: WS,
                moduleId,
                title: 'E05 Lesson Race',
                order: 9,
                filePath: 'lessons/race.md',
                references: [],
            },
        });

        // Five reads of a lesson with no quiz: every one of them finds nothing, generates and
        // tries to insert. The unique index on (workspaceId, lessonId) is what makes exactly one
        // of them win.
        const results = await Promise.all(
            Array.from({ length: 5 }, () => service.getLessonQuiz(actor(), raceLesson.id)),
        );

        const stored = await reader.lessonQuiz.findMany({
            where: { lessonId: raceLesson.id, workspaceId: WS },
        });
        expect(stored).toHaveLength(1);

        // Every caller gets that same one quiz.
        const ids = new Set(results.map((result) => result.quiz?.id));
        expect(ids.size).toBe(1);
        expect([...ids][0]).toBe(stored[0].id);

        // And the quiz is complete: it has its questions and its options, not half of them.
        const questions = await reader.lessonQuizQuestion.findMany({
            where: { quizId: stored[0].id },
        });
        expect(questions).toHaveLength(2);
        const options = await reader.lessonQuizOption.findMany({
            where: { questionId: { in: questions.map((question) => question.id) } },
        });
        expect(options).toHaveLength(8);

        await prisma.lessonQuizOption.deleteMany({
            where: { workspaceId: WS, questionId: { in: questions.map((q) => q.id) } },
        });
        await prisma.lessonQuizQuestion.deleteMany({ where: { quizId: stored[0].id } });
        await prisma.lessonQuiz.deleteMany({ where: { id: stored[0].id } });
        await prisma.lessonContent.deleteMany({ where: { id: raceLesson.id } });
    });

    it('keeps one quiz per lesson even when two learners read it at the same time', async () => {
        // A second learner who IS assigned to the same course.
        await prisma.courseAssignment.create({
            data: {
                workspaceId: WS,
                courseId,
                userId: OTHER_LEARNER,
                assignedById: PM,
                source: 'DIRECT',
            },
        });

        const raceLesson = await prisma.lessonContent.create({
            data: {
                workspaceId: WS,
                moduleId,
                title: 'E05 Lesson Race Two',
                order: 10,
                filePath: 'lessons/race2.md',
                references: [],
            },
        });

        await Promise.all([
            service.getLessonQuiz(actor(), raceLesson.id),
            service.getLessonQuiz(actor(OTHER_LEARNER), raceLesson.id),
            service.getLessonQuiz(actor(), raceLesson.id),
            service.getLessonQuiz(actor(OTHER_LEARNER), raceLesson.id),
        ]);

        const stored = await reader.lessonQuiz.findMany({
            where: { lessonId: raceLesson.id, workspaceId: WS },
        });
        expect(stored).toHaveLength(1);

        // The cleanup follows the foreign keys: the responses point at the options, so they go
        // first.
        await prisma.lessonQuizResponse.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuizOption.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuizQuestion.deleteMany({ where: { workspaceId: WS } });
        await prisma.lessonQuiz.deleteMany({ where: { workspaceId: WS, lessonId: raceLesson.id } });
        await prisma.lessonContent.deleteMany({ where: { id: raceLesson.id } });
    });

    it('never lets a learner of another workspace see the quiz', async () => {
        const otherWs = `${WS}-other`;

        await prisma.workspace.create({ data: { id: otherWs, name: 'E05 Other WS', slug: otherWs } });

        // The same learner id, but in another workspace: the workspace of the token is the one
        // that decides what is visible.
        await expect(
            service.getLessonQuiz({ role: 'USER', userId: LEARNER, workspaceId: otherWs }, lessonId),
        ).rejects.toThrow();

        // An attempt of this workspace is not readable from another workspace either.
        const open = await reader.lessonQuizAttempt.findFirst({
            where: { quizId: { not: 'none' }, userId: LEARNER, workspaceId: WS },
        });
        expect(open).not.toBeNull();

        await expect(
            service.getAttempt(
                { role: 'USER', userId: LEARNER, workspaceId: otherWs },
                open!.id,
            ),
        ).rejects.toThrow();

        // The attempt is still there for its own learner.
        const own = await service.getAttempt(actor(), open!.id);
        expect(own.id).toBe(open!.id);

        await prisma.workspace.deleteMany({ where: { id: otherWs } });
    });

    it('refuses to delete a lesson that has a quiz', async () => {
        // The delete is RESTRICT: a lesson with a quiz cannot go, because the quiz is history.
        await expect(
            prisma.lessonContent.delete({ where: { id: lessonId } }),
        ).rejects.toThrow();

        // The lesson is still there.
        const lesson = await reader.lessonContent.findFirst({ where: { id: lessonId } });
        expect(lesson).not.toBeNull();
    });
});
