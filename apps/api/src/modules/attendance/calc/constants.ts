/**
 * Weekend days as JavaScript day numbers: Friday 5, Saturday 6. The only place in this module that defines them.
 * The weekend is Friday and Saturday (PRD FR-ATT-08); Sunday is a working day. The web `isWeekend`
 * (apps/web/src/lib/utils.ts), the sprint and growth-core `org-time.ts` use the same days.
 * Change them together if the rule ever changes. Golden cases and tests follow this constant.
 */
export const WEEKEND_DAYS: readonly number[] = [5, 6];

/** Bangladesh has no daylight saving: Asia/Dhaka is always UTC+6. */
export const DHAKA_OFFSET_HOURS = 6;
