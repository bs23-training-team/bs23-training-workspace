"use client";

import { useState } from "react";
import { activateUser } from "../api";
import { Button, Field, Input } from "@/components/ui/ui";
import { Dialog } from "@/components/ui/dialog";
import { addDays } from "@/lib/utils";

// The API decides with the organisation's today (Asia/Dhaka); the dialog asks the same way so it only offers what the API accepts.
const orgToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/**
 * Bring an archived user back to All Users (POST /directory/users/:userId/activate). When the departure date has passed or
 * is not set, a new one after today is needed (otherwise the user would be archived again). A user archived by hand
 * before the departure date keeps it. The API checks every rule; this dialog only shows what came back.
 */
export function ActivateUserDialog({ userId, name, departureDate, onClose, onActivated }: { userId: string; name: string; departureDate: string | null; onClose: () => void; onActivated: () => void }) {
  const tomorrow = addDays(orgToday(), 1);
  const needsDate = !departureDate || departureDate <= orgToday();
  const [date, setDate] = useState(needsDate ? "" : departureDate!);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError("");
    if (needsDate && !date) return setError("Choose a new departure date after today.");
    setSaving(true);
    const r = await activateUser(userId, needsDate ? { departureDate: date } : {});
    setSaving(false);
    if (!r.ok) return setError(r.error);
    onActivated();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Make user active"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Active"}
          </Button>
        </>
      }
    >
      <p className="text-sm">{name} will move back to All Users and can sign in again.</p>
      {needsDate ? (
        <Field label="New departure date" htmlFor="act-date" required error={error}>
          <Input id="act-date" type="date" min={tomorrow} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      ) : (
        <>
          <p className="text-sm text-muted">The departure date stays {departureDate}.</p>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </>
      )}
    </Dialog>
  );
}
