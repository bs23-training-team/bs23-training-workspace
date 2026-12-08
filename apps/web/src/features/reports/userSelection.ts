import type { UserListItem } from './types';

/** Where the "Select Trainee / User" list currently stands. */
export type UsersStatus = 'loading' | 'ready' | 'error';

/**
 * Which user the PM report should show once the list has loaded.
 * Keeps the previous selection when it is still in the list, otherwise the first user,
 * and '' when there is nobody to select (the report must not be requested then).
 */
export function pickSelectedUser(users: readonly UserListItem[], previous: string): string {
  if (users.length === 0) return '';
  return users.some((u) => u.userId === previous) ? previous : users[0]!.userId;
}

export type PmReportScreen = 'loading' | 'empty' | 'error' | 'report';

/** What the PM report page shows: the report only when a user is selected. */
export function pmReportScreen(status: UsersStatus, users: readonly UserListItem[]): PmReportScreen {
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'error';
  return users.length === 0 ? 'empty' : 'report';
}

/** A report request (fetch, save, publish, PDF, email) needs a selected user. */
export function canRequestReport(userId: string): boolean {
  return userId.trim().length > 0;
}
