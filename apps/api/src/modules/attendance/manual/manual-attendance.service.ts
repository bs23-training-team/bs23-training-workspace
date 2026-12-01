import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { ManualAttendanceResult } from '@bs23/contracts';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { isValidYmd, todayDhaka } from '../calc/dhaka-date.js';
import type { AttendanceActor } from '../dto/erp-attendance.dto.js';
import { bodyObject, ymdToDate } from '../request-actor.js';

/** Office start, 09:00. Same value the web mock used to work out lateness. */
const OFFICE_START_MINUTES = 9 * 60;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type { ManualAttendanceResult };

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const timeToDate = (hhmm: string): Date => new Date(`1970-01-01T${hhmm}:00.000Z`);

@Injectable()
export class ManualAttendanceService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * POST /attendance/manual. A PM writes one attendance row for a trainee they manage, marked PM_ENTERED.
   * The ERP sync never changes such a row. A date that already has a row is refused (use a reconciliation).
   */
  async create(actor: AttendanceActor, body: unknown, now: Date = new Date()): Promise<ManualAttendanceResult> {
    if (actor.role !== 'PM') throw new ForbiddenException('Only a PM can enter attendance.');
    const b = bodyObject(body);
    const traineeUserId = typeof b['traineeUserId'] === 'string' ? b['traineeUserId'].trim() : '';
    const date = typeof b['date'] === 'string' ? b['date'] : '';
    const entry = typeof b['entry'] === 'string' ? b['entry'] : '';
    const exit = typeof b['exit'] === 'string' && b['exit'] !== '' ? b['exit'] : null;

    if (!traineeUserId || !isValidYmd(date) || !HHMM.test(entry)) {
      throw new BadRequestException('traineeUserId, date (YYYY-MM-DD) and entry (HH:MM) are required.');
    }
    if (exit !== null && !HHMM.test(exit)) throw new BadRequestException('exit must be HH:MM.');
    if (exit !== null && minutes(exit) <= minutes(entry)) throw new BadRequestException('Exit must be after entry.');
    if (date > todayDhaka(now)) throw new BadRequestException('The date cannot be in the future.');

    const { workspaceId } = actor;
    const user = await this.prisma.user.findFirst({
      where: { userId: traineeUserId, workspaceId, pmId: actor.sub },
      select: { userId: true },
    });
    if (!user) throw new ForbiddenException('You do not have access to this trainee.');

    const day = ymdToDate(date);
    const existing = await this.prisma.attendance.findFirst({ where: { userId: traineeUserId, date: day }, select: { id: true } });
    if (existing) throw new ConflictException('A record already exists for this date. Use a reconciliation request instead.');

    const lateMinutes = Math.max(0, minutes(entry) - OFFICE_START_MINUTES);
    const hours = exit === null ? null : Math.round(((minutes(exit) - minutes(entry)) / 60) * 10) / 10;
    const row = await this.prisma.attendance.create({
      data: {
        workspaceId,
        userId: traineeUserId,
        date: day,
        entryTime: timeToDate(entry),
        exitTime: exit === null ? null : timeToDate(exit),
        hours,
        lateMinutes,
        source: 'PM_ENTERED',
        enteredById: actor.sub,
      },
      select: { id: true },
    });
    return { id: row.id, traineeUserId, date, entry, exit, hours, lateMinutes, source: 'PM_ENTERED' };
  }
}
