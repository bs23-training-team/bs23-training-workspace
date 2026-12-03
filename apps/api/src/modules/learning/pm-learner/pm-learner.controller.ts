import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';

import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';

import { pmActor, type AssignmentRequest } from '../assignment/assignment.actor.js';
import type { LearnerRoadmap } from '@bs23/contracts';
import type { AssignmentProgress } from '../progress/progress.service.js';
import { PmLearnerService } from './pm-learner.service.js';

/**
 * The PM's read-only view of one user's learning. The PM comes from `req.user`, the user id from the
 * URL; the rules are in {@link PmLearnerService}.
 */
@Controller('learning/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
export class PmLearnerController {
    constructor(private readonly learner: PmLearnerService) {}

    /** The courses assigned to the user, with progress. */
    @Get(':userId/roadmap')
    getRoadmap(@Req() req: AssignmentRequest, @Param('userId') userId: string): Promise<LearnerRoadmap> {
        return this.learner.getRoadmap(pmActor(req).workspaceId, userId);
    }

    /** The assignment results of the user. */
    @Get(':userId/progress')
    getProgress(@Req() req: AssignmentRequest, @Param('userId') userId: string): Promise<AssignmentProgress> {
        return this.learner.getProgress(pmActor(req).workspaceId, userId);
    }
}
