import { GrowthError } from './errors.js';

/** The most rows one page may hold (a group is small, so this is a cap rather than a real limit). */
export const MAX_PAGE = 100;

/** The rows one page of a growth-core list holds when the caller sends no limit (FR-GRW-53). */
export const DEFAULT_PAGE = 20;

/** The size of one page: the caller's limit, or the default, and never more than MAX_PAGE. */
export const pageSize = (limit?: number): number => Math.min(limit ?? DEFAULT_PAGE, MAX_PAGE);

/** The `limit` of a query string: a whole number of 1 or more. undefined when it was not sent. */
export function parseLimit(limit: string | undefined): number | undefined {
  if (limit === undefined) {
    return undefined;
  }
  if (!/^[1-9]\d*$/.test(limit)) {
    throw new GrowthError('VALIDATION', 'The limit is not valid');
  }
  return Number(limit);
}

/** A cursor is the position of the next row. Anything else is refused. */
export function parseCursor(cursor: string | null | undefined): number {
  if (cursor === null || cursor === undefined) {
    return 0;
  }
  if (!/^\d+$/.test(cursor)) {
    throw new GrowthError('VALIDATION', 'The cursor is not valid');
  }
  return Number(cursor);
}

/** Position-based paging over rows already in memory. */
export function paginate<T>(rows: T[], cursor: string | null, limit = MAX_PAGE): { rows: T[]; nextCursor: string | null } {
  const start = parseCursor(cursor);
  const size = Math.min(limit, MAX_PAGE);
  return {
    rows: rows.slice(start, start + size),
    nextCursor: start + size < rows.length ? String(start + size) : null,
  };
}
