"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Alert, Badge, ErrorState, Input, Loading, SourceBadge, Table, Td } from "@/components/ui/ui";
import { cn, todayISO } from "@/lib/utils";
import { getErpAttendance } from "../api";
import { useLoad } from "../hooks";
import type { ErpAttendanceResponse, ErpDay } from "../types";

export const dmy = (iso: string) => iso.split("-").reverse().join("/");

const hhmm = (hours: number) => {
  const m = Math.round(hours * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const clock = (t?: string | null) => (t ? t.slice(0, 5) : "");

const PAGE_SIZE = 30;

const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};

/** How one day of the API answer is shown. Presentation only: the API decided the status. */
function describe(day: ErpDay): { group: "data" | "off" | "other"; status: ReactNode; remarks: string } {
  const late = day.lateMinutes ? `Late ${day.lateMinutes} min` : "";
  const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  switch (day.status) {
    case "WEEKEND":
      return { group: "off", status: "Holiday", remarks: "Weekend" };
    case "HOLIDAY":
      return { group: "off", status: "Holiday", remarks: day.holidayName ?? "Public holiday" };
    case "PRESENT":
      return { group: "data", status: "Working Day", remarks: join(late, day.workStatus === "CHECKOUT_UNKNOWN" ? "Sign-out unknown" : "") };
    case "MANUAL":
      return { group: "data", status: "Working Day", remarks: join("Manual (PM-entered)", late, day.workStatus === "CHECKOUT_UNKNOWN" ? "Sign-out unknown" : "") };
    case "OFFICE_TRIP":
      return { group: "data", status: "Working Day", remarks: "Office trip" };
    case "ENTRY_UNKNOWN":
      return { group: "data", status: "Working Day", remarks: join("Sign-in unknown", day.workStatus === "CHECKOUT_UNKNOWN" ? "Sign-out unknown" : "") };
    case "LEAVE":
      return { group: "other", status: <Badge tone="amber">Leave</Badge>, remarks: "Approved leave" };
    case "WFH":
      return { group: "other", status: "Working Day", remarks: "Work from home (online user)" };
    case "ABSENT":
      return { group: "other", status: "Working Day", remarks: "Absent: no record and no approved leave" };
    case "IN_PROGRESS":
      return { group: "other", status: "Working Day", remarks: "In progress (the day is not over)" };
    case "NOT_SYNCED":
      return { group: "other", status: "Working Day", remarks: "Not synced yet (not counted)" };
    default:
      return { group: "other", status: "Working Day", remarks: "" };
  }
}

function SourceLine({ data }: { data: ErpAttendanceResponse }) {
  const source = data.sourceMode === "SAMPLE" ? "sample" : data.sync.lastRunStatus === "SUCCEEDED" ? "connected" : "unavailable";
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-slate-50 px-3 py-2 text-sm">
      <span className="font-medium">ERP</span>
      <SourceBadge source={source} />
      <span className="text-xs text-muted">
        Last successful sync: {data.sync.lastSucceededAt ? new Date(data.sync.lastSucceededAt).toLocaleString("en-GB") : "never"}
      </span>
    </div>
  );
}

/**
 * "Attendances" screen in the BS ERP / Odoo style for one user: summary tiles, one row per day, month filter and pager.
 * Everything shown comes from GET /attendance/erp: the rows from `days`, the tiles from `summary`. Nothing is
 * calculated here. The PM view passes `traineeId`; the trainee view does not (the API uses the signed-in user).
 */
export function ErpAttendance({ traineeId }: { traineeId?: string }) {
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [page, setPage] = useState(0);

  const from = `${month}-01`;
  const end = monthEnd(month);
  const to = end < today ? end : today; // no future days
  const { data, error, loading, reload } = useLoad(`${traineeId ?? "me"}|${from}|${to}`, () => getErpAttendance({ traineeId, from, to }));

  const rows = (data?.days ?? []).filter((d) => d.status !== "OUT_OF_PERIOD").map((d) => ({ day: d, ...describe(d) }));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const cur = Math.min(page, pages - 1);
  const slice = rows.slice(cur * PAGE_SIZE, (cur + 1) * PAGE_SIZE);
  const range = rows.length ? `${cur * PAGE_SIZE + 1}-${Math.min(rows.length, (cur + 1) * PAGE_SIZE)} / ${rows.length}` : "0 / 0";

  const s = data?.summary;
  const tiles: { label: string; value: number; tone: string }[] = s
    ? [
        { label: "Total days", value: s.totalDays, tone: "text-ink" },
        { label: "Weekend & holidays", value: s.weekendAndHolidayDays, tone: "text-brand-600" },
        { label: "Working days", value: s.workingDays, tone: "text-emerald-700" },
        { label: "Present", value: s.present, tone: "text-emerald-600" },
        { label: "WFH", value: s.wfh, tone: "text-sky-500" },
        { label: "Manual", value: s.manual, tone: "text-slate-500" },
        { label: "Leave", value: s.leave, tone: "text-orange-500" },
        { label: "Absent", value: s.absent, tone: "text-red-600" },
        { label: "Not synced", value: s.notSynced, tone: "text-slate-500" },
        { label: "Office trip", value: s.officeTrip, tone: "text-violet-600" },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            Month
            <Input
              type="month"
              aria-label="Month"
              className="w-44"
              value={month}
              max={today.slice(0, 7)}
              onChange={(e) => {
                if (e.target.value) {
                  setMonth(e.target.value);
                  setPage(0);
                }
              }}
            />
          </label>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted" role="group" aria-label="Pagination">
          <span aria-live="polite">{range}</span>
          <button className="rounded-lg border border-line bg-white p-1.5 hover:bg-slate-50 disabled:text-slate-300" aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button className="rounded-lg border border-line bg-white p-1.5 hover:bg-slate-50 disabled:text-slate-300" aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading && <Loading label="Loading ERP attendance…" />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data && (
        <>
          <SourceLine data={data} />
          {data.sync.lastRunStatus === "FAILED" && <Alert tone="amber">ERP data could not be updated. Showing the last successful data.</Alert>}

          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-10" aria-label="Attendance summary">
            {tiles.map((t) => (
              <li key={t.label} className="rounded-xl border border-line bg-white px-2 py-3 text-center">
                <p className={cn("text-2xl font-semibold", t.tone)}>{t.value}</p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted">{t.label}</p>
              </li>
            ))}
          </ul>
          {s && (s.entryUnknown > 0 || s.inProgress > 0) && (
            <p className="text-xs text-muted">
              Also part of working days: Sign-in unknown {s.entryUnknown} · In progress {s.inProgress}
            </p>
          )}

          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No attendance days in this month.</p>
          ) : (
            <Table head={["Employee", "Employee ID", "Date", "Sign-in", "Sign-out", "Work hours", "Working day status", "Remarks"]}>
              {slice.map(({ day, group, status, remarks }) => (
                <tr key={day.date} className={cn(group === "data" ? "bg-emerald-50/70 text-emerald-800" : group === "off" ? "text-muted" : "")}>
                  <Td className="font-medium">{data.trainee.name}</Td>
                  <Td>{data.trainee.userId}</Td>
                  <Td>{dmy(day.date)}</Td>
                  <Td>{day.status === "ENTRY_UNKNOWN" ? <Badge tone="gray">Unknown</Badge> : clock(day.entryTime)}</Td>
                  <Td>{group === "data" && day.status !== "OFFICE_TRIP" && !day.exitTime ? <Badge tone="gray">Unknown</Badge> : clock(day.exitTime)}</Td>
                  <Td>{typeof day.workHours === "number" ? hhmm(day.workHours) : group === "data" && day.status !== "OFFICE_TRIP" ? <Badge tone="gray">Unknown</Badge> : ""}</Td>
                  <Td>{status}</Td>
                  <Td className="whitespace-normal text-xs">{remarks}</Td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </div>
  );
}
