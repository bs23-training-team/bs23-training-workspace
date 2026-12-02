import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ROLES_KEY } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { DashboardController } from './dashboard.controller.js';

const pmReq = { user: { sub: 'PM001', sid: 's1', workspaceId: 'ws1', role: 'PM' } };
const userReq = { user: { sub: 'BS0001', sid: 's2', workspaceId: 'ws1', role: 'USER' } };

describe('DashboardController', () => {
  const dashboard = { pmDashboard: vi.fn(), traineeDashboard: vi.fn() };
  const controller = new DashboardController(dashboard as never);

  beforeEach(() => vi.clearAllMocks());

  it('is behind the login guard, one role per route', () => {
    expect(Reflect.getMetadata('__guards__', DashboardController)).toEqual([JwtAuthGuard, RolesGuard]);
    expect(Reflect.getMetadata(ROLES_KEY, DashboardController.prototype.pm)).toEqual(['PM']);
    expect(Reflect.getMetadata(ROLES_KEY, DashboardController.prototype.me)).toEqual(['USER']);
  });

  it('takes the caller only from req.user', async () => {
    await controller.pm(pmReq);
    expect(dashboard.pmDashboard).toHaveBeenCalledWith({ pmId: 'PM001', workspaceId: 'ws1' });
    await controller.me(userReq);
    expect(dashboard.traineeDashboard).toHaveBeenCalledWith({ userId: 'BS0001', workspaceId: 'ws1' });
  });

  it('refuses a missing login and the wrong role', () => {
    expect(() => controller.pm({})).toThrow(UnauthorizedException);
    expect(() => controller.pm(userReq)).toThrow(ForbiddenException);
    expect(() => controller.me(pmReq)).toThrow(ForbiddenException);
    expect(dashboard.pmDashboard).not.toHaveBeenCalled();
  });
});
