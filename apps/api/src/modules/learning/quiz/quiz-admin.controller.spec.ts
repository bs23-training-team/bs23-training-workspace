import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import { ROLES_KEY } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';

import { QuizAdminController } from './quiz-admin.controller.js';

const pmReq = {
    user: { sub: 'PM001', sid: 's1', workspaceId: 'ws1', role: 'PM' as const },
};
const traineeReq = {
    user: { sub: 'BS23001', sid: 's2', workspaceId: 'ws1', role: 'USER' as const },
};

describe('QuizAdminController', () => {
    const quizzes = {
        generateQuizForLesson: vi.fn(),
        previewQuizSetRequest: vi.fn(),
    };
    const controller = new QuizAdminController(quizzes as never);

    beforeEach(() => vi.clearAllMocks());

    it('is behind the login guard', () => {
        expect(Reflect.getMetadata('__guards__', QuizAdminController)).toEqual([
            JwtAuthGuard,
            RolesGuard,
        ]);
    });

    it('is a PM route', () => {
        // The role is on the class, so it is read off the class rather than off a method.
        expect(Reflect.getMetadata(ROLES_KEY, QuizAdminController)).toEqual(['PM']);
    });

    it('takes the identity only from req.user', async () => {
        await controller.generateQuiz(pmReq, { lessonId: 'lesson-1' });

        expect(quizzes.generateQuizForLesson).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            expect.objectContaining({ lessonId: 'lesson-1' }),
        );
    });

    it('answers 401 when there is no req.user', () => {
        expect(() => controller.generateQuiz({}, { lessonId: 'lesson-1' })).toThrow(
            UnauthorizedException,
        );
        expect(quizzes.generateQuizForLesson).not.toHaveBeenCalled();
    });

    it('answers 403 when a trainee reaches a PM route', () => {
        expect(() => controller.generateQuiz(traineeReq, { lessonId: 'lesson-1' })).toThrow(
            ForbiddenException,
        );
    });

    it('passes the body of the generate route', async () => {
        await controller.generateQuiz(pmReq, {
            lessonId: 'lesson-1',
            moduleId: 'module-1',
            courseId: 'course-1',
            title: 'Retries quiz',
            durationMin: 20,
            attemptLimit: 2,
        });

        expect(quizzes.generateQuizForLesson).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            {
                lessonId: 'lesson-1',
                moduleId: 'module-1',
                courseId: 'course-1',
                title: 'Retries quiz',
                durationMin: 20,
                attemptLimit: 2,
                sourceEventId: null,
            },
        );
    });

    it('takes the lesson id from the path when there is one', async () => {
        await controller.generateQuizForLesson(pmReq, 'lesson-9', { lessonId: 'lesson-9' });

        expect(quizzes.generateQuizForLesson).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            expect.objectContaining({ lessonId: 'lesson-9' }),
        );
    });

    it('previews the request without asking E03', async () => {
        await controller.previewQuizSetRequest(pmReq, { lessonId: 'lesson-1' });

        expect(quizzes.previewQuizSetRequest).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            expect.objectContaining({ lessonId: 'lesson-1' }),
        );
    });
});
