"use client";

// A user's own growth records, read through the API: level and XP, streak, XP per source, badges and XP history.
// Nothing here decides a rule: the API counts the XP, the level, the streak days and the badge progress.

import { Star } from "lucide-react";
import type { GrowthInsights, MyGrowth, StreakWeekDay, UserBadgeView } from "@bs23/contracts";
import type { Loaded } from "../hooks";
import { useLevels, useMyBadges, useMyGrowth, useMyXpEvents } from "../hooks";
import { Answer, SOURCE_LABEL } from "./shared";
import { Card, EmptyState, ErrorState, StatusBadge, Table, Td } from "@/components/ui/ui";
import { cn, formatDate } from "@/lib/utils";
import { DesignCard } from "@/features/engagement";

const number = (n: number) => n.toLocaleString("en-US");

function LevelCard({ growth }: { growth: MyGrowth }) {
  // The level list gives the level's number and how far the user is between two levels.
  const levels = useLevels();
  const { awardedXp, pendingXp, level, nextLevel, xpToNext } = growth;
  const ordered = [...(levels.data ?? [])].sort((a, b) => a.minXp - b.minXp);
  const index = ordered.findIndex((l) => l.name === level);
  const from = ordered[index]?.minXp;
  let progress: number | null = null;
  let label = level ? "Top level reached" : "No levels set yet";
  if (level && !nextLevel) progress = 100;
  if (nextLevel) {
    label = `${number(xpToNext ?? 0)} XP to ${nextLevel.name}`;
    if (from !== undefined) {
      const span = nextLevel.minXp - from;
      progress = Math.min(100, Math.max(0, Math.round(((awardedXp - from) / span) * 100)));
      label = `${number(awardedXp - from)} / ${number(span)} XP to ${index >= 0 ? `Level ${index + 2}: ` : ""}${nextLevel.name}`;
    }
  }

  return (
    <section className="h-full min-w-0 rounded-3xl bg-gradient-to-br from-[#1b7ff0] to-[#0a3d91] p-8 text-white shadow-[0_12px_30px_rgba(20,100,220,0.25)]">
      <p className="text-xs text-brand-100">{index >= 0 ? `Level ${index + 1}` : "Level"}</p>
      <p className="mt-1 break-words text-4xl font-bold">{level ?? "—"}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{number(awardedXp)} XP</p>
      {progress !== null && (
        <div role="progressbar" aria-label="Level progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
        </div>
      )}
      <p className="mt-2 text-xs text-brand-100">{label}</p>
      {pendingXp > 0 && <p className="mt-1 text-xs text-brand-100">{number(pendingXp)} XP waiting for your PM review</p>}
      {levels.error && <ErrorState message={levels.error} onRetry={levels.reload} />}
    </section>
  );
}

const DAY_STATE: Record<StreakWeekDay["state"], { dot: string; text: string }> = {
  DONE: { dot: "border-[#1b7ff0] bg-[#1b7ff0]", text: "on-time sprint" },
  FROZEN: { dot: "border-brand-200 bg-brand-100", text: "leave or holiday" },
  WEEKEND: { dot: "border-brand-200 bg-white", text: "weekend" },
  MISSED: { dot: "border-brand-200 bg-white", text: "no on-time sprint" },
  UPCOMING: { dot: "border-brand-200 bg-white", text: "not yet" },
};

function StreakCard({ growth, insights }: { growth: MyGrowth; insights: Loaded<GrowthInsights> }) {
  const { current, longest } = growth.streak;
  return (
    <DesignCard title="Daily streak">
      <p className="text-4xl font-bold text-ink" title={`Longest: ${longest}`}>
        {current} {current === 1 ? "day" : "days"}
      </p>
      <p className="mt-1 text-xs text-muted">Submit your daily sprint to keep it going</p>
      <Answer read={insights}>
        {({ week }) => (
          <ul className="mt-4 grid grid-cols-7 gap-1.5 text-center">
            {week.map((day) => {
              const name = new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
              const title = `${name}: ${DAY_STATE[day.state].text}`;
              return (
                <li key={day.date} title={title}>
                  <span className={cn("mx-auto block aspect-square w-full max-w-10 rounded-full border-2", DAY_STATE[day.state].dot)} />
                  <span aria-hidden className="mt-2 block text-xs text-muted">{name.charAt(0)}</span>
                  <span className="sr-only">{title}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Answer>
    </DesignCard>
  );
}

/** The top row: level, streak and (given by the page) the rank. */
export function MyStats({ insights, rank }: { insights: Loaded<GrowthInsights>; rank: React.ReactNode }) {
  const growth = useMyGrowth();

  return (
    <Answer read={growth}>
      {(g) => (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
          <div className="min-w-0 md:col-span-2 lg:col-span-1">
            <LevelCard growth={g} />
          </div>
          <StreakCard growth={g} insights={insights} />
          {rank}
        </div>
      )}
    </Answer>
  );
}

export function XpBreakdown({ insights }: { insights: Loaded<GrowthInsights> }) {
  return (
    <DesignCard title="XP breakdown">
      <Answer read={insights}>
        {({ xpBySource }) => {
          const most = Math.max(...xpBySource.map((s) => s.xp), 1);
          return (
            <>
              {xpBySource.length === 0 ? (
                <EmptyState title="No XP yet." />
              ) : (
                <ul className="space-y-4">
                  {xpBySource.map((s) => (
                    <li key={s.source}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span>{SOURCE_LABEL[s.source]}</span>
                        <b className="tabular-nums">{number(s.xp)}</b>
                      </div>
                      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-50">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#1b7ff0] to-[#38b6ff]" style={{ width: `${Math.max(0, (s.xp / most) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs text-muted">Only awarded XP is counted.</p>
            </>
          );
        }}
      </Answer>
    </DesignCard>
  );
}

/** The place the weekly hackathon will take. Nothing behind it yet. */
export function HackathonComingSoon() {
  return (
    <section className="h-full min-w-0 rounded-3xl bg-gradient-to-br from-[#0b2f66] to-[#0b55c4] p-8 text-white shadow-[0_12px_30px_rgba(10,60,140,0.25)]">
      <p className="text-xs text-brand-100">Weekly Hackathon</p>
      <p className="mt-2 text-3xl font-bold">Coming soon</p>
      <p className="mt-3 text-sm text-brand-100">A weekly build challenge will appear here.</p>
    </section>
  );
}

function BadgeTile({ badge }: { badge: UserBadgeView }) {
  const { mine, progress } = badge;
  const earned = mine && !mine.revokedAt;
  // The tile stays as small as the design's: the rest is read on hover.
  let note = badge.criteria;
  if (earned) note = `Earned ${formatDate(mine.awardedAt)}. Evidence: ${mine.evidence}`;
  else if (mine?.revokedAt) note = `Revoked ${formatDate(mine.revokedAt)}`;
  else if (progress) note = `${Math.min(progress.value, progress.threshold)} of ${progress.threshold}`;

  return (
    <li className="min-w-0 rounded-2xl border border-line px-2 py-4 text-center" title={note}>
      <span
        aria-hidden
        className={cn("mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-white", earned ? "bg-gradient-to-br from-[#38b6ff] to-[#1464e8] shadow-lg" : "bg-slate-200")}
      >
        <Star className="h-7 w-7 fill-current" />
      </span>
      <p className={cn("mt-3 break-words text-sm font-bold", earned ? "text-ink" : "text-muted")}>{badge.name}</p>
      <p className="mt-1 break-words text-xs text-muted">{badge.criteria}</p>
      <span className="sr-only">{earned ? "Earned" : "Locked"}</span>
    </li>
  );
}

export function MyBadges() {
  const badges = useMyBadges();

  return (
    <DesignCard title="Badges">
      <Answer read={badges}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No badges yet." />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {rows.map((b) => (
                <BadgeTile key={b.badgeId} badge={b} />
              ))}
            </ul>
          )
        }
      </Answer>
    </DesignCard>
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
