"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DB, Position, AttendanceMode, Resource } from "@/lib/mock/types";
import { assessmentSettingsError, updateTrainee, type TraineeInput } from "../mock-api";
import { createTrainee, listMyTeams, type AccountCredentials, type ApiTeam } from "../api";
import { CredentialsDialog } from "./credentials-dialog";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui/ui";
import { Dialog } from "@/components/ui/dialog";
import { POSITION_LABEL, MODE_LABEL, RESOURCE_LABEL, addDays, addMonths, isEmail, todayISO } from "@/lib/utils";

/** A titled group of fields: two columns, aligned rows, one note under the group. */
function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{children}</div>
      {note && <p className="text-xs text-muted">{note}</p>}
    </section>
  );
}

function newUserProblem(f: TraineeInput): string | null {
  if (!f.traineeId.trim() || !f.name.trim() || !f.email.trim() || !f.onboardDate) return "Fill in every required field.";
  if (!isEmail(f.email.trim())) return "Enter a valid email address.";
  if (!f.tempPassword || f.tempPassword.length < 8) return "Temporary password must be at least 8 characters.";
  if (!f.teamIds.length) return "Choose at least one team.";
  if (!f.periodEnd) return "Choose a departure date.";
  if (f.periodEnd <= f.onboardDate) return "The departure date must be after the onboarding date.";
  return assessmentSettingsError(f);
}

/**
 * Create/edit trainee (FR-DIR-03). ID and email must be unique; new accounts get a temporary password.
 * Create uses the API. Edit is not connected yet and still changes the mock store.
 */
export function TraineeFormDialog({ db, pmId, editUserId, open, onClose, onSaved }: { db: DB; pmId: string; editUserId?: string; open: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const t = editUserId ? db.trainees.find((x) => x.userId === editUserId) : undefined;
  const u = editUserId ? db.users.find((x) => x.id === editUserId) : undefined;
  const [f, setF] = useState<TraineeInput>(() =>
    t && u
      ? { traineeId: t.traineeId, name: u.name, email: u.email, tempPassword: "", position: t.position, attendanceMode: t.attendanceMode, resource: t.resource, onboardDate: t.onboardDate, periodEnd: t.periodEnd, skillAssessmentMinutes: t.skillAssessmentMinutes ?? 20, skillAssessmentMarks: t.skillAssessmentMarks ?? 20, teamIds: t.teamIds }
      : { traineeId: "", name: "", email: "", tempPassword: "", position: "FRONTEND", attendanceMode: "PHYSICAL", resource: "TRAINEE", onboardDate: todayISO(), periodEnd: addMonths(todayISO(), 3), skillAssessmentMinutes: 20, skillAssessmentMarks: 20, teamIds: [] },
  );
  const [customPosition, setCustomPosition] = useState("");
  const [positionDraft, setPositionDraft] = useState("");
  const positionDialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [creds, setCreds] = useState<AccountCredentials | null>(null);
  const teams = db.teams.filter((x) => x.pmId === pmId);
  const [saving, setSaving] = useState(false);
  // The form is long: bring the error into view, so a failed "Create account" is never silent.
  const errorRef = useRef<HTMLParagraphElement>(null);
  const showError = (message: string) => {
    setError(message);
    // "center": the dialog header covers the top edge of the scrolling box.
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };
  const [apiTeams, setApiTeams] = useState<ApiTeam[] | null>(null);
  const [teamError, setTeamError] = useState("");
  useEffect(() => {
    if (!open || editUserId) return;
    let active = true;
    void listMyTeams().then((result) => {
      if (!active) return;
      if (result.ok) setApiTeams(result.data!);
      else setTeamError(result.error);
    });
    return () => {
      active = false;
      setTeamError("");
      setApiTeams(null);
    };
  }, [open, editUserId]);
  const availableTeams = editUserId ? teams : apiTeams;
  const departureNote = t?.archivedAt
    ? "Pick a date after today to extend the period. Saving moves the user back to All Users."
    : t && !t.periodEnd && !f.periodEnd
      ? "No departure date is set. Pick a date to set one."
      : "The user moves to the Archive on the departure date.";

  const save = async () => {
    setError("");
    if (editUserId) {
      const r = updateTrainee(pmId, editUserId, f);
      if (!r.ok) return showError(r.error);
      onSaved(t?.archivedAt ? "User reactivated and moved back to All Users." : "User updated.");
      return onClose();
    }
    const problem = newUserProblem(f);
    if (problem) return showError(problem);
    if (f.position === "OTHER" && !customPosition) return showError("Enter a position name.");
    setSaving(true);
    const r = await createTrainee({ ...f, customPosition });
    setSaving(false);
    if (!r.ok) return showError(r.error);
    setCreds(r.data!);
  };

  const finish = () => {
    onSaved(`User account created for ${creds?.name ?? f.name}.`);
    onClose();
  };

  function openPositionDialog() {
    setPositionDraft(customPosition);
    positionDialog.current?.showModal();
  }

  if (creds) return <CredentialsDialog creds={creds} onClose={finish} />;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editUserId ? "Edit user" : "Add user"}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {editUserId ? (t?.archivedAt ? "Save and reactivate" : "Save changes") : saving ? "Creating…" : "Create account"}
          </Button>
        </>
      }
    >
      {error && (
        <p ref={errorRef} role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="space-y-5">
        <Section title="Account" note={editUserId ? "Leave the password empty to keep the current one." : "Minimum 8 characters. The user must change it on first login."}>
          <Field label="User ID" htmlFor="tid" required>
            <Input id="tid" value={f.traineeId} onChange={(e) => setF({ ...f, traineeId: e.target.value })} placeholder="BS23008" />
          </Field>
          <Field label="User name" htmlFor="tn" required>
            <Input id="tn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="te" required>
            <Input id="te" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field label={editUserId ? "Reset temporary password" : "Temporary password"} htmlFor="tp" required={!editUserId}>
            <Input id="tp" type="text" value={f.tempPassword} onChange={(e) => setF({ ...f, tempPassword: e.target.value })} autoComplete="off" />
          </Field>
        </Section>

        <Section title="Role and team">
          <Field label="Position" htmlFor="tpos" required>
            <Select id="tpos" value={!editUserId && f.position === "OTHER" && customPosition ? "CUSTOM_POSITION" : f.position} onChange={(event) => {
              const position = event.target.value;
              if (position === "OTHER" && !editUserId) openPositionDialog();
              else setF((current) => ({ ...current, position: position === "CUSTOM_POSITION" ? "OTHER" : position as Position }));
            }}>
              {!editUserId && customPosition && <option value="CUSTOM_POSITION">{customPosition}</option>}
              {Object.entries(POSITION_LABEL).filter(([key]) => !editUserId || key !== "OTHER" || f.position === "OTHER").map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            {!editUserId && f.position === "OTHER" && (
              <Button type="button" variant="ghost" size="sm" onClick={openPositionDialog}>Edit position</Button>
            )}
          </Field>
          <Field label="Resources" htmlFor="tres" required>
            <Select id="tres" value={f.resource} onChange={(e) => setF({ ...f, resource: e.target.value as Resource })}>
              {Object.entries(RESOURCE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-medium text-ink">
              Teams <span className="text-red-600" aria-hidden>*</span>
              <span className="sr-only">(required, choose one or more)</span>
            </legend>
            {teamError ? (
              <p role="alert" className="text-sm text-red-600">{teamError}</p>
            ) : !availableTeams ? (
              <p role="status" className="text-sm text-muted">Loading teams…</p>
            ) : availableTeams.length === 0 ? (
              <p className="text-sm text-muted">Create a team on All Users → Teams first.</p>
            ) : (
              <div className="flex max-h-32 flex-col gap-1.5 overflow-y-auto rounded-lg border border-line px-3 py-2">
                {availableTeams.map((tm) => (
                  <Checkbox
                    key={tm.id}
                    label={tm.name}
                    checked={f.teamIds.includes(tm.id)}
                    onChange={(on) => setF({ ...f, teamIds: on ? [...f.teamIds, tm.id] : f.teamIds.filter((x) => x !== tm.id) })}
                  />
                ))}
              </div>
            )}
            <p className="mt-1 text-xs text-muted">A user can belong to more than one team.</p>
          </fieldset>
          <Field label="Attendance mode" htmlFor="tmode" required>
            <Select id="tmode" value={f.attendanceMode} onChange={(e) => setF({ ...f, attendanceMode: e.target.value as AttendanceMode })}>
              {Object.entries(MODE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </Section>

        <Section title="Training period" note={departureNote}>
          <Field label="Onboarding date" htmlFor="tod" required>
            <Input id="tod" type="date" value={f.onboardDate} onChange={(e) => setF({ ...f, onboardDate: e.target.value })} />
          </Field>
          <Field label="Departure date" htmlFor="tper" required={!!t?.archivedAt || !(t && !t.periodEnd)}>
            <Input id="tper" type="date" min={f.onboardDate ? addDays(f.onboardDate, 1) : undefined} value={f.periodEnd} onChange={(e) => setF({ ...f, periodEnd: e.target.value })} />
          </Field>
        </Section>

        <Section title="First-login skill assessment" note="Marks are shared equally across the questions.">
          <Field label="Time allowed" htmlFor="tmin" required>
            <div className="relative">
              <Input id="tmin" type="number" min={1} max={180} step={1} className="pr-14" value={Number.isNaN(f.skillAssessmentMinutes) ? "" : f.skillAssessmentMinutes} onChange={(e) => setF({ ...f, skillAssessmentMinutes: e.target.valueAsNumber })} />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">min</span>
            </div>
          </Field>
          <Field label="Total marks" htmlFor="tmarks" required>
            <div className="relative">
              <Input id="tmarks" type="number" min={1} max={1000} step={1} className="pr-16" value={Number.isNaN(f.skillAssessmentMarks) ? "" : f.skillAssessmentMarks} onChange={(e) => setF({ ...f, skillAssessmentMarks: e.target.valueAsNumber })} />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">marks</span>
            </div>
          </Field>
        </Section>
      </div>
      {!editUserId && (
        <dialog ref={positionDialog} aria-labelledby="position-dialog-title"
          onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
          className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-line bg-white p-5 shadow-xl backdrop:bg-transparent">
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            const position = positionDraft.trim();
            if (!position) return;
            setCustomPosition(position);
            setF((current) => ({ ...current, position: "OTHER" }));
            positionDialog.current?.close();
          }}>
            <h3 id="position-dialog-title" className="text-lg font-semibold">Add position</h3>
            <Field label="Position" htmlFor="custom-position" required>
              <Textarea id="custom-position" rows={3} required maxLength={100} value={positionDraft}
                onChange={(event) => setPositionDraft(event.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => positionDialog.current?.close()}>Cancel</Button>
              <Button type="submit" disabled={!positionDraft.trim()}>Save position</Button>
            </div>
          </form>
        </dialog>
      )}
    </Dialog>
  );
}
