import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';

import { CourseModule } from '../course/course.module.js';
import { CourseService } from '../course/course.service.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { IdentityModule } from '../identity/identity.module.js';

import { CourseLessonContentAdapter } from './content/course-lesson-content.adapter.js';
import { LESSON_CONTENT_PORT } from './content/lesson-content.port.js';
import { LearningModule } from './learning.module.js';
import { ensureLearningTestJwtSecrets } from './testing/test-env.js';

/**
 * The runtime wiring of the lesson-content port.
 *
 * ## What this test is about
 *
 * The port that carries E04's lesson markdown is the one dependency that **both** the assignment
 * lifecycle and the quiz generation sit on. If it is bound to the wrong implementation, every
 * generation in E05 quietly runs on nothing.
 *
 * So this test builds the **real** `LearningModule` — the one `app.module.ts` registers — and
 * checks that:
 *
 * - the container starts, with E04's `CourseModule` imported;
 * - `LESSON_CONTENT_PORT` resolves to the adapter over E04, and not to the in-memory
 *   implementation the tests use;
 * - E04's `CourseService` is reachable through `CourseModule`.
 */
describe('LearningModule — the lesson content port at runtime', () => {
    // The module below imports E01's IdentityModule, which refuses to start without two different
    // JWT secrets of at least 32 characters each. CI sets those only for the e2e job, so the
    // unit-test job supplies its own throwaway values before the container is created.
    ensureLearningTestJwtSecrets();

    let built: TestingModule | undefined;

    beforeAll(async () => {
        built = await Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({ isGlobal: true }),
                PrismaModule,
                IdentityModule,
                CourseModule,
                LearningModule,
            ],
        })
            .overrideProvider(PrismaService)
            // Nothing in this test touches the database. The stub keeps the container from
            // opening a connection.
            .useValue({})
            .compile();
    });

    afterAll(async () => {
        await built?.close();
        built = undefined;
    });

    it('starts the module with E04\'s course module imported', () => {
        expect(built).toBeDefined();
    });

    it('binds the lesson content port to the adapter over E04', () => {
        const port = built?.get(LESSON_CONTENT_PORT, { strict: false });

        expect(port).toBeInstanceOf(CourseLessonContentAdapter);
    });

    it('reaches E04\'s course service through the course module', () => {
        const courseService = built?.get(CourseService, { strict: false });

        expect(courseService).toBeDefined();
        expect(typeof courseService?.findLesson).toBe('function');
    });

    it('imports the course module, so E04\'s providers are in the container', () => {
        const imports = Reflect.getMetadata('imports', LearningModule) as unknown[];

        expect(imports).toContain(CourseModule);
    });

    it('keeps the in-memory implementation out of the runtime binding', () => {
        const providers = Reflect.getMetadata('providers', LearningModule) as unknown[];
        const lessonContentBinding = providers.find(
            (provider) =>
                typeof provider === 'object' &&
                provider !== null &&
                'provide' in provider &&
                (provider as { provide: unknown }).provide === LESSON_CONTENT_PORT,
        );

        expect(lessonContentBinding).toBeDefined();
        expect((lessonContentBinding as { useClass: unknown }).useClass).toBe(
            CourseLessonContentAdapter,
        );
    });
});
