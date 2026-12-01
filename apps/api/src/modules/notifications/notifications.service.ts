import { Injectable } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class NotificationsService {
  async notifyPm(
    tx: Pick<PrismaService, 'notification'>,
    notice: {
      workspaceId: string;
      pmId: string;
      category: string;
      title: string;
      message: string;
      link: string;
    },
  ): Promise<void> {
    await tx.notification.create({ data: notice });
  }
}
