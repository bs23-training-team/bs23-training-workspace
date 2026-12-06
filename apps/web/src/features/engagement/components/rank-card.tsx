"use client";

// The user's own all-time rank in their group, read from the API (it ranks; this only shows).

import { ErrorState, Loading, Badge } from "@/components/ui/ui";
import { DesignCard } from "./design-card";
import { useMyStanding } from "../hooks";

export function RankCard() {
  const standing = useMyStanding();
  const s = standing.data;
  const change = s?.rankChange ?? 0;

  return (
    <DesignCard title="Batch rank">
      {s === undefined ? (
        standing.error ? <ErrorState message={standing.error} onRetry={standing.reload} /> : <Loading />
      ) : (
        <>
          <p className="text-6xl font-bold leading-none text-ink">#{s.rank}</p>
          <p className="mt-2 text-xs text-muted">of {s.of} in your group</p>
          <Badge tone={change > 0 ? "green" : change < 0 ? "amber" : "gray"} className="mt-3">
            {change > 0 ? `Up ${change} this week` : change < 0 ? `Down ${-change} this week` : "No change this week"}
          </Badge>
          <p className="mt-2 text-xs text-muted">{s.ahead ? `${s.ahead.xpBehind.toLocaleString("en-US")} XP behind #${s.ahead.rank}` : "You are at the top"}</p>
        </>
      )}
    </DesignCard>
  );
}
