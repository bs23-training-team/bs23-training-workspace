import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { todayDhaka } from '../attendance/calc/dhaka-date.js';
import { sectorAverages } from './dashboard.rules.js';

const REFRESH_MS = 6 * 60 * 60 * 1000;

/**
 * Writes this month's SectorSnapshot rows, the data of the sector growth chart. The current month
 * is refreshed while the API runs; a past month is never touched again, so it keeps the last value
 * it had. Running it at the start and every few hours (not at one moment of the month) also works
 * on a host that puts the server to sleep.
 */
@Injectable()
export class SectorSnapshotService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SectorSnapshotService.name);
  private timer: ReturnType<typeof setInterval> | undefined;

  /** Replaceable clock (tests). */
  now: () => Date = () => new Date();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    // Tests boot the whole application: they must not write rows behind their back.
    if (process.env.NODE_ENV === 'test') return;
    void this.refreshSafely();
    this.timer = setInterval(() => void this.refreshSafely(), REFRESH_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** One row per workspace and sector that has at least one scored user. Returns the rows written. */
  async refresh(): Promise<number> {
    const month = todayDhaka(this.now()).slice(0, 7);
    let written = 0;
    for (const { id: workspaceId } of await this.prisma.workspace.findMany({ select: { id: true } })) {
      const users = await this.prisma.user.findMany({
        where: { workspaceId, archivedAt: null },
        select: { userId: true, position: true },
      });
      const evaluations = await this.prisma.expertiseVersion.findMany({
        where: { workspaceId, status: 'SUBMITTED', userId: { in: users.map((u) => u.userId) } },
        orderBy: { version: 'desc' },
        select: { userId: true, score: true, total: true, marksObtained: true, totalMarks: true },
      });
      for (const { sector, avgScore } of sectorAverages(users, evaluations)) {
        await this.prisma.sectorSnapshot.upsert({
          where: { workspaceId_month_sector: { workspaceId, month, sector } },
          create: { workspaceId, month, sector, avgScore },
          update: { avgScore },
        });
        written++;
      }
    }
    return written;
  }

  private async refreshSafely(): Promise<void> {
    try {
      await this.refresh();
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`Sector snapshot refresh failed (${reason}). A later run will retry it.`);
    }
  }
}
