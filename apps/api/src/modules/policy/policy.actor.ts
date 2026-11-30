import { UnauthorizedException } from '@nestjs/common';

/** Who is calling. Built only from `req.user`, which JwtAuthGuard sets (docs/architecture.md §3.3 rule 7). */
export type PolicyActor = { accountId: string; workspaceId: string; role: 'PM' | 'USER' };

export type RequestWithUser = {
  user?: { sub?: string; workspaceId?: string; role?: 'PM' | 'USER' };
};

export function policyActor(req: RequestWithUser): PolicyActor {
  const user = req.user;
  if (!user?.sub || !user.workspaceId || (user.role !== 'PM' && user.role !== 'USER')) {
    throw new UnauthorizedException('Access token is required.');
  }
  return { accountId: user.sub, workspaceId: user.workspaceId, role: user.role };
}
