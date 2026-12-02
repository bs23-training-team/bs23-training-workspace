import { Module } from '@nestjs/common';

// Owner: E05. Already registered in src/app.module.ts: do not edit app.module.ts.
//
// IdentityModule exports JwtAuthGuard and RolesGuard, which protect every route here.
import { IdentityModule } from '../identity/identity.module.js';
import { AssignmentController } from './assignment/assignment.controller.js';
import { AssignmentService } from './assignment/assignment.service.js';
import { InMemoryAssignmentStore } from './assignment/assignment-store.port.js';
import {
    USER_DIRECTORY_PORT,
    PrismaUserDirectory,
} from './assignment/user-directory.port.js';
import {
    LESSON_CONTENT_PORT,
    InMemoryLessonContentPort,
} from './content/lesson-content.port.js';
import { EVALUATION_PROVIDER, MockEvaluationProvider } from './evaluation/evaluation-provider.port.js';
import { GENERATION_PROVIDER } from './generation/generation-provider.port.js';
import { GenerationPromptService } from './generation/generation-prompt.service.js';
import { GenerationService } from './generation/generation.service.js';
import { MockGenerationProvider } from './generation/mock-generation.provider.js';
import { OpenRouterGenerationProvider } from './generation/openrouter-generation.provider.js';
import { LearningController } from './learning.controller.js';
import { LearningService } from './learning.service.js';
import { ProgressController } from './progress/progress.controller.js';
import { ProgressService } from './progress/progress.service.js';

/**
 * The learning module.
 *
 * ## The providers that are bound here
 *
 * - {@link GENERATION_PROVIDER} — the AI that writes the assignment. It is the OpenRouter provider
 *   when `OPENROUTER_API_KEY` is set, and the mock otherwise, so the API runs without an API key
 *   and a local developer sees a generated assignment rather than an error.
 * - {@link EVALUATION_PROVIDER} — the AI that marks an answer against a rubric. It is the mock.
 * - {@link LESSON_CONTENT_PORT} — E04's authorized lesson-content read path. It is the in-memory
 *   implementation, because E04's `CourseService.getLessonContent` does not exist yet.
 * - {@link USER_DIRECTORY_PORT} — the `User` table, read to learn which PM manages a trainee. It
 *   is the Prisma-backed implementation: the table exists, and E05 reads two columns of it.
 *
 * ## The store
 *
 * The assignment store is the in-memory implementation. **It is not durable**: the assignments,
 * the submissions and the evaluations live in the memory of the API process until E11 approves the
 * models. The port is in `assignment/assignment-store.port.ts`.
 */
@Module({
    imports: [IdentityModule],
    controllers: [
        LearningController,
        AssignmentController,
        ProgressController,
    ],
    providers: [
        LearningService,
        AssignmentService,
        GenerationService,
        GenerationPromptService,
        ProgressService,
        { provide: 'E05_ASSIGNMENT_STORE', useClass: InMemoryAssignmentStore },
        {
            provide: GENERATION_PROVIDER,
            useFactory: () => {
                const provider = new OpenRouterGenerationProvider();
                return provider.isConfigured ? provider : new MockGenerationProvider();
            },
        },
        { provide: EVALUATION_PROVIDER, useClass: MockEvaluationProvider },
        { provide: LESSON_CONTENT_PORT, useClass: InMemoryLessonContentPort },
        { provide: USER_DIRECTORY_PORT, useClass: PrismaUserDirectory },
    ],
    exports: [
        LearningService,
        AssignmentService,
        GenerationService,
        ProgressService,
    ],
})
export class LearningModule {}
