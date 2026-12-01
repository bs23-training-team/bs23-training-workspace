"use client";

// The leaderboard (FR-GAM-08), read through the API (E10). The API ranks AWARDED XP only, inside the viewer's PM group,
// and applies the privacy rules (a hidden user is "Hidden user" to peers; the viewer's own row is "You"). Nothing here
// sorts, ranks or hides: the panel shows the rows in the order the API sends them.
//
//   variant "user": the board as a trainee sees it, plus the setting "Hide my name from the leaderboard".
//   variant "pm":   the board as a PM sees it (every name, with a note for users who hide from their peers).
//
// `refreshKey`: change it to make the panel read again (for example after an XP decision).

import { useState } from "react";
import { HIDDEN_USER_NAME, type LeaderboardWindow } from "@bs23/contracts";
import { Badge, Card, Checkbox, EmptyState, ErrorState, Loading, Table, Tabs, Td } from "@/components/ui/ui";
import { cn } from "@/lib/utils";
import { setLeaderboardPreference } from "../api";
import { useLeaderboard, useLeaderboardPreference } from "../hooks";

export type LeaderboardPanelProps = {
  variant: "user" | "pm";
  refreshKey?: number;
};

const YOU_NAME = "You";

const WINDOWS: { id: LeaderboardWindow; label: string }[] = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "all", label: "All-time" },
];

export function LeaderboardPanel({ variant, refreshKey }: LeaderboardPanelProps) {
  const [period, setPeriod] = useState<LeaderboardWindow>("weekly");
  const board = useLeaderboard(period, refreshKey);
  // The last answer stays while a new window loads: do not show it under another tab.
  const answer = board.data?.window === period ? board.data : undefined;

  return (
    <Card title="Leaderboard" description="Engagement only — never a performance rating. Pending XP is not counted.">
      <Tabs label="Leaderboard period" value={period} onChange={setPeriod} tabs={WINDOWS} />
      {answer === undefined ? (
        board.error ? <ErrorState message={board.error} onRetry={board.reload} /> : <Loading />
      ) : (
        <>
          {board.error && <ErrorState message={board.error} onRetry={board.reload} />}
          {answer.rows.length === 0 ? (
            <EmptyState title="No one on the board yet" description="Awarded XP will show up here." />
          ) : (
            <Table head={["Rank", "User", "Level", "XP"]}>
              {answer.viewer === "PM"
                ? answer.rows.map((r) => (
                    <tr key={r.userId}>
                      <Td className="font-semibold">#{r.rank}</Td>
                      <Td>
                        {r.name}
                        {r.hiddenFromPeers && <Badge tone="gray" className="ml-2">Hidden from peers</Badge>}
                      </Td>
                      <Td>{r.level ?? "—"}</Td>
                      <Td className="font-medium">{r.xp}</Td>
                    </tr>
                  ))
                : answer.rows.map((r, i) => {
                    const me = "isYou" in r && r.isYou === true;
                    return (
                      <tr key={i} className={cn(me && "bg-brand-50")}>
                        <Td className="font-semibold">#{r.rank}</Td>
                        <Td>
                          {r.name === HIDDEN_USER_NAME ? <span className="text-muted">{HIDDEN_USER_NAME}</span> : r.name}
                          {/* The API already names the viewer's own row "You": add the badge only when it does not. */}
                          {me && r.name !== YOU_NAME && <Badge tone="blue" className="ml-2">You</Badge>}
                        </Td>
                        <Td>{"level" in r ? (r.level ?? "—") : "—"}</Td>
                        <Td className="font-medium">{r.xp}</Td>
                      </tr>
                    );
                  })}
            </Table>
          )}
        </>
      )}
      {variant === "user" && <HideSetting refreshKey={refreshKey} onChanged={board.reload} />}
    </Card>
  );
}

function HideSetting({ refreshKey, onChanged }: { refreshKey?: number; onChanged: () => void }) {
  const preference = useLeaderboardPreference(refreshKey);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function change(hidden: boolean) {
    setSaving(true);
    const result = await setLeaderboardPreference(hidden);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    setError("");
    preference.reload();
    onChanged(); // the board shows the change at once
  }

  return (
    <div className="mt-4">
      <Checkbox
        label="Hide my name from the leaderboard (I still see my own rank)"
        checked={preference.data?.hidden ?? false}
        disabled={preference.data === undefined || saving}
        onChange={change}
      />
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
      {preference.error && <ErrorState message={preference.error} onRetry={preference.reload} />}
    </div>
  );
}
