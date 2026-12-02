// Pure dashboard rules: no database, no clock. Moved from the web's demo calculations.
import type { DashboardAttendanceTally, DashboardSector, DashboardSectorGrowthRow } from '@bs23/contracts';
import type { DayResult } from '../attendance/calc/day-status.js';

export const SECTORS: readonly DashboardSector[] = ['frontend', 'backend', 'fullstack', 'sqa', 'other'];

const SECTOR_OF: Record<string, DashboardSector> = {
  FRONTEND: 'frontend',
  BACKEND: 'backend',
  FULLSTACK: 'fullstack',
  QA: 'sqa',
  SQA: 'sqa',
  OTHER: 'other',
};

/** The sector of a user's position, or of a stored sector snapshot. */
export const sectorOf = (value: string): DashboardSector => SECTOR_OF[value] ?? 'other';

type DayKind = 'present' | 'late' | 'wfh' | 'absent' | 'leave' | 'notSynced';

/** What one day counts as. null: weekend, holiday or outside the training period. */
export function dayKind(day: DayResult): DayKind | null {
  switch (day.status) {
    case 'PRESENT':
    case 'MANUAL':
    case 'OFFICE_TRIP':
    case 'ENTRY_UNKNOWN':
      return (day.lateMinutes ?? 0) > 0 ? 'late' : 'present';
    case 'WFH':
      return 'wfh';
    case 'LEAVE':
      return 'leave';
    case 'ABSENT':
      return 'absent';
    case 'NOT_SYNCED':
    case 'IN_PROGRESS':
      return 'notSynced';
    default:
      return null;
  }
}

export function tallyDays(days: DayResult[]): DashboardAttendanceTally {
  const kinds = days.map(dayKind);
  const count = (kind: DayKind): number => kinds.filter((k) => k === kind).length;
  const present = count('present');
  const late = count('late');
  const wfh = count('wfh');
  const absent = count('absent');
  const leave = count('leave');
  const notSynced = count('notSynced');
  const attended = present + late + wfh;
  const counted = attended + absent;
  return {
    present,
    late,
    wfh,
    absent,
    leave,
    notSynced,
    workdays: counted + leave + notSynced,
    rate: counted ? Math.round((attended / counted) * 100) : null,
  };
}

export const growthPct = (current: number, base: number): number => (base > 0 ? ((current - base) / base) * 100 : 0);

/** Monthly sector snapshots → one row per sector. A missing month repeats the value before it. */
export function sectorGrowth(
  snapshots: { month: string; sector: string; avgScore: number }[],
  users: Record<DashboardSector, number>,
): { months: string[]; rows: DashboardSectorGrowthRow[] } {
  const months = [...new Set(snapshots.map((s) => s.month))].sort();
  const rows = SECTORS.filter((sector) => sector !== 'other' || users.other > 0).map((sector) => {
    const own = snapshots
      .filter((s) => sectorOf(s.sector) === sector)
      .sort((a, b) => a.month.localeCompare(b.month));
    let last = own[0]?.avgScore ?? 0;
    const values = months.map((month) => {
      last = own.find((s) => s.month === month)?.avgScore ?? last;
      return last;
    });
    const base = values[0] ?? 0;
    const current = values[values.length - 1] ?? 0;
    return {
      sector,
      trainees: users[sector],
      values,
      base,
      current,
      growth: growthPct(current, base),
      growthSeries: values.map((v) => growthPct(v, base)),
    };
  });
  return { months, rows };
}
