import { Body, Controller, Delete, Get, Put, Req, UseGuards } from '@nestjs/common';
import type { MyPmProfileResponse } from '@bs23/contracts';
import { MyPmProfileService } from './my-pm-profile.service.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { Roles } from '../identity/decorators/access.decorators.js';
import { requirePm, type RequestWithUser } from './directory.actor.js';

/** HTTP only: the PM comes from `req.user`, never from the body or the URL. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PM')
@Controller('directory/pm-me')
export class MyPmProfileController {
  constructor(private readonly mine: MyPmProfileService) {}

  @Get()
  get(@Req() req: RequestWithUser): Promise<MyPmProfileResponse> {
    return this.mine.getMine(requirePm(req).pmId);
  }

  @Put()
  update(@Req() req: RequestWithUser, @Body() body: Record<string, unknown> | undefined): Promise<MyPmProfileResponse> {
    return this.mine.updateMine(
      requirePm(req).pmId,
      typeof body?.name === 'string' ? body.name : '',
      typeof body?.bio === 'string' ? body.bio : '',
    );
  }

  @Put('photo')
  setPhoto(@Req() req: RequestWithUser, @Body() body: Record<string, unknown> | undefined): Promise<MyPmProfileResponse> {
    return this.mine.setPhoto(requirePm(req).pmId, typeof body?.dataUrl === 'string' ? body.dataUrl : '');
  }

  @Delete('photo')
  removePhoto(@Req() req: RequestWithUser): Promise<MyPmProfileResponse> {
    return this.mine.removePhoto(requirePm(req).pmId);
  }
}
