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

/** A submitted evaluation's marks: the PM's marks when there are some, otherwise the plain score. */
export function evaluationMarks(e: {
  score: number | null;
  total: number | null;
  marksObtained: unknown;
  totalMarks: number | null;
}): { marks: number; total: number } | null {
  // Never one of each.
  const proctored = e.marksObtained !== null && e.totalMarks !== null;
  const marks = proctored ? Number(e.marksObtained) : e.score;
  const total = proctored ? e.totalMarks : e.total;
  return marks === null || !total ? null : { marks, total };
}

/** The sectors a snapshot can store. Position OTHER has none. */
const SNAPSHOT_SECTOR = { FRONTEND: 'FRONTEND', BACKEND: 'BACKEND', FULLSTACK: 'FULLSTACK', QA: 'SQA' } as const;
type SnapshotSector = (typeof SNAPSHOT_SECTOR)[keyof typeof SNAPSHOT_SECTOR];

/**
 * The average score (0-100) of each sector, from each user's newest submitted evaluation
 * (`evaluations` must be ordered newest version first). A user without a score is left out.
 */
export function sectorAverages(
  users: { userId: string; position: string }[],
  evaluations: (Parameters<typeof evaluationMarks>[0] & { userId: string })[],
): { sector: SnapshotSector; avgScore: number }[] {
  const newest = new Map<string, (typeof evaluations)[number]>();
  for (const e of evaluations) if (!newest.has(e.userId)) newest.set(e.userId, e);

  const scores = new Map<SnapshotSector, number[]>();
  for (const user of users) {
    const sector = SNAPSHOT_SECTOR[user.position as keyof typeof SNAPSHOT_SECTOR];
    const evaluation = newest.get(user.userId);
    const result = evaluation && evaluationMarks(evaluation);
    if (!sector || !result) continue;
    scores.set(sector, [...(scores.get(sector) ?? []), (result.marks / result.total) * 100]);
  }
  return Object.values(SNAPSHOT_SECTOR).flatMap((sector) => {
    const own = scores.get(sector);
    if (!own) return [];
    return [{ sector, avgScore: Math.round((own.reduce((a, b) => a + b, 0) / own.length) * 100) / 100 }];
  });
}

export const growthPct = (current: number, base: number): number => (base > 0 ? ((current - base) / base) * 100 : 0);

/** Monthly sector snapshots → one row per sector. A missing month repeats the value before it. */
export function sectorGrowth(
  snapshots: { month: string; sector: string; avgScore: number }[],
  users: Record<DashboardSector, number>,
): { months: string[]; rows: DashboardSectorGrowthRow[] } {
  const months = [...new Set(snapshots.map((s) => s.month))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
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
