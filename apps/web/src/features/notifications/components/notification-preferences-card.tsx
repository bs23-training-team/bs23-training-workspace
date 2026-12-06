"use client";

import { useEffect, useState } from "react";
import type { NotificationPreferenceItem } from "@bs23/contracts";
import { errorText, getNotificationPreferences, setNotificationPreference } from "../api";
import { Button, Card, Checkbox } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/**
 * Settings > Notifications of a PM: one check box per notification group. A ticked box lets its notices into the bell, an unticked box keeps
 * them out. The boxes, their state and the locked one come from the API; a user has no such card (the Settings page is for PMs).
 */
export function NotificationPreferencesCard() {
  const toast = useToast();
  // null until the first answer
  const [items, setItems] = useState<NotificationPreferenceItem[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let outdated = false; // leaving the page, or a newer read, wins over this answer
    getNotificationPreferences().then(
      (answer) => {
        if (outdated) return;
        setItems(answer.items);
        setError("");
      },
      (e: unknown) => {
        if (!outdated) setError(errorText(e));
      },
    );
    return () => {
      outdated = true;
    };
  }, [reloadKey]);

  async function toggle(item: NotificationPreferenceItem, enabled: boolean) {
    setSaving(item.group);
    try {
      setItems((await setNotificationPreference(item.group, enabled)).items);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setSaving("");
    }
  }

  return (
    <Card title="Notification preferences" description="Choose which notifications appear in your bell. Everything is on until you switch it off.">
      {error ? (
        <div className="space-y-3 py-2">
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      ) : !items ? (
        <p className="py-4 text-sm text-muted">Loading your preferences…</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.group} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span>
                {item.group}
                {item.locked && <span className="block text-xs text-muted">Always shown</span>}
              </span>
              <Checkbox
                label={<span className="sr-only">Show {item.group} in the bell</span>}
                checked={item.enabled}
                disabled={item.locked || saving === item.group}
                onChange={(on) => void toggle(item, on)}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
