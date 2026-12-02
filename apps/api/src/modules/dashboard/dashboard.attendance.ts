import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
// The one day-status calculation of the project. AttendanceModule exports no service, so the pure
// function is imported directly: counting days a second way here is not allowed.
import { computeDayStatuses, type DayResult } from '../attendance/calc/day-status.js';

const ymd = (d: Date): string => d.toISOString().slice(0, 10);
const ymdToDate = (s: string): Date => new Date(`${s}T00:00:00Z`);
const hhmmss = (d: Date | null): string | null => (d ? d.toISOString().slice(11, 19) : null);

export interface AttendanceSubject {
  userId: string;
  attendanceMode: 'PHYSICAL' | 'ONLINE';
  onboardDate: Date;
  departureDate: Date | null;
}

/** Day statuses of several users for one date range, read in one batch. Reads only. */
@Injectable()
export class DashboardAttendanceReader {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async days(
    workspaceId: string,
    users: AttendanceSubject[],
    from: string,
    today: string,
  ): Promise<Map<string, DayResult[]>> {
    const userIds = users.map((u) => u.userId);
    const range = { gte: ymdToDate(from), lte: ymdToDate(today) };
    const [rows, holidays, leave, mappings, lastSucceeded] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { workspaceId, userId: { in: userIds }, date: range },
        select: {
          userId: true,
          date: true,
          entryTime: true,
          exitTime: true,
          hours: true,
          lateMinutes: true,
          isOfficeTrip: true,
          source: true,
        },
      }),
      this.prisma.publicHoliday.findMany({ where: { workspaceId, date: range }, select: { date: true, name: true } }),
      this.prisma.leaveRequest.findMany({
        where: {
          workspaceId,
          userId: { in: userIds },
          status: 'APPROVED',
          startDate: { lte: range.lte },
          endDate: { gte: range.gte },
        },
        select: { userId: true, startDate: true, endDate: true, status: true },
      }),
      this.prisma.identityMapping.findMany({
        where: { workspaceId, userId: { in: userIds }, kind: 'ERP' },
        select: { userId: true },
      }),
      this.prisma.syncRun.findFirst({
        where: { workspaceId, integrationKey: 'ERP', status: 'SUCCEEDED' },
        orderBy: { finishedAt: 'desc' },
        select: { finishedAt: true },
      }),
    ]);

    const mapped = new Set(mappings.map((m) => m.userId));
    const holidayDays = holidays.map((h) => ({ date: ymd(h.date), name: h.name }));

    return new Map(
      users.map((user) => {
        const { days } = computeDayStatuses({
          from,
          to: today,
          today,
          user: {
            onboardDate: ymd(user.onboardDate),
            departureDate: user.departureDate ? ymd(user.departureDate) : null,
            attendanceMode: user.attendanceMode,
          },
          hasErpMapping: mapped.has(user.userId),
          lastSuccessfulSyncAt: lastSucceeded?.finishedAt ?? null,
          attendance: rows
            .filter((r) => r.userId === user.userId)
            .map((r) => ({
              date: ymd(r.date),
              source: r.source,
              isOfficeTrip: r.isOfficeTrip,
              entryTime: hhmmss(r.entryTime),
              exitTime: hhmmss(r.exitTime),
              hours: r.hours === null ? null : Number(r.hours),
              lateMinutes: r.lateMinutes,
            })),
          holidays: holidayDays,
          leaveRequests: leave
            .filter((l) => l.userId === user.userId)
            .map((l) => ({ startDate: ymd(l.startDate), endDate: ymd(l.endDate), status: l.status })),
        });
        return [user.userId, days];
      }),
    );
  }
}
