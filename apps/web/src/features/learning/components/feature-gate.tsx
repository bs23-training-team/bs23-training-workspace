"use client";

import type { ReactNode } from "react";

import { EmptyState } from "@/components/ui/ui";

/**
 * The gate that keeps a screen hidden while its flag is off.
 *
 * The assignment and quiz screens are behind a flag until their data is durable and their E04
 * and E03 integrations are in (see `feature-flags.ts`). The route itself still exists — a PM or a
 * learner who has the link can reach it — but it says plainly that the screen is not switched on
 * yet, rather than showing a screen whose data cannot be trusted.
 */
export function FeatureGate({
  enabled,
  title,
  children,
}: {
  enabled: boolean;
  title: string;
  children: ReactNode;
}) {
  if (!enabled) {
    return (
      <EmptyState
        title={`${title} is not switched on yet`}
        description="This screen is still being finished. Its data is not stored permanently yet, and it is not connected to the lesson and quiz services. It will be turned on once those are in place."
      />
    );
  }

  return <>{children}</>;
}
