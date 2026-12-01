"use client";

import { Badge, Table, Td } from "@/components/ui/ui";
import { formatDay } from "@/lib/utils";
import type { MeetingRecord, MeetingStatus } from "../types";

const LABEL: Record<MeetingStatus, string> = {
  NOT_ATTENDED: "Did not attend",
  NOT_ON_TIME: "Did not join on time",
  FILE_NOT_UPDATED_ON_TIME: "File not updated on time",
};
const TONE: Record<MeetingStatus, "red" | "amber"> = {
  NOT_ATTENDED: "red",
  NOT_ON_TIME: "amber",
  FILE_NOT_UPDATED_ON_TIME: "amber",
};

const DASH = <span className="text-muted">—</span>;

/**
 * DS meeting and DS file records, as GET /attendance/meetings returns them. There is no Teams API yet: the records
 * are read from the PM's Blockers notes, so the Teams columns (scheduled start, first join, intervals, duration,
 * late minutes) are empty and show a dash. When the real Teams data arrives the API fills them and this table needs no change.
 */
export function MeetingRecordsTable({ rows, showName }: { rows: MeetingRecord[]; showName?: boolean }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">No DS meeting or DS file notes in this range.</p>;
  return (
    <Table head={[...(showName ? ["User", "User ID"] : []), "Date", "Meeting", "Scheduled start", "First join", "Intervals (merged)", "Duration", "Late", "Status", "PM note"]}>
      {rows.map((m) => (
        <tr key={m.id}>
          {showName && <Td className="font-medium">{m.traineeName}</Td>}
          {showName && <Td>{m.traineeUserId}</Td>}
          <Td>{formatDay(m.date)}</Td>
          <Td>{m.meeting}</Td>
          <Td>{m.scheduledStart ?? DASH}</Td>
          <Td>{m.firstJoin ?? DASH}</Td>
          <Td>{m.intervals.length ? "" : DASH}</Td>
          <Td>{m.durationMinutes ?? DASH}</Td>
          <Td>{m.lateMinutes ?? DASH}</Td>
          <Td>
            <Badge tone={TONE[m.status]}>{LABEL[m.status]}</Badge>
          </Td>
          <Td className="max-w-sm whitespace-normal text-xs text-muted">{m.text}</Td>
        </tr>
      ))}
    </Table>
  );
}
