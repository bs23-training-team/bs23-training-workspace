import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { actorOf, type RequestWithUser } from '../request-actor.js';
import type { LeaveItem } from './leave.dto.js';
import { LeaveService } from './leave.service.js';

@Controller('leave')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LeaveController {
  constructor(@Inject(LeaveService) private readonly leave: LeaveService) {}

  @Post()
  @Roles('USER')
  create(@Req() req: RequestWithUser, @Body() body: unknown): Promise<LeaveItem> {
    return this.leave.create(actorOf(req), body);
  }

  // Declared before ':id' routes so "mine" is never read as an id.
  @Get('mine')
  @Roles('USER')
  mine(@Req() req: RequestWithUser): Promise<{ items: LeaveItem[] }> {
    return this.leave.listMine(actorOf(req));
  }

  @Get()
  @Roles('PM')
  list(@Req() req: RequestWithUser, @Query('status') status?: string): Promise<{ items: LeaveItem[] }> {
    return this.leave.listForPm(actorOf(req), status);
  }

  @Patch(':id/decision')
  @HttpCode(200)
  @Roles('PM')
  decide(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown): Promise<LeaveItem> {
    return this.leave.decide(actorOf(req), id, body);
  }
}
