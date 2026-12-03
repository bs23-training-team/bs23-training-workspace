import { BadRequestException, Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { UserProfileResponse } from '@bs23/contracts';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { requirePm, type RequestWithUser } from './directory.actor.js';
import { UserActivateService } from './user-activate.service.js';

/** HTTP only: check the shape of the body, call the service. The rules are in UserActivateService. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
@Controller('directory/users')
export class UserActivateController {
  constructor(private readonly activate: UserActivateService) {}

  @Post(':userId/activate')
  @HttpCode(200)
  activateUser(
    @Param('userId') userId: string,
    @Req() req: RequestWithUser,
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<UserProfileResponse> {
    const actor = requirePm(req);
    const date = body?.departureDate;
    if (date !== undefined && date !== null && typeof date !== 'string') throw new BadRequestException('Enter the date as YYYY-MM-DD.');
    return this.activate.activateUser(actor, userId, { departureDate: typeof date === 'string' ? date : undefined });
  }
}
