"use client";

import { ScrollText } from "lucide-react";
import { Card, EmptyState, ErrorState } from "@/components/ui/ui";
import { getActivePolicy } from "../api";
import { useLoad } from "../hooks";
import { PolicyReader } from "./policy-reader";
import { PolicySkeleton } from "./policy-skeleton";

/** The published policy with its loading, error and empty states. Both roles see exactly this. */
export function PublishedPolicy({ refreshKey = 0 }: { refreshKey?: number }) {
  const policy = useLoad(getActivePolicy, refreshKey);

  if (policy.loading && policy.data === undefined) return <PolicySkeleton />;
  if (policy.error && policy.data === undefined) return <ErrorState message={policy.error} onRetry={policy.reload} />;
  if (policy.data === null || policy.data === undefined) {
    return (
      <Card>
        <EmptyState
          title="No policy has been published yet"
          description="When a PM publishes the company policy, you will find it here."
          action={<ScrollText className="h-6 w-6 text-slate-300" aria-hidden />}
        />
      </Card>
    );
  }
  return (
    <>
      {policy.error && <ErrorState message={`Could not refresh: ${policy.error}`} onRetry={policy.reload} />}
      <PolicyReader title={policy.data.title} version={policy.data.version} publishedAt={policy.data.publishedAt} content={policy.data.content} />
    </>
  );
}
