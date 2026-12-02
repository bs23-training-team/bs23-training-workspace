import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';

import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';

import { traineeActor, type AssignmentRequest } from '../assignment/assignment.actor.js';
import { toQuizActor } from '../assignment/assignment.service.js';
import { QuizService, type TopicQuizResult } from './quiz.service.js';

/**
 * The HTTP routes of the quiz.
 *
 * ## The routes are thin on purpose
 *
 * Every call goes straight to E03's interface through the quiz service. E05 does not decide
 * anything about a quiz here: not the attempt limit, not the lifecycle, not the grade. Those are
 * E03's rules, and E03 applies them.
 *
 * The trainee is taken from `req.user` only.
 */
@Controller('learning/quiz')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER')
export class QuizController {
    constructor(private readonly quiz: QuizService) {}

    /** The quiz of a topic, with the trainee's attempts of it. */
    @Get('modules/:moduleId')
    getTopicQuiz(
        @Req() req: AssignmentRequest,
        @Param('moduleId') moduleId: string,
    ): Promise<TopicQuizResult> {
        return this.quiz.getTopicQuiz(toQuizActor(traineeActor(req)), moduleId);
    }

    /** Start an attempt of the quiz of a topic. */
    @Post('modules/:moduleId/attempts')
    @HttpCode(200)
    startAttempt(
        @Req() req: AssignmentRequest,
        @Param('moduleId') moduleId: string,
    ): Promise<unknown> {
        return this.quiz.startAttempt(toQuizActor(traineeActor(req)), moduleId);
    }

    /** Hand in the answers of an attempt. */
    @Post('attempts/:attemptId/submit')
    @HttpCode(200)
    submitAttempt(
        @Req() req: AssignmentRequest,
        @Param('attemptId') attemptId: string,
        @Body() body: { answers?: unknown },
    ): Promise<unknown> {
        return this.quiz.submitAttempt(
            toQuizActor(traineeActor(req)),
            attemptId,
            QuizController.readAnswers(body),
        );
    }

    /** The status of one attempt of the trainee. */
    @Get('attempts/:attemptId')
    getAttempt(
        @Req() req: AssignmentRequest,
        @Param('attemptId') attemptId: string,
    ): Promise<unknown> {
        return this.quiz.getAttempt(toQuizActor(traineeActor(req)), attemptId);
    }

    /**
     * The answers of a submit body.
     *
     * The body is read here and checked, rather than trusted: an answer names a question and
     * either an option or some text. Anything else is refused before E03 is called.
     */
    private static readAnswers(body: { answers?: unknown }): {
        questionId: string;
        selectedOptionId?: string;
        answerText?: string;
    }[] {
        const raw = body?.answers;
        if (!Array.isArray(raw)) {
            throw new Error('The answers are required.');
        }
        return raw.map((value) => {
            const answer = value as {
                questionId?: unknown;
                selectedOptionId?: unknown;
                answerText?: unknown;
            };
            if (typeof answer.questionId !== 'string' || !answer.questionId) {
                throw new Error('Each answer must name a question.');
            }
            return {
                questionId: answer.questionId,
                selectedOptionId:
                    typeof answer.selectedOptionId === 'string'
                        ? answer.selectedOptionId
                        : undefined,
                answerText:
                    typeof answer.answerText === 'string' ? answer.answerText : undefined,
            };
        });
    }
}
