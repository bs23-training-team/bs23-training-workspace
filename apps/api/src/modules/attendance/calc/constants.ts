/**
 * Weekend days as JavaScript day numbers: Sunday 0, Saturday 6. The only place that defines them.
 * The weekend is Saturday and Sunday for the whole project (company rule). The web uses the same days:
 * `isWeekend` in apps/web/src/lib/utils.ts. Change both together if the rule ever changes.
 * Golden cases and tests follow this constant.
 */
export const WEEKEND_DAYS: readonly number[] = [0, 6];

/** Bangladesh has no daylight saving: Asia/Dhaka is always UTC+6. */
export const DHAKA_OFFSET_HOURS = 6;
