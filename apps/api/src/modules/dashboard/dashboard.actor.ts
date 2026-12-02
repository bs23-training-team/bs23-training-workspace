import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

/** The signed-in PM, taken from `req.user` (docs/architecture.md section 3.3, rule 7). */
export interface PmActor {
  pmId: string;
  workspaceId: string;
}

/** The signed-in user (login role `USER`). */
export interface UserActor {
  userId: string;
  workspaceId: string;
}

export interface RequestWithUser {
  user?: { sub?: string; sid?: string; workspaceId?: string; role?: string };
}

function requireRole(req: RequestWithUser, role: 'PM' | 'USER'): { sub: string; workspaceId: string } {
  const user = req.user;
  if (!user?.sub || !user.workspaceId) throw new UnauthorizedException('Authentication is required.');
  if (user.role !== role) throw new ForbiddenException(`${role} role is required.`);
  return { sub: user.sub, workspaceId: user.workspaceId };
}

export function requirePm(req: RequestWithUser): PmActor {
  const { sub, workspaceId } = requireRole(req, 'PM');
  return { pmId: sub, workspaceId };
}

export function requireUser(req: RequestWithUser): UserActor {
  const { sub, workspaceId } = requireRole(req, 'USER');
  return { userId: sub, workspaceId };
}
