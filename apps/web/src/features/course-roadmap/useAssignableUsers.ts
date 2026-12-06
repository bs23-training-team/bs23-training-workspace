"use client";

import { useCallback, useEffect, useState } from "react";
import { cachedUsers, lastUsersError, loadUsers, type AssignableUser } from "./assignableUsersLoader";
import { fetchAssignableUsers } from "./assignees";

/**
 * The people of the directory, shared by every card on the page.
 *
 * The directory is the same for every course, so it is read once per page: `loadUsers()` gives
 * the same answer to every caller, and each card keeps that answer in its OWN state. A card
 * whose panel is opened later gets the list straight away from the shared answer.
 *
 * Nothing is read before a panel is opened: the read only starts when `enabled` is true.
 */
export function useAssignableUsers(enabled: boolean): {
  people: AssignableUser[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  // A panel opened after the list was read gets it straight away.
  const [people, setPeople] = useState<AssignableUser[]>(cachedUsers() ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by "Try again": it makes the effect read the list once more.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // The panel is closed: nothing is read.
    if (!enabled) return;

    let cancelled = false;

    const load = async () => {
      try {
        // Every instance calls the loader: the first one starts the read, the others wait for
        // the same promise, and all of them get the list.
        const loaded = await loadUsers(fetchAssignableUsers);
        // This instance was unmounted (or the panel was closed): the answer is dropped, but the
        // shared read is not cancelled and the other cards still get it.
        if (cancelled) return;
        setPeople(loaded);
        setError(null);
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : lastUsersError() ?? "Could not load the people.");
        setLoading(false);
      }
    };

    // The load is started in a microtask, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setLoading(true);
      return load();
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);

  /** Reads the list again. Used by the "Try again" button after a failure. */
  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  return { people, loading, error, reload };
}
