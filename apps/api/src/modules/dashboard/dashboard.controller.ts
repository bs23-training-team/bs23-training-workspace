import { BadRequestException, Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import type { PmDashboardResponse, TraineeDashboardResponse, UserProgressSummaryResponse } from '@bs23/contracts';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { requirePm, requireUser, type RequestWithUser } from './dashboard.actor.js';
import { DashboardService } from './dashboard.service.js';
import { MAX_SUMMARY_USERS, parseUserIds } from './user-summary.rules.js';
import { UserSummaryService } from './user-summary.service.js';

/** HTTP only: read the caller, call the service. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboard: DashboardService,
    @Inject(UserSummaryService) private readonly userSummaries: UserSummaryService,
  ) {}

  @Roles('PM')
  @Get('pm')
  pm(@Req() req: RequestWithUser): Promise<PmDashboardResponse> {
    return this.dashboard.pmDashboard(requirePm(req));
  }

  /** The progress, attendance and sprint columns of the All Users table, for the users on the page. */
  @Roles('PM')
  @Get('pm/user-summaries')
  summaries(@Req() req: RequestWithUser, @Query('ids') ids?: string): Promise<UserProgressSummaryResponse> {
    const userIds = parseUserIds(ids);
    if (!userIds) throw new BadRequestException(`ids must be 1 to ${MAX_SUMMARY_USERS} user IDs, separated by commas.`);
    return this.userSummaries.summaries(requirePm(req), userIds);
  }

  @Roles('USER')
  @Get('me')
  me(@Req() req: RequestWithUser): Promise<TraineeDashboardResponse> {
    return this.dashboard.traineeDashboard(requireUser(req));
  }
}
