import { Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';

import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { learningValidation } from '../dto/base.dto.js';

import { pmActor, type AssignmentRequest } from '../assignment/assignment.actor.js';
import { QuizAdminService, type QuizGenerationOutcome } from './quiz-admin.service.js';
import { GenerateQuizDto } from './dto/quiz.dto.js';

/**
 * The PM routes of the quiz.
 *
 * ## What these routes do
 *
 * They generate a batch of questions from a lesson and hand that batch to E03 as a **request**.
 * They do not create a question set: `QuestionSet`, `Question` and `QuestionOption` are E03's
 * models, and E05 writes none of them (docs/architecture.md §3.3 rule 5 — reading another
 * module's tables is allowed, writing to them is not).
 *
 * Every route is behind E01's `JwtAuthGuard` and `RolesGuard`, and every query is scoped to
 * `req.user.workspaceId`.
 */
@Controller('learning/quizzes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
export class QuizAdminController {
    constructor(private readonly quizzes: QuizAdminService) {}

    /**
     * Generate a quiz for a lesson and ask E03 to hold it.
     *
     * The batch is 15 questions: 8 `THEORETICAL` and 7 `ANALYTICAL`, four options A to D, one
     * correct answer each, one mark each, with an explanation. A batch that fails any check is
     * rejected entirely, and the route reports the failure rather than a short batch.
     */
    @Post('generate')
    @HttpCode(200)
    generateQuiz(
        @Req() req: AssignmentRequest,
        @Body(learningValidation(GenerateQuizDto)) dto: GenerateQuizDto,
    ): Promise<QuizGenerationOutcome> {
        return this.quizzes.generateQuizForLesson(pmActor(req), {
            lessonId: dto.lessonId,
            courseId: dto.courseId,
            moduleId: dto.moduleId,
            title: dto.title,
            durationMin: dto.durationMin,
            attemptLimit: dto.attemptLimit,
            sourceEventId: dto.sourceEventId ?? null,
        });
    }

    /** The request E05 would make of E03, without making it. */
    @Post('preview')
    @HttpCode(200)
    previewQuizSetRequest(
        @Req() req: AssignmentRequest,
        @Body(learningValidation(GenerateQuizDto)) dto: GenerateQuizDto,
    ): Promise<unknown> {
        return this.quizzes.previewQuizSetRequest(pmActor(req), {
            lessonId: dto.lessonId,
            courseId: dto.courseId,
            moduleId: dto.moduleId,
            title: dto.title,
        });
    }

    /** Generate a quiz for one lesson, by id in the path. */
    @Post('lessons/:lessonId')
    @HttpCode(200)
    generateQuizForLesson(
        @Req() req: AssignmentRequest,
        @Param('lessonId') lessonId: string,
        @Body(learningValidation(GenerateQuizDto)) dto: GenerateQuizDto,
    ): Promise<QuizGenerationOutcome> {
        return this.quizzes.generateQuizForLesson(pmActor(req), {
            lessonId,
            courseId: dto.courseId,
            moduleId: dto.moduleId,
            title: dto.title,
            durationMin: dto.durationMin,
            attemptLimit: dto.attemptLimit,
            sourceEventId: dto.sourceEventId ?? null,
        });
    }
}
