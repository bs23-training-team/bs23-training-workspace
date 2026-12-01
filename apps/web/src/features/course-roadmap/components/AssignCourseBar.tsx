"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button, Badge, Select } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "../errors";
import { assignCourse, getAssignees, listAssignablePeople, unassignCourse } from "../dev-assignments";
import { devPersonById } from "../dev-people";

/**
 * The PM's "assign to user" bar for one course: pick a person, press Assign, and the assignees appear
 * as chips under it. Every chip has a small remove button.
 *
 * PM only. A trainee never sees this.
 */
export function AssignCourseBar({ courseId }: { courseId: string }) {
  const toast = useToast();

  const [people, setPeople] = useState<{ id: string; name: string; code: string }[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, assigned] = await Promise.all([listAssignablePeople(), getAssignees(courseId)]);
      setPeople(list.map((p) => ({ id: p.id, name: p.name, code: p.code })));
      setAssignees(assigned);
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
      await assignCourse(courseId, selected);
      const assigned = await getAssignees(courseId);
      setAssignees(assigned);
      setSelected("");
      const person = devPersonById(selected);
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
      await unassignCourse(courseId, userId);
      const assigned = await getAssignees(courseId);
      setAssignees(assigned);
      const person = devPersonById(userId);
      toast(`${person?.name ?? "The person"} is no longer assigned to this course.`, "info");
    } catch (e) {
      toast(errorMessage(e, "The assignment could not be removed."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-line bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">Preview only</p>
        <Badge tone="amber">Preview only</Badge>
      </div>
      <p className="mt-1 text-xs text-muted">
        The assignments are sample data kept in this browser&apos;s localStorage. They are not saved on the server yet.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <label htmlFor={`assign-to-${courseId}`} className="block text-xs font-medium text-ink">
            Assign to user
          </label>
          <Select
            id={`assign-to-${courseId}`}
            className="mt-1"
            value={selected}
            disabled={busy}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Choose a person</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} ({person.code})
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
          {assignees.map((userId) => {
            const person = devPersonById(userId);
            const label = person ? `${person.name} (${person.code})` : userId;
            return (
              <li
                key={userId}
                className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-white py-0.5 pl-2.5 pr-1 text-xs text-ink"
              >
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() => void remove(userId)}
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
    </div>
  );
}
