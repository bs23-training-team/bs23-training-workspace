import { Body, Controller, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { actorOf, type RequestWithUser } from '../request-actor.js';
import { type ManualAttendanceResult, ManualAttendanceService } from './manual-attendance.service.js';

/** A PM enters an attendance row for one of their trainees. */
@Controller('attendance/manual')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
export class ManualAttendanceController {
  constructor(@Inject(ManualAttendanceService) private readonly manual: ManualAttendanceService) {}

  @Post()
  create(@Req() req: RequestWithUser, @Body() body: unknown): Promise<ManualAttendanceResult> {
    return this.manual.create(actorOf(req), body);
  }
}
