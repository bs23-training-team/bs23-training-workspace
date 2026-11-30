import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {
  ActivePolicyResponse,
  PolicyDraftDetail,
  PolicyVersionSummary,
} from '@bs23/contracts';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { UpdateDraftDto } from './dto/update-draft.dto.js';
import { policyActor, type RequestWithUser } from './policy.actor.js';
import { PolicyService, type UploadedPdf } from './policy.service.js';

// `expectedType` keeps validation working when decorator metadata is not emitted (Vitest).
const validation = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, expectedType: UpdateDraftDto });
const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Thin HTTP layer for the policy page. Every route names its role: RolesGuard lets a route through
 * when it has no @Roles, so a missing decorator would be a hole (policy.controller.spec.ts checks this).
 */
@Controller('policy')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PolicyController {
  constructor(private readonly policy: PolicyService) {}

  @Get()
  @Roles('PM', 'USER')
  getActive(@Req() req: RequestWithUser): Promise<ActivePolicyResponse> {
    return this.policy.getActive(policyActor(req));
  }

  @Post('drafts')
  @Roles('PM')
  @UseInterceptors(FileInterceptor('file'))
  createDraft(@Req() req: RequestWithUser, @UploadedFile() file: UploadedPdf): Promise<PolicyDraftDetail> {
    return this.policy.createDraft(policyActor(req), file);
  }

  @Get('drafts/:id')
  @Roles('PM')
  getDraft(@Req() req: RequestWithUser, @Param('id', uuid) id: string): Promise<PolicyDraftDetail> {
    return this.policy.getDraft(policyActor(req), id);
  }

  @Patch('drafts/:id')
  @Roles('PM')
  updateDraft(
    @Req() req: RequestWithUser,
    @Param('id', uuid) id: string,
    @Body(validation) body: UpdateDraftDto,
  ): Promise<PolicyDraftDetail> {
    return this.policy.updateDraft(policyActor(req), id, body);
  }

  @Post('drafts/:id/publish')
  @Roles('PM')
  @HttpCode(200)
  publish(@Req() req: RequestWithUser, @Param('id', uuid) id: string): Promise<PolicyVersionSummary> {
    return this.policy.publishDraft(policyActor(req), id);
  }

  @Get('versions')
  @Roles('PM')
  listVersions(@Req() req: RequestWithUser): Promise<PolicyVersionSummary[]> {
    return this.policy.listVersions(policyActor(req));
  }

  @Post('versions/:id/activate')
  @Roles('PM')
  @HttpCode(200)
  activate(@Req() req: RequestWithUser, @Param('id', uuid) id: string): Promise<PolicyVersionSummary> {
    return this.policy.activateVersion(policyActor(req), id);
  }

  @Get('versions/:id/file')
  @Roles('PM')
  @Header('Content-Type', 'application/pdf')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  async downloadFile(@Req() req: RequestWithUser, @Param('id', uuid) id: string): Promise<StreamableFile> {
    const file = await this.policy.getOriginalFile(policyActor(req), id);
    // ASCII-only fallback plus the UTF-8 form; the stored name is display text, not a path.
    const ascii = file.fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    return new StreamableFile(file.data, {
      type: 'application/pdf',
      disposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      length: file.data.length,
    });
  }
}
