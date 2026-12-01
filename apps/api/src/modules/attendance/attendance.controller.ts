import { Controller, Get, Inject, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { AttendanceService } from './attendance.service.js';
import type { AttendanceActor, ErpAttendanceResponse } from './dto/erp-attendance.dto.js';

interface RequestWithUser {
  user?: { sub?: string; workspaceId?: string; role?: 'PM' | 'USER' };
}

/** Thin read-only controller. Attendance in this scope has GET routes only. */
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM', 'USER')
export class AttendanceController {
  constructor(@Inject(AttendanceService) private readonly attendance: AttendanceService) {}

  @Get('erp')
  getErp(
    @Req() req: RequestWithUser,
    @Query('traineeId') traineeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<ErpAttendanceResponse> {
    // Identity comes only from req.user (docs/architecture.md §3.3 rule 7).
    const { sub, workspaceId, role } = req.user ?? {};
    if (!sub || !workspaceId || !role) throw new UnauthorizedException('Authentication is required.');
    const actor: AttendanceActor = { sub, workspaceId, role };
    return this.attendance.getErpAttendance(actor, { traineeId, from, to });
  }
}
