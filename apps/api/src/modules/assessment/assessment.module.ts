import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AssessmentController } from './assessment.controller.js';
import { AssessmentService } from './assessment.service.js';
import { ExpertiseRecommendationsService } from './expertise-recommendations.service.js';
import { ExpertiseSkillResultsService } from './expertise-skill-results.service.js';
import { ExpertiseSkillAnalysisService } from './expertise-skill-analysis.service.js';
import { ExpertiseGradingService } from './expertise-grading.service.js';
import { ExpertiseSubmissionService } from './expertise-submission.service.js';
import { ExpertiseProctoringService } from './expertise-proctoring.service.js';
import { ExpertiseAnswersService } from './expertise-answers.service.js';
import { ExpertiseQuestionsService } from './expertise-questions.service.js';
import { ExpertiseTimerService } from './expertise-timer.service.js';
import { IntakeQuestionsService } from './intake-questions.service.js';

// Owner: E03. Already registered in src/app.module.ts: do not edit app.module.ts.
@Module({
  imports: [IdentityModule, NotificationsModule],
  controllers: [AssessmentController],
  providers: [
    AssessmentService,
    ExpertiseRecommendationsService,
    ExpertiseSkillResultsService,
    ExpertiseSkillAnalysisService,
    ExpertiseGradingService,
    ExpertiseSubmissionService,
    ExpertiseProctoringService,
    ExpertiseAnswersService,
    ExpertiseQuestionsService,
    ExpertiseTimerService,
    IntakeQuestionsService,
  ],
})
export class AssessmentModule {}
