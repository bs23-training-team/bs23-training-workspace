"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "./api";

export interface Loaded<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  /** Ask again (after a mutation, or for the Retry button). */
  reload: () => void;
}

/**
 * Loads data from the API: loading, error (the API's message) and data. `key` says when to load again
 * (for example the user and month); pass `load = null` to wait. Stale answers are dropped.
 */
export function useLoad<T>(key: string, load: (() => Promise<T>) | null): Loaded<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ id: string; data?: T; error?: string } | null>(null);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });

  const id = `${key}#${attempt}`;
  const enabled = load !== null;
  useEffect(() => {
    const run = latest.current;
    if (!enabled || !run) return;
    let active = true;
    run()
      .then((data) => {
        if (active) setState({ id, data });
      })
      .catch((e: unknown) => {
        if (active) setState({ id, error: errorText(e, "Could not load. Try again.") });
      });
    return () => {
      active = false;
    };
  }, [id, enabled]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state && state.id === id ? state : null;
  return { data: current?.data, error: current?.error, loading: enabled && current === null, reload };
}
