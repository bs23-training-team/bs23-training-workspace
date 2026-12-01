import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { actorOf, type RequestWithUser } from '../request-actor.js';
import type { ReconItem } from './reconciliation.dto.js';
import { ReconciliationService } from './reconciliation.service.js';

@Controller('reconciliation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReconciliationController {
  constructor(@Inject(ReconciliationService) private readonly recon: ReconciliationService) {}

  @Post()
  @Roles('USER')
  create(@Req() req: RequestWithUser, @Body() body: unknown): Promise<ReconItem> {
    return this.recon.create(actorOf(req), body);
  }

  @Get('mine')
  @Roles('USER')
  mine(@Req() req: RequestWithUser): Promise<{ items: ReconItem[] }> {
    return this.recon.listMine(actorOf(req));
  }

  @Get()
  @Roles('PM')
  list(@Req() req: RequestWithUser, @Query('status') status?: string): Promise<{ items: ReconItem[] }> {
    return this.recon.listForPm(actorOf(req), status);
  }

  @Patch(':id/resolve')
  @HttpCode(200)
  @Roles('PM')
  resolve(@Req() req: RequestWithUser, @Param('id') id: string): Promise<ReconItem> {
    return this.recon.resolve(actorOf(req), id);
  }
}
