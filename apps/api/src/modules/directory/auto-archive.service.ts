import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export const AUTO_ARCHIVE_INTERVAL_MS = 60 * 60 * 1000; // once an hour

/**
 * Moves every active user whose departure date has come to the Archive (`archivedAt`).
 *  - A user with no departure date (a reactivated user) is never archived by this job.
 *  - Nothing is deleted: the user, the memberships and the feedback stay as history.
 *  - Safe to run any number of times, also from several API copies at once: it only touches
 *    users that are not archived yet.
 * It runs when the API starts and then every hour. No extra package is needed.
 */
@Injectable()
export class AutoArchiveService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AutoArchiveService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    void this.runSafely();
    this.timer = setInterval(() => void this.runSafely(), AUTO_ARCHIVE_INTERVAL_MS);
    this.timer.unref(); // never keep the process alive just for this timer
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Returns how many users were archived. */
  async archiveExpiredUsers(now: Date = new Date()): Promise<number> {
    const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
    const result = await this.prisma.user.updateMany({
      where: { archivedAt: null, departureDate: { not: null, lte: today } },
      data: { archivedAt: now },
    });
    return result.count;
  }

  private async runSafely(): Promise<void> {
    try {
      const count = await this.archiveExpiredUsers();
      if (count > 0) this.logger.log(`Auto-archived ${count} user(s) whose departure date has come.`);
    } catch (error) {
      // Log only the message: never the connection details a database error may carry.
      this.logger.error(`Auto-archive failed: ${error instanceof Error ? error.name : 'unknown error'}`);
    }
  }
}
