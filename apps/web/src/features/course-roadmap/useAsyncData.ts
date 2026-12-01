"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./errors";

type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

/**
 * Loads data once and whenever `deps` change.
 *
 * The loader and the fallback message are kept in refs, so the inline arrow function a caller passes does
 * not have to be memoised: only `deps` decides when the request runs again.
 *
 * The state is only ever set from inside a promise continuation, never synchronously in the effect body:
 * React's `set-state-in-effect` rule is right that setting state synchronously in an effect causes an
 * extra render pass, and the request has not answered yet at that point anyway.
 */
export function useAsyncData<T>(loader: () => Promise<T>, fallbackMessage: string, ...deps: unknown[]) {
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
      setState({ data: null, loading: false, error: errorMessage(e, messageRef.current) });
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
