import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { actorOf, type RequestWithUser } from '../request-actor.js';
import type { MeetingsResponse } from './meetings.dto.js';
import { MeetingsService } from './meetings.service.js';

/** Read-only. Teams-style records derived from the DS sheet Blockers column (no Teams API exists). */
@Controller('attendance/meetings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM', 'USER')
export class MeetingsController {
  constructor(@Inject(MeetingsService) private readonly meetings: MeetingsService) {}

  @Get()
  get(
    @Req() req: RequestWithUser,
    @Query('traineeId') traineeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<MeetingsResponse> {
    return this.meetings.getMeetings(actorOf(req), { traineeId, from, to });
  }
}
