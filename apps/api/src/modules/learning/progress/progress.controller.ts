import { Controller, Get, Req, UseGuards } from '@nestjs/common';

import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';

import { traineeActor, type AssignmentRequest } from '../assignment/assignment.actor.js';
import { ProgressService, type AssignmentProgress } from './progress.service.js';

/**
 * The HTTP routes of the assignment results.
 *
 * ## The route is thin on purpose
 *
 * The controller reads the identity from `req.user`, hands it to the progress service and returns
 * the answer. It decides nothing about the counts, the workspace or the "latest submission wins"
 * rule — the service owns those (architecture.md §3.3).
 *
 * ## It is a trainee route
 *
 * The results are the trainee's own: the marks they got and the feedback they were given. A PM
 * reads the results through the assignment routes instead, which show the whole workspace's
 * submissions rather than one trainee's.
 */
@Controller('learning/progress')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER')
export class ProgressController {
    constructor(private readonly progress: ProgressService) {}

    /** The assignment results of the trainee. */
    @Get('assignments')
    getAssignmentProgress(@Req() req: AssignmentRequest): Promise<AssignmentProgress> {
        const actor = traineeActor(req);
        return this.progress.getAssignmentProgress(actor.workspaceId, actor.accountId);
    }
}
