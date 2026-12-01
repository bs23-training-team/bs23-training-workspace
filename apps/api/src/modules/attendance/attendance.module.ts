import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { ErpModule } from './erp/erp.module.js';
import { AttendanceDevBootstrap } from './sync/dev-bootstrap.service.js';
import { ErpSyncService } from './sync/erp-sync.service.js';

// Owner: E07. Already registered in src/app.module.ts: do not edit app.module.ts.
// Add this module's controllers, providers (services) and exports here.
// Reference shape: src/health/ (docs/architecture.md §3).
@Module({
  imports: [IdentityModule, ErpModule],
  controllers: [AttendanceController],
  providers: [AttendanceService, ErpSyncService, AttendanceDevBootstrap],
  exports: [],
})
export class AttendanceModule {}
