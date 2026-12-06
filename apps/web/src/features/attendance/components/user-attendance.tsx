"use client";

import { Card, ErrorState, Loading } from "@/components/ui/ui";
import { addDays, todayISO } from "@/lib/utils";
import { getMeetingRecords } from "../api";
import { useLoad } from "../hooks";
import { ErpAttendance } from "./erp-attendance-table";
import { MeetingRecordsTable } from "./meeting-records-table";

/**
 * The Attendance part of one user's profile, for a PM: the office (ERP) attendance of that user by month, and the user's DS meeting
 * and DS file notes of the last 30 days. Both come from the attendance API (`traineeId` = the User ID); the API decides which
 * users the PM may read and what each day is, this only shows the answer.
 */
export function UserAttendance({ userId }: { userId: string }) {
  const to = todayISO();
  const from = addDays(to, -30);
  const meetings = useLoad(`${userId}|${from}|${to}`, () => getMeetingRecords({ traineeId: userId, from, to }));

  return (
    <div className="space-y-6">
      <Card title="Office attendance">
        <ErpAttendance key={userId} traineeId={userId} />
      </Card>
      <Card title="DS meeting and DS file notes — last 30 days">
        {meetings.loading && <Loading label="Loading DS notes…" />}
        {meetings.error && <ErrorState message={meetings.error} onRetry={meetings.reload} />}
        {meetings.data && <MeetingRecordsTable rows={meetings.data.items} />}
      </Card>
    </div>
  );
}
