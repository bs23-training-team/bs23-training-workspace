import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { LeaveController } from './leave/leave.controller.js';
import { LeaveService } from './leave/leave.service.js';
import { ReconciliationController } from './reconciliation/reconciliation.controller.js';
import { ReconciliationService } from './reconciliation/reconciliation.service.js';
import { ErpModule } from './erp/erp.module.js';
import { AttendanceDevBootstrap } from './sync/dev-bootstrap.service.js';
import { ErpSyncService } from './sync/erp-sync.service.js';

// Owner: E07. Already registered in src/app.module.ts: do not edit app.module.ts.
// Add this module's controllers, providers (services) and exports here.
// Reference shape: src/health/ (docs/architecture.md §3).
@Module({
  imports: [IdentityModule, ErpModule],
  controllers: [AttendanceController, LeaveController, ReconciliationController],
  providers: [AttendanceService, LeaveService, ReconciliationService, ErpSyncService, AttendanceDevBootstrap],
  exports: [],
})
export class AttendanceModule {}
