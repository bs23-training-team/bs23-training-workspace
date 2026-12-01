// Types local to the attendance module. No emails or other personal fields beyond the name.
import type { AttendanceMeetingRecord, AttendanceMeetingsResponse, AttendanceMeetingStatus } from '@bs23/contracts';

export type MeetingStatus = AttendanceMeetingStatus; // same values as BlockerKind
export type MeetingRecord = AttendanceMeetingRecord;
export type MeetingsResponse = AttendanceMeetingsResponse;

export interface MeetingsQuery {
  traineeId?: string;
  from?: string;
  to?: string;
}

export const MEETINGS_NOTE = 'Derived from the Blockers column of the DS sheet. There is no Teams API.';
