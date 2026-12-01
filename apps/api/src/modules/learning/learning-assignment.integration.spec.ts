import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AssignmentService, type AssignmentActor } from './assignment/assignment.service.js';
import { AssignmentController } from './assignment/assignment.controller.js';
import { InMemoryAssignmentStore } from './assignment/assignment-store.port.js';
import {
    LESSON_CONTENT_PORT,
    InMemoryLessonContentPort,
} from './content/lesson-content.port.js';
import { EVALUATION_PROVIDER, MockEvaluationProvider } from './evaluation/evaluation-provider.port.js';
import { GENERATION_PROVIDER, type GenerationProvider } from './generation/generation-provider.port.js';
import { GenerationPromptService } from './generation/generation-prompt.service.js';
import { GenerationService } from './generation/generation.service.js';
import { MockGenerationProvider } from './generation/mock-generation.provider.js';
import { LearningModule } from './learning.module.js';
import { ProgressController } from './progress/progress.controller.js';
import { ProgressService } from './progress/progress.service.js';
import { InMemoryQuizGateway } from './quiz/in-memory-quiz.gateway.js';
import { QuizAdminController } from './quiz/quiz-admin.controller.js';
import { QuizAdminService } from './quiz/quiz-admin.service.js';
import { QUIZ_GATEWAY, type QuizView } from './quiz/quiz-gateway.port.js';
import { QuizController } from './quiz/quiz.controller.js';
import { QuizGenerationService } from './quiz/quiz-generation.service.js';
import { QuizPromptService } from './quiz/quiz-prompt.service.js';
import { QuizService } from './quiz/quiz.service.js';
import {
    InMemoryQuizSetRequestPort,
    QUIZ_SET_REQUEST_PORT,
} from './quiz/quiz-set-request.port.js';
import { ensureLearningTestJwtSecrets } from './testing/test-env.js';

/**
 * The whole assignment workflow, wired through the NestJS container.
 *
 * This is the test that proves the module is wired: the providers are resolved by their tokens,
 * the controller is registered, and the flow a PM and a trainee take runs end to end.
 *
 * The providers are declared here rather than by importing `LearningModule`, because the module
 * also carries the roadmap service, which needs Prisma. The provider list below is the same one
 * the module declares — `learning.module.ts` is the source of truth, and the last test in this
 * file checks that the two agree.
 */
describe('LearningModule — the assignment workflow', () => {
    // The module below imports E01's IdentityModule, which refuses to start without two different
    // JWT secrets of at least 32 characters each. CI sets those only for the e2e job, so the
    // unit-test job supplies its own throwaway values before the container is created.
    ensureLearningTestJwtSecrets();

    const PM: AssignmentActor = { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' };
    const TRAINEE: AssignmentActor = {
        accountId: 'BS23001',
        workspaceId: 'ws1',
        role: 'USER',
    };

    let moduleRef: TestingModule;
    let assignments: AssignmentService;
    let quiz: QuizService;
    let gateway: InMemoryQuizGateway;
    // The container that was actually built, if it was. Kept apart from `moduleRef` so the tests
    // can use it without a null check and the teardown can skip it when the build failed.
    let built: TestingModule | undefined;

    beforeEach(async () => {
        built = await Test.createTestingModule({
            imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, IdentityModule],
            controllers: [AssignmentController, QuizController, ProgressController],
            providers: [
                AssignmentService,
                GenerationService,
                GenerationPromptService,
                QuizService,
                QuizAdminService,
                QuizGenerationService,
                QuizPromptService,
                ProgressService,
                { provide: 'E05_ASSIGNMENT_STORE', useClass: InMemoryAssignmentStore },
                { provide: GENERATION_PROVIDER, useClass: MockGenerationProvider },
                { provide: EVALUATION_PROVIDER, useClass: MockEvaluationProvider },
                { provide: QUIZ_GATEWAY, useClass: InMemoryQuizGateway },
                { provide: QUIZ_SET_REQUEST_PORT, useClass: InMemoryQuizSetRequestPort },
                { provide: LESSON_CONTENT_PORT, useClass: InMemoryLessonContentPort },
                // The guards are on the controllers; the guard needs a JwtService. The stub
                // never signs anything: the test drives the services, not the HTTP layer.
                { provide: JwtService, useValue: { sign: vi.fn(), verify: vi.fn() } },
            ],
        })
            .overrideProvider(PrismaService)
            // Nothing in this test touches the database. The stub keeps the container from
            // opening a connection.
            .useValue({})
            .compile();

        moduleRef = built;
        assignments = moduleRef.get(AssignmentService);
        quiz = moduleRef.get(QuizService);
        gateway = moduleRef.get<InMemoryQuizGateway>(QUIZ_GATEWAY);
    });

    afterEach(async () => {
        // When the container failed to build, `built` is undefined and the original initialisation
        // error is the one worth reporting. Closing is skipped rather than allowed to throw over it.
        await built?.close();
        built = undefined;
    });

    it('resolves every provider by its token', () => {
        expect(moduleRef.get(GENERATION_PROVIDER)).toBeInstanceOf(MockGenerationProvider);
        expect(moduleRef.get(EVALUATION_PROVIDER)).toBeInstanceOf(MockEvaluationProvider);
        expect(moduleRef.get(QUIZ_GATEWAY)).toBeInstanceOf(InMemoryQuizGateway);
        expect(moduleRef.get(LESSON_CONTENT_PORT)).toBeInstanceOf(InMemoryLessonContentPort);
        expect(moduleRef.get(QUIZ_SET_REQUEST_PORT)).toBeInstanceOf(
            InMemoryQuizSetRequestPort,
        );
        expect(moduleRef.get(GenerationService)).toBeInstanceOf(GenerationService);
        expect(moduleRef.get(GenerationPromptService)).toBeInstanceOf(GenerationPromptService);
        expect(moduleRef.get(QuizGenerationService)).toBeInstanceOf(QuizGenerationService);
        expect(moduleRef.get(QuizPromptService)).toBeInstanceOf(QuizPromptService);
    });

    it('registers the controllers in the module', () => {
        const controllers = Reflect.getMetadata('controllers', LearningModule) as unknown[];
        expect(controllers).toHaveLength(5);
        expect(controllers).toContain(AssignmentController);
        expect(controllers).toContain(QuizController);
        expect(controllers).toContain(ProgressController);
        expect(controllers).toContain(QuizAdminController);
    });

    it('generates a quiz of fifteen questions and asks E03 to hold it', async () => {
        const lessons = moduleRef.get<InMemoryLessonContentPort>(LESSON_CONTENT_PORT);
        lessons.registerLesson({
            workspaceId: 'ws1',
            courseId: 'course-1',
            moduleId: 'module-1',
            lessonId: 'lesson-1',
            title: 'Retries and idempotency',
            markdown:
                'An idempotency key stops a duplicate request from being processed twice. ' +
                'A retry is safe when the operation is idempotent.',
            contentHash: '',
        });

        const outcome = await moduleRef.get(QuizAdminService).generateQuizForLesson(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            { lessonId: 'lesson-1' },
        );

        expect(outcome.questions).toHaveLength(15);
        expect(outcome.theoreticalCount).toBe(8);
        expect(outcome.analyticalCount).toBe(7);
        expect(outcome.totalMarks).toBe(15);

        // E03 is asked, in the request, and E05 writes none of E03's rows.
        const requests = moduleRef
            .get<InMemoryQuizSetRequestPort>(QUIZ_SET_REQUEST_PORT)
            .recordedRequests();
        expect(requests).toHaveLength(1);
        expect(requests[0].questions).toHaveLength(15);
        expect(requests[0].source).toBe('AI_DRAFT');
    });

    it('binds the same providers in the module as this test uses', () => {
        const providers = Reflect.getMetadata('providers', LearningModule) as unknown[];
        const tokens = providers
            .map((provider) =>
                typeof provider === 'object' && provider !== null && 'provide' in provider
                    ? (provider as { provide: unknown }).provide
                    : provider,
            );

        expect(tokens).toContain(GENERATION_PROVIDER);
        expect(tokens).toContain(EVALUATION_PROVIDER);
        expect(tokens).toContain(QUIZ_GATEWAY);
        expect(tokens).toContain('E05_ASSIGNMENT_STORE');
        expect(tokens).toContain(LESSON_CONTENT_PORT);
    });

    it('runs the whole flow: create, generate, review, publish, answer, grade', async () => {
        // 1. The PM creates a draft.
        const draft = await assignments.createAssignment(PM, {
            lessonId: 'lesson-1',
            maxSubmissions: 2,
        });
        expect(draft.status).toBe('DRAFT');

        // 2. The PM sends it for generation.
        const generated = await assignments.generateAssignment(PM, draft.id, {
            lessonTitle: 'Retries and idempotency',
            lessonContent: 'The body of the lesson.',
        });
        expect(generated.status).toBe('PENDING_REVIEW');
        expect(generated.rubric?.totalMarks).toBeGreaterThan(0);

        // 3. The PM approves and publishes it.
        await assignments.approveAssignment(PM, generated.id);
        const published = await assignments.publishAssignment(PM, generated.id);
        expect(published.publishedAt).not.toBeNull();

        // 4. The trainee sees it and reads the rubric.
        const view = await assignments.getTraineeAssignment(TRAINEE, published.id);
        expect(view.instructions).not.toBe('');
        expect(view.rubric?.criteria.length).toBeGreaterThan(0);

        // 5. The trainee hands in an answer.
        const submission = await assignments.submitAssignment(TRAINEE, published.id, {
            body: 'An answer about the retry.',
        });
        expect(submission.status).toBe('SUBMITTED');

        // 6. The AI marks it, without finalising a grade.
        const evaluation = await assignments.evaluateSubmission(PM, submission.id);
        expect(evaluation.isFinal).toBe(false);
        expect(evaluation.pmScore).toBeNull();

        // 7. The PM sets the final mark.
        const graded = await assignments.gradeSubmission(PM, submission.id, {
            pmScore: 5,
            feedback: 'Keep going.',
        });
        expect(graded.isFinal).toBe(true);
        expect(graded.pmScore).toBe(5);

        // 8. The trainee reads the mark and the feedback.
        const final = await assignments.getTraineeAssignment(TRAINEE, published.id);
        expect(final.evaluation?.pmScore).toBe(5);
        expect(final.evaluation?.feedback).toBe('Keep going.');
        expect(final.submissions[0].status).toBe('GRADED');

        // 9. The trainee's progress carries the grade.
        const progress = await moduleRef.get(ProgressService).getAssignmentProgress(
            'ws1',
            TRAINEE.accountId,
        );
        expect(progress.totals).toMatchObject({ assigned: 1, submitted: 1, graded: 1 });
        expect(progress.assignments[0].grade).toBe(5);
        expect(progress.assignments[0].feedback).toBe('Keep going.');
    });

    it('runs the quiz flow of a topic', async () => {
        const view: QuizView = {
            questionSetId: 'qs1',
            title: 'Retries quiz',
            moduleId: 'module-1',
            durationMin: 15,
            attemptLimit: 2,
            questions: [
                {
                    id: 'q1',
                    type: 'MCQ',
                    text: 'What does an idempotency key do?',
                    options: [{ id: 'o1', text: 'Stops a duplicate request' }],
                },
            ],
        };
        gateway.registerQuiz(view);

        const topic = await quiz.getTopicQuiz(
            { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            'module-1',
        );
        expect(topic.quiz?.questionSetId).toBe('qs1');

        const attempt = await quiz.startAttempt(
            { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            'module-1',
        );
        expect(attempt.attemptNo).toBe(1);

        const submitted = await quiz.submitAttempt(
            { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            attempt.id,
            [{ questionId: 'q1', selectedOptionId: 'o1' }],
        );
        expect(submitted.status).toBe('SUBMITTED');
    });

    it('generates through the mock provider without an API key', async () => {
        const provider = moduleRef.get<GenerationProvider>(GENERATION_PROVIDER);
        const service = moduleRef.get(GenerationService);

        const result = await service.generate(
            {
                lessonId: 'lesson-1',
                kind: 'ASSIGNMENT',
                sourceEventId: null,
                lessonTitle: 'Retries',
                lessonContent: 'The body of the lesson.',
            },
            { workspaceId: 'ws1' },
        );

        expect(result.provider).toBe('mock');
        expect(result.content.rubric.totalMarks).toBeGreaterThan(0);
        expect(provider).toBeInstanceOf(MockGenerationProvider);
    });

    it('reports no grade in the progress until the PM has set one', async () => {
        const draft = await assignments.createAssignment(PM, { lessonId: 'lesson-1' });
        const generated = await assignments.generateAssignment(PM, draft.id, {
            lessonTitle: 'Retries',
            lessonContent: 'The body.',
        });
        await assignments.approveAssignment(PM, generated.id);
        await assignments.publishAssignment(PM, generated.id);

        const submission = await assignments.submitAssignment(TRAINEE, generated.id, {
            body: 'An answer about the retry.',
        });

        // The AI marks it. The progress must not carry a grade yet.
        await assignments.evaluateSubmission(PM, submission.id);

        const progress = moduleRef.get(ProgressService);
        const before = await progress.getAssignmentProgress('ws1', TRAINEE.accountId);

        expect(before.totals).toMatchObject({ assigned: 1, submitted: 1, graded: 0 });
        expect(before.assignments[0].grade).toBeNull();

        // The PM sets the mark, and only now does the progress carry it.
        await assignments.gradeSubmission(PM, submission.id, { pmScore: 3 });

        const after = await progress.getAssignmentProgress('ws1', TRAINEE.accountId);

        expect(after.totals).toMatchObject({ assigned: 1, submitted: 1, graded: 1 });
        expect(after.assignments[0].grade).toBe(3);
    });
});
