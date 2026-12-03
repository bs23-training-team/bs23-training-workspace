import { Controller, Get, Header, Param, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../identity/types.js';
import { ExpertiseSkillProfileService } from './expertise-skill-profile.service.js';

/** HTTP only: the PM comes from `req.user`, the user id from the URL. The rules are in ExpertiseSkillProfileService. */
@Controller('assessment/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
export class ExpertiseSkillProfileController {
  constructor(private readonly profile: ExpertiseSkillProfileService) {}

  @Get(':userId/skill-profile')
  @Header('Cache-Control', 'no-store')
  read(@Req() request: Partial<AuthenticatedRequest>, @Param('userId') userId: string) {
    if (!request.user) throw new UnauthorizedException();
    return this.profile.readLatest(request.user, userId);
  }
}
