import {
    BadRequestException,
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
import { learningValidation } from '../dto/base.dto.js';
import { SubmitQuizDto } from './dto/quiz.dto.js';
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
        @Body(learningValidation(SubmitQuizDto)) dto: SubmitQuizDto,
    ): Promise<unknown> {
        return this.quiz.submitAttempt(
            toQuizActor(traineeActor(req)),
            attemptId,
            QuizController.readAnswers(dto),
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
     * The body has already been checked by the validation pipe: the answers are an array of at
     * most a hundred, and every one of them names a question. What is checked **here** is the
     * rule the pipe cannot know: an answer carries either an option or some text, and one that
     * carries neither — or both — is refused before E03 is asked to grade it.
     */
    private static readAnswers(dto: SubmitQuizDto): {
        questionId: string;
        selectedOptionId?: string;
        answerText?: string;
    }[] {
        const answers = dto?.answers;
        if (!Array.isArray(answers)) {
            throw new BadRequestException('The answers are required.');
        }
        return answers.map((answer) => {
            const hasOption = typeof answer.selectedOptionId === 'string' && answer.selectedOptionId !== '';
            const hasText = typeof answer.answerText === 'string' && answer.answerText !== '';
            if (!hasOption && !hasText) {
                throw new BadRequestException(
                    'Each answer must choose an option or carry some text.',
                );
            }
            if (hasOption && hasText) {
                throw new BadRequestException(
                    'Each answer must either choose an option or carry some text, not both.',
                );
            }
            return {
                questionId: answer.questionId,
                selectedOptionId: hasOption ? answer.selectedOptionId : undefined,
                answerText: hasText ? answer.answerText : undefined,
            };
        });
    }
}
