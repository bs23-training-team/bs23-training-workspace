"use client";

import { Video } from "lucide-react";
import type { SprintMeetingView } from "@bs23/contracts";
import { formatDay, todayISO } from "@/lib/utils";

/**
 * The DS meeting banner (FR-DS-08).
 *
 * The meeting comes from the API (`GET /sprint/meeting`), which already knows the caller's
 * teams and returns the next meeting that has not passed yet. When there is none the API
 * answers `{ meeting: null }` and this component shows nothing.
 */
export function MeetingBanner({ meeting }: { meeting: SprintMeetingView | null }) {
  if (!meeting) return null;
  const today = todayISO();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
      <Video className="h-5 w-5 text-brand-600" aria-hidden />
      <span>
        <strong>{meeting.title}</strong> — {meeting.date === today ? "today" : formatDay(meeting.date)} at {meeting.time}
      </span>
      {meeting.teamsLink && (
        <a href={meeting.teamsLink} target="_blank" rel="noreferrer" className="ml-auto inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">
          Join in Teams
        </a>
      )}
    </div>
  );
}
