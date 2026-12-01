// Owner: E07. Types shared by apps/api and apps/web for the attendance module.
// Already re-exported from src/index.ts: do not edit that file.
//
// These describe the routes built in apps/api/src/modules/attendance. Days are "YYYY-MM-DD" (Dhaka),
// times "HH:mm:ss" or "HH:mm" (Dhaka clock), instants ISO strings. A route answers an error with an HTTP status
// and a JSON message (401 no token, 403 wrong role or not your user, 409 duplicate or already decided).

// ---------- GET /attendance/erp ----------

export type AttendanceDayKind = 'WORKING' | 'WEEKEND' | 'HOLIDAY' | 'OUT_OF_PERIOD';

export type AttendanceDayStatus =
  | 'WEEKEND'
  | 'HOLIDAY'
  | 'OUT_OF_PERIOD'
  | 'MANUAL'
  | 'OFFICE_TRIP'
  | 'PRESENT'
  | 'ENTRY_UNKNOWN'
  | 'IN_PROGRESS'
  | 'LEAVE'
  | 'WFH'
  | 'NOT_SYNCED'
  | 'ABSENT';

export interface ErpDay {
  date: string;
  kind: AttendanceDayKind;
  status: AttendanceDayStatus;
  /** Stored late minutes. null when there is no record or the value is unknown. */
  lateMinutes: number | null;
  entryTime?: string | null;
  exitTime?: string | null;
  workHours?: number | null;
  workStatus?: 'COMPLETE' | 'CHECKOUT_UNKNOWN' | null;
  isOfficeTrip?: boolean;
  source?: 'ERP' | 'PM_ENTERED';
  holidayName?: string | null;
}

export interface ErpSummary {
  totalDays: number;
  weekendAndHolidayDays: number;
  workingDays: number;
  present: number;
  wfh: number;
  manual: number;
  leave: number;
  absent: number;
  officeTrip: number;
  entryUnknown: number;
  notSynced: number;
  inProgress: number;
}

export type ErpSyncRunStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export interface ErpAttendanceResponse {
  /** SAMPLE while the dummy ERP client is active, LIVE for the real ERP. */
  sourceMode: 'SAMPLE' | 'LIVE';
  trainee: { userId: string; name: string };
  sync: { lastRunStatus: ErpSyncRunStatus | null; lastSucceededAt: string | null };
  days: ErpDay[];
  summary: ErpSummary;
}

// ---------- Leave ----------

export type LeaveTypeLabel = 'Personal' | 'Annual' | 'Other approved';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'DECLINED';

/** POST /leave */
export interface LeaveRequestInput {
  start: string;
  end: string;
  type: LeaveTypeLabel;
  reason: string;
}

export interface LeaveItem {
  id: string;
  traineeUserId: string;
  traineeName: string;
  start: string;
  end: string;
  /** Calendar days, both ends included. */
  days: number;
  type: LeaveTypeLabel;
  reason: string;
  status: LeaveStatus;
  /** The PM's note. null while the request is pending. */
  review: string | null;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

// ---------- Reconciliation ----------

export type ReconciliationStatus = 'OPEN' | 'RESOLVED';

export interface ReconItem {
  id: string;
  traineeUserId: string;
  traineeName: string;
  /** Sorted. */
  dates: string[];
  /** "dates:YYYY-MM-DD,YYYY-MM-DD" (sorted). */
  recordRef: string;
  reason: string;
  status: ReconciliationStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedById: string | null;
  resolvedByName: string | null;
}
