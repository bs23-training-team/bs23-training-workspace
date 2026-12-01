import { Module } from '@nestjs/common';

// Owner: E05. Already registered in src/app.module.ts: do not edit app.module.ts.
//
// IdentityModule exports JwtAuthGuard and RolesGuard, which protect every route here.
import { IdentityModule } from '../identity/identity.module.js';
import { LearningController } from './learning.controller.js';
import { LearningService } from './learning.service.js';

@Module({
    imports: [IdentityModule],
    controllers: [LearningController],
    providers: [LearningService],
    exports: [LearningService],
})
export class LearningModule {}
