// Our own internal contract for ERP data. The real ERP payload is mapped to it in v2.
// Do not add real ERP field names here.

export type ErpMode = 'SAMPLE' | 'LIVE';

export interface ErpAttendanceRecord {
  employeeId: string; // ERP employee ID. Mapped to a user with IdentityMapping (kind ERP)
  date: string; // 'YYYY-MM-DD', Dhaka day
  entryTime: string | null; // 'HH:mm:ss' Dhaka clock time. null means unknown
  exitTime: string | null; // null means unknown, never zero hours
  hours: number | null; // only if the source gives it
  isOfficeTrip: boolean;
  lateMinutes?: number | null; // only if the source gives it. The API returns the stored value (0 when the source gave none)
}

export interface ErpHoliday {
  date: string;
  name: string;
}

export interface ErpClient {
  readonly mode: ErpMode;
  fetchAttendance(range: { from: string; to: string }): Promise<ErpAttendanceRecord[]>;
  fetchHolidays(range: { from: string; to: string }): Promise<ErpHoliday[]>;
}

export const ERP_CLIENT = Symbol('ERP_CLIENT');
