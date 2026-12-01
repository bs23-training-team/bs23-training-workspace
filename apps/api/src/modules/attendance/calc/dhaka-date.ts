import { DHAKA_OFFSET_HOURS } from './constants.js';

/** Dates are 'YYYY-MM-DD' strings meaning a Dhaka calendar day. */

/** Today's Dhaka date for an instant. */
export function todayDhaka(now: Date): string {
  return new Date(now.getTime() + DHAKA_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

function toUtc(ymd: string): Date {
  return new Date(`${ymd}T00:00:00Z`);
}

export function addDays(ymd: string, days: number): string {
  const d = toUtc(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** JavaScript day number of a calendar date: Sunday 0 ... Saturday 6. */
export function dayOfWeek(ymd: string): number {
  return toUtc(ymd).getUTCDay();
}

/** First day of the month before the month of `ymd`. */
export function firstDayOfPreviousMonth(ymd: string): string {
  const d = toUtc(ymd);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
}

export function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Days between two dates, inclusive of both ends. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000) + 1;
}
