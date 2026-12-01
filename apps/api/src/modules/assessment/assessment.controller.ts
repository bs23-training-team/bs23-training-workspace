import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../identity/types.js';
import { intakeFormOptions } from './intake-input.js';
import { AssessmentService } from './assessment.service.js';
import { ExpertiseQuestionsService } from './expertise-questions.service.js';
import { ExpertiseTimerService } from './expertise-timer.service.js';

@Controller('assessment')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER')
export class AssessmentController {
  constructor(
    private readonly assessment: AssessmentService,
    private readonly expertiseQuestions: ExpertiseQuestionsService,
    private readonly expertiseTimer: ExpertiseTimerService,
  ) {}

  @Get('current')
  @Header('Cache-Control', 'no-store')
  currentAssessment(@Req() request: Partial<AuthenticatedRequest>) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.current(request.user);
  }

  @Get('intake/form')
  intakeForm() {
    return intakeFormOptions;
  }

  @Get('notifications')
  @Roles('PM')
  inbox(@Req() request: Partial<AuthenticatedRequest>) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.inbox(request.user);
  }

  @Get('intakes/:id')
  @Roles('PM')
  readIntake(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.readIntake(request.user, id);
  }

  @Patch('intakes/:id/configuration')
  @Roles('PM')
  configureIntake(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.configureIntake(request.user, id, body);
  }

  @Post('intake/questions')
  @HttpCode(200)
  intakeQuestions(
    @Req() request: Partial<AuthenticatedRequest>,
    @Body() body: unknown,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.intakeQuestions(request.user, body);
  }

  @Post('intake')
  @HttpCode(200)
  submitIntake(
    @Req() request: Partial<AuthenticatedRequest>,
    @Body() body: unknown,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.assessment.submitIntake(request.user, body);
  }

  @Get('intakes/:id/question-set')
  @Header('Cache-Control', 'no-store')
  readQuestionSet(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.expertiseQuestions.read(request.user, id);
  }

  @Post('intakes/:id/start')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  startAssessment(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.expertiseTimer.start(request.user, id);
  }

  @Get('intakes/:id/timer')
  @Header('Cache-Control', 'no-store')
  readAssessmentTimer(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.expertiseTimer.read(request.user, id);
  }

  @Post('intakes/:id/question-set')
  @HttpCode(200)
  generateQuestionSet(
    @Req() request: Partial<AuthenticatedRequest>,
    @Param('id') id: string,
  ) {
    if (!request.user) throw new UnauthorizedException();
    return this.expertiseQuestions.generate(request.user, id);
  }
}
