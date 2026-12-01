import type { ConfigService } from '@nestjs/config';
import { WEEKEND_DAYS } from '../calc/constants.js';
import { addDays, dayOfWeek, firstDayOfPreviousMonth, todayDhaka } from '../calc/dhaka-date.js';
import type { ErpAttendanceRecord, ErpClient, ErpHoliday, ErpMode } from './erp.client.js';

type DummyMode = 'normal' | 'fail' | 'empty' | 'slow';

/** Employee DUMMY-900 has records but no IdentityMapping: the sync must skip it. */
const EMPLOYEES = ['DUMMY-001', 'DUMMY-002', 'DUMMY-003', 'DUMMY-004', 'DUMMY-900'];

// Share of working days by pattern (the rest are on time).
const NO_RECORD_SHARE = 0.1;
const LATE_SHARE = 0.15;
const LATE_AFTER_MINUTES = 9 * 60 + 30; // 09:30

/** Deterministic number in [0, 1) from a text. No unseeded random numbers anywhere. */
function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const between = (seed: string, minMinutes: number, maxMinutes: number): number =>
  minMinutes + Math.floor(unit(seed) * (maxMinutes - minMinutes + 1));

const hhmmss = (minutes: number, seconds: number): string => {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}:${String(seconds).padStart(2, '0')}`;
};

const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * SAMPLE ERP client. Deterministic stand-in until the real API is connected (v2).
 * Never use in production: it refuses to start there.
 */
export class DummyErpClient implements ErpClient {
  readonly mode: ErpMode = 'SAMPLE';
  private readonly dummyMode: DummyMode;

  constructor(
    cfg: ConfigService,
    private readonly now: () => Date = () => new Date(),
  ) {
    const env = cfg.get<string>('NODE_ENV') ?? process.env['NODE_ENV'];
    if (env === 'production') {
      throw new Error('DummyErpClient is blocked in production. Set ERP_PROVIDER=http.');
    }
    const mode = cfg.get<string>('ERP_DUMMY_MODE', 'normal');
    this.dummyMode = (['normal', 'fail', 'empty', 'slow'] as const).includes(mode as DummyMode)
      ? (mode as DummyMode)
      : 'normal';
  }

  async fetchAttendance(range: { from: string; to: string }): Promise<ErpAttendanceRecord[]> {
    const early = await this.gate();
    if (early) return [];
    const { from, to } = this.clip(range);
    return EMPLOYEES.flatMap((id) => this.recordsFor(id)).filter((r) => r.date >= from && r.date <= to);
  }

  async fetchHolidays(range: { from: string; to: string }): Promise<ErpHoliday[]> {
    const early = await this.gate();
    if (early) return [];
    const { from, to } = this.clip(range);
    return this.holidays().filter((h) => h.date >= from && h.date <= to);
  }

  /** Applies the dummy mode. Returns true when the answer must be empty. */
  private async gate(): Promise<boolean> {
    if (this.dummyMode === 'fail') throw new Error('Dummy ERP is in fail mode (ERP_DUMMY_MODE=fail).');
    if (this.dummyMode === 'slow') await new Promise((resolve) => setTimeout(resolve, 2000));
    return this.dummyMode === 'empty';
  }

  /** Window: first day of the previous month up to yesterday (Dhaka). No future dates. */
  private window(): { from: string; to: string } {
    const today = todayDhaka(this.now());
    return { from: firstDayOfPreviousMonth(today), to: addDays(today, -1) };
  }

  private clip(range: { from: string; to: string }): { from: string; to: string } {
    const w = this.window();
    return { from: range.from > w.from ? range.from : w.from, to: range.to < w.to ? range.to : w.to };
  }

  /** Two sample holidays in the previous month: the first weekday on or after the 10th and the 20th. */
  private holidays(): ErpHoliday[] {
    const start = this.window().from; // first day of previous month
    const weekdayOnOrAfter = (day: number): string => {
      let d = addDays(start, day - 1);
      while (WEEKEND_DAYS.includes(dayOfWeek(d))) d = addDays(d, 1);
      return d;
    };
    return [
      { date: weekdayOnOrAfter(10), name: 'Sample holiday: Founders Day' },
      { date: weekdayOnOrAfter(20), name: 'Sample holiday: Community Day' },
    ];
  }

  private recordsFor(employeeId: string): ErpAttendanceRecord[] {
    const { from, to } = this.window();
    const holidays = new Set(this.holidays().map((h) => h.date));
    const k = Number(employeeId.slice(-3)) % 97;

    const working: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!WEEKEND_DAYS.includes(dayOfWeek(d)) && !holidays.has(d)) working.push(d);
    }

    // Fixed special days (different per employee): 2 missing exits, 1 or 2 office trips per month.
    const special = new Map<string, 'EXIT' | 'TRIP'>();
    const place = (index: number, kind: 'EXIT' | 'TRIP'): void => {
      for (let i = 0; i < working.length; i++) {
        const day = working[(index + i) % working.length]!;
        if (!special.has(day)) {
          special.set(day, kind);
          return;
        }
      }
    };
    place(working.length - 2 - (k % 5), 'EXIT');
    place(working.length - 8 - (k % 5), 'EXIT');
    const months = new Map<string, string[]>();
    for (const d of working) {
      const key = d.slice(0, 7);
      months.set(key, [...(months.get(key) ?? []), d]);
    }
    for (const days of months.values()) {
      if (days.length === 0) continue;
      const first = days[(k * 3 + 2) % days.length]!;
      if (!special.has(first)) special.set(first, 'TRIP');
      if (k % 2 === 0) {
        const second = days[(k * 3 + 9) % days.length]!;
        if (!special.has(second)) special.set(second, 'TRIP');
      }
    }

    const records: ErpAttendanceRecord[] = [];
    for (const date of working) {
      const seed = `${employeeId}|${date}`;
      const kind = special.get(date);
      if (kind === 'TRIP') {
        records.push({ employeeId, date, entryTime: null, exitTime: null, hours: null, isOfficeTrip: true, lateMinutes: 0 });
        continue;
      }
      const r = unit(`${seed}|pattern`);
      if (kind !== 'EXIT' && r < NO_RECORD_SHARE) continue; // no record: becomes Absent in the API
      const late = kind !== 'EXIT' && r < NO_RECORD_SHARE + LATE_SHARE;
      const entry = late ? between(`${seed}|in`, 9 * 60 + 35, 10 * 60 + 15) : between(`${seed}|in`, 8 * 60 + 55, 9 * 60 + 5);
      const entryTime = hhmmss(entry, between(`${seed}|is`, 0, 59));
      const lateMinutes = Math.max(0, entry - LATE_AFTER_MINUTES);
      if (kind === 'EXIT') {
        records.push({ employeeId, date, entryTime, exitTime: null, hours: null, isOfficeTrip: false, lateMinutes });
        continue;
      }
      const exit = between(`${seed}|out`, 17 * 60 + 55, 18 * 60 + 10);
      const exitTime = hhmmss(exit, between(`${seed}|os`, 0, 59));
      const hours = Math.round(((minutesOf(exitTime) - minutesOf(entryTime)) / 60) * 10) / 10;
      records.push({ employeeId, date, entryTime, exitTime, hours, isOfficeTrip: false, lateMinutes });
    }
    return records;
  }
}
