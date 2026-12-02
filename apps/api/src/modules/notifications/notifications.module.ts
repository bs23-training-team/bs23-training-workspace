import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationBellService } from './notification-bell.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

// Owner: E01. Already registered in src/app.module.ts: do not edit app.module.ts.
@Module({
  // IdentityModule exports JwtAuthGuard and RolesGuard, which protect the bell routes.
  imports: [IdentityModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationBellService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
