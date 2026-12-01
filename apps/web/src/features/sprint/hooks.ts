"use client";

// The data-loading hook of the sprint module (E06).
//
// The API is asynchronous, so every sprint screen shows three states: loading, error (with the
// API's own message) and data. This hook is the one place that pattern lives.
//
// The loader and the fallback message are kept in refs, so the inline arrow function a caller
// passes does not have to be memoised: only `deps` decides when the request runs again.

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api-client";

type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

/** The message to show for a failed call: the API's own message when it gave one. */
export function sprintErrorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Loads data once and whenever `deps` change.
 *
 * The state is only ever set from inside a promise continuation, never synchronously in the
 * effect body: React's `set-state-in-effect` rule is right that setting state synchronously in
 * an effect causes an extra render pass, and the request has not answered yet at that point.
 */
export function useSprintData<T>(loader: () => Promise<T>, fallbackMessage: string, ...deps: unknown[]) {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: true, error: null });

  const loaderRef = useRef(loader);
  const messageRef = useRef(fallbackMessage);

  // The refs are updated in an effect, so no ref is written during render.
  useEffect(() => {
    loaderRef.current = loader;
    messageRef.current = fallbackMessage;
  });

  const load = useCallback(async () => {
    try {
      const data = await loaderRef.current();
      setState({ data, loading: false, error: null });
    } catch (e) {
      setState({ data: null, loading: false, error: sprintErrorMessage(e, messageRef.current) });
    }
  }, []);

  useEffect(() => {
    // The load is started in a microtask, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => load());
    // `deps` alone decides when the request runs again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ...deps]);

  return { ...state, reload: load };
}
