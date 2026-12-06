import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

import type { AssignmentActor } from './assignment.service.js';

/**
 * Shape of `req.user` populated by E01's `JwtAuthGuard` (docs/architecture.md §3.3 rule 7).
 */
export interface AssignmentRequest {
    user?: {
        sub?: string;
        sid?: string;
        workspaceId?: string;
        role?: 'PM' | 'USER';
    };
}

/**
 * The caller of the assignment service.
 *
 * The identity comes from `req.user` and nowhere else: never from the body, never from the path,
 * never from a query string. A missing session is a 401; a session of a role the route does not
 * allow is a 403.
 */
export function assignmentActor(req: AssignmentRequest): AssignmentActor {
    const user = req.user;

    if (!user || !user.sub || !user.workspaceId || !user.role) {
        throw new UnauthorizedException('User authentication is required.');
    }

    if (user.role !== 'PM' && user.role !== 'USER') {
        throw new UnauthorizedException('User authentication is required.');
    }

    return {
        accountId: user.sub,
        workspaceId: user.workspaceId,
        role: user.role,
    };
}

/**
 * The caller, when the route is a PM route.
 *
 * The check is repeated here rather than left to the service alone, so a route that forgot
 * `@Roles('PM')` still refuses a trainee.
 */
export function pmActor(req: AssignmentRequest): AssignmentActor {
    const actor = assignmentActor(req);
    if (actor.role !== 'PM') {
        throw new ForbiddenException('Project manager role is required.');
    }
    return actor;
}

/**
 * The caller, when the route is a trainee route.
 */
export function traineeActor(req: AssignmentRequest): AssignmentActor {
    const actor = assignmentActor(req);
    if (actor.role !== 'USER') {
        throw new ForbiddenException('Learner role is required.');
    }
    return actor;
}
