"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button, Select } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "../errors";
import {
  assignCourseToUser,
  fetchCourseAssignees,
  unassignCourseFromUser,
  type CourseAssignee,
} from "../api";
import { fetchAssignableUsers, type AssignableUser } from "../assignees";

/**
 * The last known number of assignees per course, kept in memory for as long as the page lives.
 *
 * The course grid is unmounted while the list reloads, so every card (and its control) is built
 * again from scratch afterwards. Without this the header would show "Assign" and then pop to
 * "Assigned (N)" a moment later. With it, the count is already there when the card comes back.
 * The server stays the only place the assignments are really saved: this is a copy for display.
 */
const knownCounts = new Map<string, number>();

/**
 * The PM's "assign to user" control for one course: pick a person, press Assign, and the
 * assignees appear as chips under it. Every chip has a small remove button.
 *
 * PM only. A trainee never sees this.
 *
 * The people come from the shared database (GET /directory/users), so every user of the workspace
 * can be picked, including the ones added later. The assignments themselves are saved on the
 * server (POST/DELETE /courses/:id/assignments), not in the browser.
 */
export function AssignCourseControl({ courseId }: { courseId: string }) {
  const toast = useToast();

  const [people, setPeople] = useState<AssignableUser[]>([]);
  const [assignees, setAssignees] = useState<CourseAssignee[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  // The number shown in the header. It starts at the count of the last load, so the card never
  // flashes an empty count while the assignments are still coming in.
  const [count, setCount] = useState<number | null>(() => knownCounts.get(courseId) ?? null);

  const load = useCallback(async () => {
    try {
      const [list, assigned] = await Promise.all([fetchAssignableUsers(), fetchCourseAssignees(courseId)]);
      setPeople(list);
      setAssignees(assigned);
      setCount(assigned.length);
      knownCounts.set(courseId, assigned.length);
    } catch (e) {
      toast(errorMessage(e, "Could not load the people."), "error");
    }
  }, [courseId, toast]);

  // The state is only set from inside a promise continuation, never synchronously in the effect body.
  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const assign = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await assignCourseToUser(courseId, selected);
      const assigned = await fetchCourseAssignees(courseId);
      setAssignees(assigned);
      setCount(assigned.length);
      knownCounts.set(courseId, assigned.length);
      setSelected("");
      const person = people.find((p) => p.userId === selected);
      toast(`${person?.name ?? "The person"} is assigned to this course.`);
    } catch (e) {
      toast(errorMessage(e, "The course could not be assigned."), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (userId: string) => {
    setBusy(true);
    try {
      await unassignCourseFromUser(courseId, userId);
      const assigned = await fetchCourseAssignees(courseId);
      setAssignees(assigned);
      setCount(assigned.length);
      knownCounts.set(courseId, assigned.length);
      const person = assignees.find((a) => a.userId === userId);
      toast(`${person?.name ?? "The person"} is no longer assigned to this course.`, "info");
    } catch (e) {
      toast(errorMessage(e, "The assignment could not be removed."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink">Assign to user</p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="text-xs font-medium text-brand-700 hover:underline"
        >
          {open ? "Hide" : count !== null && count > 0 ? `Assigned (${count})` : "Assign"}
        </button>
      </div>

      {open && (
        <>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <Select
                id={`assign-to-${courseId}`}
                aria-label="Assign to user"
                value={selected}
                disabled={busy}
                onChange={(e) => setSelected(e.target.value)}
              >
                <option value="">Choose a person</option>
                {people.map((person) => (
                  <option key={person.userId} value={person.userId}>
                    {person.name} ({person.userId})
                  </option>
                ))}
              </Select>
            </div>
            <Button onClick={() => void assign()} disabled={!selected || busy} loading={busy}>
              Assign
            </Button>
          </div>

          {assignees.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Assigned users">
              {assignees.map((assignee) => {
                const label = `${assignee.name} (${assignee.userId})`;
                return (
                  <li
                    key={assignee.userId}
                    className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-white py-0.5 pl-2.5 pr-1 text-xs text-ink"
                  >
                    <span>{label}</span>
                    <button
                      type="button"
                      onClick={() => void remove(assignee.userId)}
                      disabled={busy}
                      aria-label={`Remove ${label}`}
                      className="rounded-full p-0.5 text-muted hover:bg-slate-100 hover:text-red-600 disabled:cursor-not-allowed"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
