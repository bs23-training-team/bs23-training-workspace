"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api-client";

export interface Read<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  /** Ask again (the Retry button). */
  reload: () => void;
}

/**
 * Reads one answer of the API: loading, the API's own error message, and data. `key` says when to read again (for example the user
 * id); an answer that arrives after the key changed, or after the page was left, is dropped.
 *
 * `enabled` is false for a read that must not reach the API (a screen behind a flag that is off): `load` is never called and
 * the answer is empty and not loading.
 */
export function useRead<T>(key: string, load: () => Promise<T>, enabled = true): Read<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ id: string; data?: T; error?: string } | null>(null);
  const id = `${key}#${attempt}`;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load()
      .then((data) => active && setState({ id, data }))
      .catch((e: unknown) => active && setState({ id, error: e instanceof ApiError || e instanceof Error ? e.message : "Could not load. Try again." }));
    return () => {
      active = false;
    };
    // `load` is new on every render; `id` says when a new read is needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, enabled]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state?.id === id ? state : null;
  return { data: current?.data, error: current?.error, loading: enabled && current === null, reload };
}
