"use client";

import { useCallback, useEffect, useState } from "react";
import { errorText } from "./api";

export type Loaded<T> = {
  /** The last answer. It stays while a reload runs and when a reload fails. */
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

/** `read` must be the same function on every render (declare it outside the component). */
export function useLoad<T>(read: () => Promise<T>, refreshKey = 0): Loaded<T> {
  const [version, setVersion] = useState(0);
  const [answer, setAnswer] = useState<{ key: string; data?: T; error: string | null }>({ key: "", error: null });
  const key = `${version}:${refreshKey}`;

  useEffect(() => {
    let outdated = false; // a newer read, or leaving the page, wins over this answer
    read().then(
      (data) => {
        if (!outdated) setAnswer({ key, data, error: null });
      },
      (e: unknown) => {
        if (!outdated) setAnswer((last) => ({ key, data: last.data, error: errorText(e) }));
      },
    );
    return () => {
      outdated = true;
    };
  }, [read, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const loading = answer.key !== key;
  return { data: answer.data, error: loading ? null : answer.error, loading, reload };
}
