"use client";

// Small pieces the gamification-core screens have in common.

import type { ReactNode } from "react";
import type { Loaded } from "../hooks";
import { ErrorState, Loading } from "@/components/ui/ui";

/** Loading, the API's error message, then the data. The last data stays on screen when a reload fails. */
export function Answer<T>({ read, children }: { read: Loaded<T>; children: (data: T) => ReactNode }) {
  if (read.data === undefined) return read.error ? <ErrorState message={read.error} onRetry={read.reload} /> : <Loading />;
  return (
    <>
      {read.error && <ErrorState message={read.error} onRetry={read.reload} />}
      {children(read.data)}
    </>
  );
}

/** In place of the buttons on a row the signed-in PM may read but not change. */
export const otherPm = <span className="text-xs text-muted">Managed by another PM</span>;
