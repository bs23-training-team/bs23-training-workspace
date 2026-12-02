import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import { ROLES_KEY } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { AssignmentController } from './assignment.controller.js';

const pmReq = {
    user: { sub: 'PM001', sid: 's1', workspaceId: 'ws1', role: 'PM' as const },
};
const traineeReq = {
    user: { sub: 'BS23001', sid: 's2', workspaceId: 'ws1', role: 'USER' as const },
};

describe('AssignmentController', () => {
    const assignments = {
        listAssignments: vi.fn(),
        getAssignment: vi.fn(),
        createAssignment: vi.fn(),
        generateAssignment: vi.fn(),
        approveAssignment: vi.fn(),
        rejectAssignment: vi.fn(),
        requestRevision: vi.fn(),
        publishAssignment: vi.fn(),
        evaluateSubmission: vi.fn(),
        listEvaluations: vi.fn(),
        gradeSubmission: vi.fn(),
        listTraineeAssignments: vi.fn(),
        getTraineeAssignment: vi.fn(),
        submitAssignment: vi.fn(),
        listSubmissions: vi.fn(),
    };
    const controller = new AssignmentController(assignments as never);

    beforeEach(() => vi.clearAllMocks());

    it('is behind the login guard', () => {
        expect(Reflect.getMetadata('__guards__', AssignmentController)).toEqual([
            JwtAuthGuard,
            RolesGuard,
        ]);
    });

    it('names the role of every route', () => {
        // The handlers are read off the prototype through a lookup, so the reference is never
        // detached from the class.
        const proto = AssignmentController.prototype as unknown as Record<string, object>;
        const roleOf = (name: string): unknown => Reflect.getMetadata(ROLES_KEY, proto[name]);

        // A PM route.
        expect(roleOf('createAssignment')).toEqual(['PM']);
        expect(roleOf('approveAssignment')).toEqual(['PM']);
        expect(roleOf('gradeSubmission')).toEqual(['PM']);

        // A trainee route.
        expect(roleOf('listMyAssignments')).toEqual(['USER']);
        expect(roleOf('submitAssignment')).toEqual(['USER']);
    });

    it('takes the identity only from req.user', async () => {
        await controller.listAssignments(pmReq);
        expect(assignments.listAssignments).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            undefined,
        );

        await controller.listMyAssignments(traineeReq);
        expect(assignments.listTraineeAssignments).toHaveBeenCalledWith({
            accountId: 'BS23001',
            workspaceId: 'ws1',
            role: 'USER',
        });
    });

    it('passes the filters of the list route', async () => {
        await controller.listAssignments(pmReq, 'lesson-1', 'APPROVED');
        expect(assignments.listAssignments).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            { lessonId: 'lesson-1', status: 'APPROVED' },
        );
    });

    it('answers 401 when there is no req.user', () => {
        expect(() => controller.listAssignments({})).toThrow(UnauthorizedException);
        expect(() => controller.createAssignment({}, { lessonId: 'l1' })).toThrow(
            UnauthorizedException,
        );
        expect(() => controller.listMyAssignments({})).toThrow(UnauthorizedException);

        expect(assignments.listAssignments).not.toHaveBeenCalled();
        expect(assignments.listTraineeAssignments).not.toHaveBeenCalled();
    });

    it('answers 403 when a trainee reaches a PM route', () => {
        expect(() => controller.listAssignments(traineeReq)).toThrow(ForbiddenException);
        expect(() => controller.approveAssignment(traineeReq, 'a1')).toThrow(
            ForbiddenException,
        );
        expect(() => controller.gradeSubmission(traineeReq, 's1', { pmScore: 5 })).toThrow(
            ForbiddenException,
        );
    });

    it('answers 403 when a PM reaches a trainee route', () => {
        expect(() => controller.listMyAssignments(pmReq)).toThrow(ForbiddenException);
        expect(() => controller.submitAssignment(pmReq, 'a1', { body: 'x' })).toThrow(
            ForbiddenException,
        );
    });

    it('passes the body of the create route', async () => {
        await controller.createAssignment(pmReq, {
            lessonId: 'lesson-1',
            dueDate: '2026-12-31',
            maxSubmissions: 2,
        });

        expect(assignments.createAssignment).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            { lessonId: 'lesson-1', dueDate: '2026-12-31', maxSubmissions: 2 },
        );
    });

    it('passes the body of the generate route', async () => {
        await controller.generateAssignment(pmReq, 'a1', {
            lessonTitle: 'Retries',
            lessonContent: 'The body.',
        });

        expect(assignments.generateAssignment).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            'a1',
            { lessonTitle: 'Retries', lessonContent: 'The body.', sourceEventId: null },
        );
    });

    it('passes the reason of the reject route', async () => {
        await controller.rejectAssignment(pmReq, 'a1', { reason: 'Too vague.' });
        expect(assignments.rejectAssignment).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            'a1',
            'Too vague.',
        );
    });

    it('passes the body of the grade route', async () => {
        await controller.gradeSubmission(pmReq, 's1', {
            pmScore: 8,
            pmComment: 'Good.',
            feedback: 'Well done.',
        });

        expect(assignments.gradeSubmission).toHaveBeenCalledWith(
            { accountId: 'PM001', workspaceId: 'ws1', role: 'PM' },
            's1',
            { pmScore: 8, pmComment: 'Good.', feedback: 'Well done.' },
        );
    });

    it('passes the body of the submit route', async () => {
        await controller.submitAssignment(traineeReq, 'a1', { body: 'My answer.' });

        expect(assignments.submitAssignment).toHaveBeenCalledWith(
            { accountId: 'BS23001', workspaceId: 'ws1', role: 'USER' },
            'a1',
            { body: 'My answer.', attachments: null },
        );
    });
});
