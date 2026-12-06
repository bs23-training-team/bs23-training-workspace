import {
    BadRequestException,
    ForbiddenException,
    UnauthorizedException,
    ValidationPipe,
} from '@nestjs/common';

import { ROLES_KEY } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';

import { QuizController } from './quiz.controller.js';
import { SubmitQuizDto } from './dto/quiz.dto.js';

const traineeReq = {
    user: { sub: 'BS23001', sid: 's1', workspaceId: 'ws1', role: 'USER' as const },
};
const pmReq = {
    user: { sub: 'PM001', sid: 's2', workspaceId: 'ws1', role: 'PM' as const },
};

/**
 * The pipe the route uses, so the test checks the same rules the route applies.
 *
 * `expectedType` is given because the test runner does not emit the decorator metadata a real
 * build does; the pipe then validates the same way either way.
 */
const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    expectedType: SubmitQuizDto,
});

describe('QuizController', () => {
    const quizzes = {
        getTopicQuiz: vi.fn(),
        startAttempt: vi.fn(),
        submitAttempt: vi.fn(),
        getAttempt: vi.fn(),
    };
    const controller = new QuizController(quizzes as never);

    beforeEach(() => vi.clearAllMocks());

    it('is behind the login guard', () => {
        expect(Reflect.getMetadata('__guards__', QuizController)).toEqual([
            JwtAuthGuard,
            RolesGuard,
        ]);
    });

    it('is a trainee route', () => {
        expect(Reflect.getMetadata(ROLES_KEY, QuizController)).toEqual(['USER']);
    });

    it('takes the identity only from req.user', async () => {
        await controller.getTopicQuiz(traineeReq, 'module-1');

        expect(quizzes.getTopicQuiz).toHaveBeenCalledWith(
            { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            'module-1',
        );
    });

    it('answers 401 when there is no req.user', () => {
        expect(() => controller.getTopicQuiz({}, 'module-1')).toThrow(UnauthorizedException);
        expect(quizzes.getTopicQuiz).not.toHaveBeenCalled();
    });

    it('answers 403 when a PM reaches a trainee route', () => {
        expect(() => controller.getTopicQuiz(pmReq, 'module-1')).toThrow(ForbiddenException);
    });

    // ------------------------------------------------------------------
    // The status codes of the expected failures
    // ------------------------------------------------------------------

    it('answers 404 when the topic has no quiz', async () => {
        quizzes.startAttempt.mockRejectedValue(
            Object.assign(new Error('This topic has no quiz.'), { status: 404 }),
        );

        await expect(controller.startAttempt(traineeReq, 'module-1')).rejects.toMatchObject({
            status: 404,
        });
    });

    it('answers 409 when the attempts are used up', async () => {
        quizzes.startAttempt.mockRejectedValue(
            Object.assign(new Error('The number of attempts has been reached.'), { status: 409 }),
        );

        await expect(controller.startAttempt(traineeReq, 'module-1')).rejects.toMatchObject({
            status: 409,
        });
    });

    it('answers 404 when the attempt does not exist', async () => {
        quizzes.getAttempt.mockRejectedValue(
            Object.assign(new Error('This attempt does not exist.'), { status: 404 }),
        );

        await expect(controller.getAttempt(traineeReq, 'attempt-1')).rejects.toMatchObject({
            status: 404,
        });
    });

    // ------------------------------------------------------------------
    // The submit body
    // ------------------------------------------------------------------

    it('passes the answers of a valid body to the service', async () => {
        const dto = await pipe.transform(
            {
                answers: [
                    { questionId: 'q1', selectedOptionId: 'o1' },
                    { questionId: 'q2', answerText: 'A short answer.' },
                ],
            },
            { type: 'body' },
        );

        await controller.submitAttempt(traineeReq, 'attempt-1', dto);

        expect(quizzes.submitAttempt).toHaveBeenCalledWith(
            { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            'attempt-1',
            [
                { questionId: 'q1', selectedOptionId: 'o1', answerText: undefined },
                { questionId: 'q2', selectedOptionId: undefined, answerText: 'A short answer.' },
            ],
        );
    });

    it('refuses a body with no answers', async () => {
        await expect(pipe.transform({ answers: 'not an array' }, { type: 'body' })).rejects.toThrow(
            BadRequestException,
        );
        expect(quizzes.submitAttempt).not.toHaveBeenCalled();
    });

    it('refuses more answers than the limit allows', async () => {
        const answers = Array.from({ length: 101 }, (_, index) => ({
            questionId: `q${index}`,
            selectedOptionId: 'o1',
        }));

        await expect(pipe.transform({ answers }, { type: 'body' })).rejects.toThrow(BadRequestException);
        expect(quizzes.submitAttempt).not.toHaveBeenCalled();
    });

    it('accepts exactly as many answers as the limit allows', async () => {
        const answers = Array.from({ length: 100 }, (_, index) => ({
            questionId: `q${index}`,
            selectedOptionId: 'o1',
        }));

        const dto = await pipe.transform({ answers }, { type: 'body' });
        expect(dto.answers).toHaveLength(100);
    });

    it('refuses an answer that does not name a question', async () => {
        await expect(
            pipe.transform({ answers: [{ selectedOptionId: 'o1' }] }, { type: 'body' }),
        ).rejects.toThrow(BadRequestException);
    });

    it('refuses a question id that is not a string', async () => {
        await expect(
            pipe.transform(
                { answers: [{ questionId: 42, selectedOptionId: 'o1' }] },
                { type: 'body' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('refuses a selected option that is not a string', async () => {
        await expect(
            pipe.transform(
                { answers: [{ questionId: 'q1', selectedOptionId: 42 }] },
                { type: 'body' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('refuses a written answer that is too long', async () => {
        await expect(
            pipe.transform(
                { answers: [{ questionId: 'q1', answerText: 'x'.repeat(2001) }] },
                { type: 'body' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('accepts a written answer that is as long as the limit allows', async () => {
        const dto = await pipe.transform(
            { answers: [{ questionId: 'q1', answerText: 'x'.repeat(2000) }] },
            { type: 'body' },
        );

        expect(dto.answers[0].answerText).toHaveLength(2000);
    });

    it('refuses an answer that carries neither an option nor any text', async () => {
        const dto = { answers: [{ questionId: 'q1' }] } as unknown as SubmitQuizDto;

        expect(() => controller.submitAttempt(traineeReq, 'attempt-1', dto)).toThrow(
            BadRequestException,
        );
        expect(quizzes.submitAttempt).not.toHaveBeenCalled();
    });

    it('refuses an answer that carries both an option and some text', async () => {
        const dto = {
            answers: [{ questionId: 'q1', selectedOptionId: 'o1', answerText: 'Also this.' }],
        } as unknown as SubmitQuizDto;

        expect(() => controller.submitAttempt(traineeReq, 'attempt-1', dto)).toThrow(
            BadRequestException,
        );
        expect(quizzes.submitAttempt).not.toHaveBeenCalled();
    });
});
