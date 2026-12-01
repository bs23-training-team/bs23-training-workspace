import type { CalendarSourcePort } from '../ports/calendar-source.port.js';
import type { DayString } from '../time/org-time.js';

/**
 * Stand-in until leave and holidays are read from the attendance module (E07). It reports
 * nothing, so only weekends and PM freezes keep a streak until then. Swap the provider in
 * growth-core.module.ts; no other code changes.
 */
export class EmptyCalendarSource implements CalendarSourcePort {
  async frozenDays(): Promise<Set<DayString>> {
    return new Set();
  }
}
