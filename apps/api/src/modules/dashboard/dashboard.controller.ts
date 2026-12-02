import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import type { PmDashboardResponse, TraineeDashboardResponse } from '@bs23/contracts';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { requirePm, requireUser, type RequestWithUser } from './dashboard.actor.js';
import { DashboardService } from './dashboard.service.js';

/** HTTP only: read the caller, call the service. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(@Inject(DashboardService) private readonly dashboard: DashboardService) {}

  @Roles('PM')
  @Get('pm')
  pm(@Req() req: RequestWithUser): Promise<PmDashboardResponse> {
    return this.dashboard.pmDashboard(requirePm(req));
  }

  @Roles('USER')
  @Get('me')
  me(@Req() req: RequestWithUser): Promise<TraineeDashboardResponse> {
    return this.dashboard.traineeDashboard(requireUser(req));
  }
}
