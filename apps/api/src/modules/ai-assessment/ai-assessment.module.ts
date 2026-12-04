import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AiAssessmentEvidenceService } from './ai-assessment-evidence.service.js';
import { AiAssessmentController, MyFinalAssessmentsController } from './ai-assessment.controller.js';
import { AiAssessmentService } from './ai-assessment.service.js';
import { FinalAssessmentService } from './final-assessment.service.js';

@Module({
  imports: [IdentityModule, NotificationsModule],
  controllers: [AiAssessmentController, MyFinalAssessmentsController],
  providers: [AiAssessmentEvidenceService, AiAssessmentService, FinalAssessmentService],
})
export class AiAssessmentModule {}
