import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { ERP_CLIENT, type ErpAttendanceRecord, type ErpClient } from '../erp/erp.client.js';

export interface SyncRunInput {
  workspaceId: string;
  from: string; // 'YYYY-MM-DD'
  to: string;
}

export interface SyncRunResult {
  runId: string;
  status: 'SUCCEEDED' | 'FAILED';
  recordsSynced: number;
  skippedUnmapped: number; // records of employees with no ERP IdentityMapping
  skippedManual: number; // records skipped because a PM_ENTERED row exists
  error?: string;
}

const ymdToDate = (ymd: string): Date => new Date(`${ymd}T00:00:00Z`);
// @db.Time(0) columns hold the Dhaka clock time. Prisma reads and writes the time of day in UTC fields.
const timeToDate = (hhmmss: string | null): Date | null =>
  hhmmss ? new Date(`1970-01-01T${hhmmss}Z`) : null;

/**
 * The only writer of ERP attendance rows (guide rule 7). Never creates an Absent row,
 * never touches a PM_ENTERED row, never writes 0 for unknown exit time or hours.
 */
@Injectable()
export class ErpSyncService {
  private readonly logger = new Logger(ErpSyncService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ERP_CLIENT) private readonly client: ErpClient,
  ) {}

  async run(input: SyncRunInput): Promise<SyncRunResult> {
    const { workspaceId, from, to } = input;

    const running = await this.prisma.syncRun.findFirst({
      where: { workspaceId, integrationKey: 'ERP', status: 'RUNNING' },
      select: { id: true },
    });
    if (running) throw new ConflictException('An ERP sync is already running.');

    const run = await this.prisma.syncRun.create({
      data: { workspaceId, integrationKey: 'ERP', status: 'RUNNING' },
      select: { id: true },
    });

    try {
      const [records, holidays] = await Promise.all([
        this.client.fetchAttendance({ from, to }),
        this.client.fetchHolidays({ from, to }),
      ]);
      const counts = await this.store(workspaceId, records, holidays);
      await this.prisma.syncRun.update({
        where: { id: run.id },
        data: { status: 'SUCCEEDED', finishedAt: new Date(), recordsSynced: counts.recordsSynced },
      });
      this.logger.log(
        `ERP sync ${run.id} SUCCEEDED: ${counts.recordsSynced} stored, ${counts.skippedUnmapped} unmapped, ${counts.skippedManual} manual kept.`,
      );
      return { runId: run.id, status: 'SUCCEEDED', ...counts };
    } catch (err) {
      // Old rows stay as they are: nothing is deleted or reverted here.
      const error = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      await this.prisma.syncRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', finishedAt: new Date(), error },
      });
      this.logger.warn(`ERP sync ${run.id} FAILED: ${error}`);
      return { runId: run.id, status: 'FAILED', recordsSynced: 0, skippedUnmapped: 0, skippedManual: 0, error };
    }
  }

  private async store(
    workspaceId: string,
    records: ErpAttendanceRecord[],
    holidays: { date: string; name: string }[],
  ): Promise<Pick<SyncRunResult, 'recordsSynced' | 'skippedUnmapped' | 'skippedManual'>> {
    const mappings = await this.prisma.identityMapping.findMany({
      where: { workspaceId, kind: 'ERP' },
      select: { externalId: true, userId: true },
    });
    const userByEmployee = new Map(mappings.map((m) => [m.externalId, m.userId]));

    const mapped: { userId: string; record: ErpAttendanceRecord }[] = [];
    let skippedUnmapped = 0;
    for (const record of records) {
      const userId = userByEmployee.get(record.employeeId);
      if (userId) mapped.push({ userId, record });
      else skippedUnmapped++;
    }

    const manualRows = mapped.length
      ? await this.prisma.attendance.findMany({
          where: {
            workspaceId,
            source: 'PM_ENTERED',
            userId: { in: [...new Set(mapped.map((m) => m.userId))] },
            date: { in: [...new Set(mapped.map((m) => ymdToDate(m.record.date)))] },
          },
          select: { userId: true, date: true },
        })
      : [];
    const manual = new Set(manualRows.map((r) => `${r.userId}|${r.date.toISOString().slice(0, 10)}`));

    const syncedAt = new Date();
    let recordsSynced = 0;
    let skippedManual = 0;
    for (const { userId, record } of mapped) {
      if (manual.has(`${userId}|${record.date}`)) {
        skippedManual++;
        continue;
      }
      const data = {
        entryTime: timeToDate(record.entryTime),
        exitTime: timeToDate(record.exitTime),
        hours: record.hours, // null stays null: never 0
        // 0 is only the column default (the column is not nullable) and does not mean "on time".
        lateMinutes: record.lateMinutes ?? 0,
        isOfficeTrip: record.isOfficeTrip,
        source: 'ERP' as const,
        syncedAt,
      };
      await this.prisma.attendance.upsert({
        where: { userId_date: { userId, date: ymdToDate(record.date) } },
        update: data,
        create: { workspaceId, userId, date: ymdToDate(record.date), ...data },
      });
      recordsSynced++;
    }

    for (const holiday of holidays) {
      await this.prisma.publicHoliday.upsert({
        where: { workspaceId_date: { workspaceId, date: ymdToDate(holiday.date) } },
        update: { name: holiday.name, syncedAt },
        create: { workspaceId, date: ymdToDate(holiday.date), name: holiday.name, syncedAt },
      });
    }

    return { recordsSynced, skippedUnmapped, skippedManual };
  }
}
