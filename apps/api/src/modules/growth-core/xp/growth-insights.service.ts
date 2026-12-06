import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { XpSource } from '../../../generated/prisma/enums.js';
import { StreakService, type StreakWeekDay } from '../streak/streak.service.js';
import { CLOCK, type ClockPort } from '../time/clock.port.js';
import { orgToday } from '../time/org-time.js';

export interface GrowthInsights {
  /** The current Sunday-to-Saturday week in org time, for the streak dots. */
  week: StreakWeekDay[];
  /** AWARDED XP per source, largest first. A source with a total of 0 is left out. */
  xpBySource: { source: XpSource; xp: number }[];
  /** The AWARDED XP of each kudos the user RECEIVED. */
  kudosXp: { kudosId: string; xp: number }[];
}

/** What the user's own gamification page shows besides the summary. Read only, the caller's own records only. */
@Injectable()
export class GrowthInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly streaks: StreakService,
    @Inject(CLOCK) private readonly clock: ClockPort,
  ) {}

  async forUser(workspaceId: string, userId: string): Promise<GrowthInsights> {
    const [week, sources, kudos] = await Promise.all([
      this.streaks.weekOf(workspaceId, userId, orgToday(this.clock.now())),
      this.prisma.xpEvent.groupBy({
        by: ['source'],
        where: { workspaceId, userId, status: 'AWARDED' },
        _sum: { amount: true },
      }),
      // The XP event of a kudos belongs to its receiver, so a user sees only what they got.
      this.prisma.xpEvent.findMany({
        where: { workspaceId, userId, source: 'KUDOS', status: 'AWARDED', kudosId: { not: null } },
        select: { kudosId: true, amount: true },
      }),
    ]);
    return {
      week,
      xpBySource: sources
        .map((s) => ({ source: s.source, xp: s._sum.amount ?? 0 }))
        .filter((s) => s.xp !== 0)
        .sort((a, b) => b.xp - a.xp || a.source.localeCompare(b.source)),
      kudosXp: kudos.map((k) => ({ kudosId: k.kudosId as string, xp: k.amount })),
    };
  }
}
