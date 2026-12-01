"use client";

// A user's own growth records, read through the API: level, XP and streak; badges; XP history. Nothing here decides a
// rule: the API counts the XP, the level, the streak and the badge progress.

import { Flame, Gift, Trophy } from "lucide-react";
import type { MyGrowth, UserBadgeView } from "@bs23/contracts";
import { useLevels, useMyBadges, useMyGrowth, useMyXpEvents } from "../hooks";
import { Answer, SOURCE_LABEL } from "./shared";
import { Badge, Card, EmptyState, ErrorState, ProgressBar, StatusBadge, Table, Td } from "@/components/ui/ui";
import { formatDate } from "@/lib/utils";

function LevelCard({ growth }: { growth: MyGrowth }) {
  // The level list is only needed to draw how far the user is between two levels.
  const levels = useLevels();
  const { awardedXp, level, nextLevel, xpToNext } = growth;
  const from = levels.data?.find((l) => l.name === level)?.minXp;
  let progress: number | null = null;
  if (level && !nextLevel) progress = 100;
  else if (nextLevel && from !== undefined) progress = Math.round(((awardedXp - from) / (nextLevel.minXp - from)) * 100);

  return (
    <Card>
      <p className="flex items-center gap-2 text-sm text-muted">
        <Trophy className="h-4 w-4" /> Level
      </p>
      <p className="mt-1 text-2xl font-semibold">{level ?? "—"}</p>
      {levels.error && <ErrorState message={levels.error} onRetry={levels.reload} />}
      {progress !== null && (
        <div className="mt-2">
          <ProgressBar value={progress} label="Level progress" />
        </div>
      )}
      <p className="mt-1 text-xs text-muted">{nextLevel ? `${xpToNext} XP to ${nextLevel.name}` : level ? "Top level reached" : "No levels set yet"}</p>
    </Card>
  );
}

export function MyStats() {
  const growth = useMyGrowth();

  return (
    <Answer read={growth}>
      {(g) => (
        <div className="grid gap-4 sm:grid-cols-3">
          <LevelCard growth={g} />
          <Card>
            <p className="flex items-center gap-2 text-sm text-muted">
              <Gift className="h-4 w-4" /> Awarded XP
            </p>
            <p className="mt-1 text-2xl font-semibold">{g.awardedXp}</p>
            <p className="mt-1 text-xs text-muted">{g.pendingXp} XP pending or held (not counted until your PM reviews it)</p>
          </Card>
          <Card>
            <p className="flex items-center gap-2 text-sm text-muted">
              <Flame className="h-4 w-4" /> Daily streak
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {g.streak.current} {g.streak.current === 1 ? "day" : "days"}
            </p>
            <p className="mt-1 text-xs text-muted">Consecutive sprint-submission days. Approved leave can be frozen by your PM.</p>
          </Card>
        </div>
      )}
    </Answer>
  );
}

function BadgeTile({ badge }: { badge: UserBadgeView }) {
  const { mine, progress } = badge;
  const earned = mine && !mine.revokedAt;

  return (
    <li className={earned ? "rounded-xl border border-emerald-200 bg-emerald-50 p-3" : "rounded-xl border border-line p-3 opacity-70"}>
      <p className="text-sm font-medium">
        <span aria-hidden>{badge.icon}</span> {badge.name}
      </p>
      <p className="text-xs text-muted">{badge.criteria}</p>
      {!mine && progress && (
        <p className="mt-1 text-xs text-muted">
          Progress: {Math.min(progress.value, progress.threshold)} of {progress.threshold}
        </p>
      )}
      {earned && (
        <>
          <p className="mt-1 break-words text-xs text-muted">Evidence: {mine.evidence}</p>
          <Badge tone="green" className="mt-1">
            Earned {formatDate(mine.awardedAt)}
          </Badge>
        </>
      )}
      {mine?.revokedAt && (
        <Badge tone="red" className="mt-1">
          Revoked {formatDate(mine.revokedAt)}
        </Badge>
      )}
    </li>
  );
}

export function MyBadges() {
  const badges = useMyBadges();

  return (
    <Card title="Badges">
      <Answer read={badges}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No badges yet." />
          ) : (
            <ul className="grid grid-cols-2 gap-3">
              {rows.map((b) => (
                <BadgeTile key={b.badgeId} badge={b} />
              ))}
            </ul>
          )
        }
      </Answer>
    </Card>
  );
}

export function MyXpHistory() {
  const events = useMyXpEvents();

  return (
    <Card title="My XP history">
      <Answer read={events}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No XP yet." />
          ) : (
            <Table head={["Date", "Source", "Evidence", "XP", "Status", "Note"]}>
              {rows.map((e) => (
                <tr key={e.id}>
                  <Td>{formatDate(e.occurredOn)}</Td>
                  <Td>{SOURCE_LABEL[e.source]}</Td>
                  <Td className="max-w-xs truncate">
                    <span title={e.evidence}>{e.evidence}</span>
                  </Td>
                  <Td>{e.amount > 0 ? `+${e.amount}` : e.amount}</Td>
                  <Td>
                    <StatusBadge status={e.status.charAt(0) + e.status.slice(1).toLowerCase()} />
                  </Td>
                  <Td className="text-xs text-muted">{e.reason}</Td>
                </tr>
              ))}
            </Table>
          )
        }
      </Answer>
    </Card>
  );
}
