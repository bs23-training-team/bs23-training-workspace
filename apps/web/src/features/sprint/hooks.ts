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

/** The message to show for a failed call: the API's own message when it gave one. */
export function sprintErrorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Loads data once and whenever `deps` change.
 *
 * **Stale answers are dropped.** The state carries the id of the request that produced it, and
 * only the state whose id matches the current request is shown. So switching teams cannot leave
 * the previous team's week or sheet on screen, and an answer that arrives after the screen
 * moved on is ignored instead of overwriting the newer data.
 *
 * `reload()` returns a promise that resolves when the new answer has arrived, so a screen can
 * `await` it and then read the fresh data.
 *
 * The state is only ever set from inside a promise continuation, never synchronously in the
 * effect body: React's `set-state-in-effect` rule is right that setting state synchronously in
 * an effect causes an extra render pass, and the request has not answered yet at that point.
 */
export function useSprintData<T>(loader: () => Promise<T>, fallbackMessage: string, ...deps: unknown[]) {
  // The attempt counter makes `reload()` ask again without changing the deps.
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ id: string; data?: T; error?: string } | null>(null);

  const loaderRef = useRef(loader);
  const messageRef = useRef(fallbackMessage);
  /**
   * The promise of the request of every id, so `reload()` can wait for the request it asked
   * for. The entry is created before the request starts, so a caller never waits for a
   * promise that does not exist yet.
   */
  const requestsRef = useRef(new Map<string, { promise: Promise<void>; resolve: () => void }>());

  // The refs are updated in an effect, so no ref is written during render.
  useEffect(() => {
    loaderRef.current = loader;
    messageRef.current = fallbackMessage;
  });

  // The id of the current request: the deps plus the attempt. The deps are joined into a
  // string, so a change of team, week or day is a change of id.
  //
  // The joined string is computed on every render (the deps array is a new reference each
  // time), so the id is a plain string and not a memoised value: the effect below depends on
  // the id, and a memoised id would need the deps array itself as a dependency.
  const depsKey = deps.map((d) => String(d)).join("|");
  const id = `${depsKey}#${attempt}`;

  useEffect(() => {
    // The load is started in a microtask, so no state is set synchronously in the effect body.
    let active = true;
    const request = Promise.resolve().then(() =>
      loaderRef.current()
        .then((data) => {
          if (active) setState({ id, data });
        })
        .catch((e: unknown) => {
          if (active) setState({ id, error: sprintErrorMessage(e, messageRef.current) });
        }),
    );
    // The promise of this request is released when the answer has arrived.
    const entry = requestsRef.current.get(id);
    if (entry) {
      void request.then(() => entry.resolve(), () => entry.resolve());
    }
    // The requests of older ids are not needed any more: they are the ones of the deps and the
    // attempts before this one, and nobody waits for them.
    for (const key of requestsRef.current.keys()) {
      if (key !== id) requestsRef.current.delete(key);
    }
    // `active` becomes false when the deps change or the screen unmounts, so an answer that
    // arrives late is dropped instead of replacing the newer data.
    return () => {
      active = false;
    };
  }, [id]);

  const reload = useCallback(async () => {
    // The attempt changes, so the effect above starts a new request on the next render. The
    // id of that request is known in advance, so its promise is created here: the caller
    // waits for the answer of the request it asked for, and never for an older one.
    const nextId = `${depsKey}#${attempt + 1}`;
    let entry = requestsRef.current.get(nextId);
    if (!entry) {
      let release = () => {};
      const promise = new Promise<void>((resolve) => {
        release = resolve;
      });
      entry = { promise, resolve: release };
      requestsRef.current.set(nextId, entry);
    }
    setAttempt((n) => n + 1);
    await entry.promise;
  }, [attempt, depsKey]);

  // Only the state of the current request is shown: while a new request is running, the
  // previous data is not, so the screen cannot show the old team's data under the new team.
  const current = state && state.id === id ? state : null;
  return {
    data: (current?.data ?? null) as T | null,
    loading: current === null,
    error: current?.error ?? null,
    reload,
  };
}
