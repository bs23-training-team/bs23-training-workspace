import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import { ROLES_KEY } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { ProgressController } from './progress.controller.js';

const traineeReq = {
    user: { sub: 'BS23001', sid: 's2', workspaceId: 'ws1', role: 'USER' as const },
};
const pmReq = {
    user: { sub: 'PM001', sid: 's1', workspaceId: 'ws1', role: 'PM' as const },
};

describe('ProgressController', () => {
    const progress = {
        getAssignmentProgress: vi.fn(),
    };
    const controller = new ProgressController(progress as never);

    beforeEach(() => vi.clearAllMocks());

    it('is behind the login guard', () => {
        expect(Reflect.getMetadata('__guards__', ProgressController)).toEqual([
            JwtAuthGuard,
            RolesGuard,
        ]);
    });

    it('is a trainee route', () => {
        expect(Reflect.getMetadata(ROLES_KEY, ProgressController)).toEqual(['USER']);
    });

    it('takes the identity only from req.user', async () => {
        await controller.getAssignmentProgress(traineeReq);

        expect(progress.getAssignmentProgress).toHaveBeenCalledWith('ws1', 'BS23001');
    });

    it('answers 401 when there is no req.user', () => {
        expect(() => controller.getAssignmentProgress({})).toThrow(UnauthorizedException);
        expect(progress.getAssignmentProgress).not.toHaveBeenCalled();
    });

    it('answers 403 when a PM reaches a trainee route', () => {
        expect(() => controller.getAssignmentProgress(pmReq)).toThrow(ForbiddenException);
        expect(progress.getAssignmentProgress).not.toHaveBeenCalled();
    });
});
