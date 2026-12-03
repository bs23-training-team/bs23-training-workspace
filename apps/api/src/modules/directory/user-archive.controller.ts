import { BadRequestException, Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ARCHIVE_REASONS, type ArchiveReason, type UserProfileResponse } from '@bs23/contracts';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { requirePm, type RequestWithUser } from './directory.actor.js';
import { UserArchiveService } from './user-archive.service.js';

/** HTTP only: check the shape of the body, call the service. The rules are in UserArchiveService. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
@Controller('directory/users')
export class UserArchiveController {
  constructor(private readonly archive: UserArchiveService) {}

  @Post(':userId/archive')
  @HttpCode(200)
  archiveUser(
    @Param('userId') userId: string,
    @Req() req: RequestWithUser,
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<UserProfileResponse> {
    const actor = requirePm(req);
    const reason = body?.reason;
    if (typeof reason !== 'string' || !(ARCHIVE_REASONS as readonly string[]).includes(reason)) {
      throw new BadRequestException('Choose a reason.');
    }
    const note = typeof body?.note === 'string' ? body.note : '';
    return this.archive.archiveUser(actor, userId, { reason: reason as ArchiveReason, note });
  }
}
