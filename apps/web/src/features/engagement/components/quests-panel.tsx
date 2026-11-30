"use client";

// Weekly quests, read and changed through the API (E10). Nothing here decides a rule: the API checks the dates, the
// target, who may record or verify, and pays the XP once. A panel shows the API's own message when it refuses.
//
//   variant "user": the user's own quests and progress.
//   variant "pm":   the "Create weekly quest" form and the progress of every active user. A PM can record and verify
//                   only for their own users (`managedByYou`); the others are shown read-only.
//
// `refreshKey`: change it to make the panel read again. `onXpChanged`: called after a verify that paid XP, so the page
// can reload the XP data it shows.
//
// The "pm" variant renders two cards (create, progress) to sit in the page's own grid, like the old screen.

import { useState } from "react";
import type { PmQuestProgressView, QuestProgressView, QuestView } from "@bs23/contracts";
import { Button, Card, EmptyState, ErrorState, Field, Input, Loading, ProgressBar, Textarea } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";
import { addDays, formatDate, todayISO, weekStartOf } from "@/lib/utils";
import { createQuest, recordAndVerify } from "../api";
import { useMyQuestProgress, usePmQuestProgress, useQuestUsers, useQuests } from "../hooks";

export type QuestsPanelProps = {
  variant: "user" | "pm";
  refreshKey?: number;
  onXpChanged?: () => void;
};

export function QuestsPanel({ variant, refreshKey, onXpChanged }: QuestsPanelProps) {
  return variant === "pm" ? <PmQuests refreshKey={refreshKey} onXpChanged={onXpChanged} /> : <UserQuests refreshKey={refreshKey} />;
}

const questLine = (q: QuestView) => `${q.description} ${formatDate(q.startDate)} – ${formatDate(q.endDate)}`;

// ---------- user ----------

function UserQuests({ refreshKey }: { refreshKey?: number }) {
  const quests = useQuests(refreshKey);
  const progress = useMyQuestProgress(refreshKey);
  const error = quests.error ?? progress.error;
  const retry = () => {
    quests.reload();
    progress.reload();
  };

  return (
    <Card title="Weekly quests">
      {quests.data === undefined || progress.data === undefined ? (
        error ? <ErrorState message={error} onRetry={retry} /> : <Loading />
      ) : (
        <>
          {error && <ErrorState message={error} onRetry={retry} />}
          {quests.data.length === 0 ? (
            <EmptyState title="No quests yet" description="Your PM adds weekly quests here." />
          ) : (
            <ul className="space-y-4">
              {quests.data.map((q) => (
                <UserQuest key={q.id} quest={q} progress={progress.data?.find((p) => p.questId === q.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

function UserQuest({ quest, progress }: { quest: QuestView; progress?: QuestProgressView }) {
  const count = progress?.count ?? 0;
  const pct = Math.min(100, Math.round((count / quest.target) * 100));
  return (
    <li>
      <div className="flex justify-between text-sm">
        <span className="font-medium">{quest.name}</span>
        <span className="text-muted">
          {count}/{quest.target} · +{quest.reward} XP
        </span>
      </div>
      <p className="text-xs text-muted">{questLine(quest)}</p>
      <ProgressBar value={pct} label={quest.name} />
      <p className="mt-0.5 text-xs text-muted">{progress?.verifiedAt ? `Verified ${formatDate(progress.verifiedAt)}` : "Awaiting PM verification"}</p>
    </li>
  );
}

// ---------- PM ----------

function PmQuests({ refreshKey, onXpChanged }: { refreshKey?: number; onXpChanged?: () => void }) {
  const quests = useQuests(refreshKey);
  const progress = usePmQuestProgress(refreshKey);
  const users = useQuestUsers(refreshKey);
  const error = quests.error ?? progress.error ?? users.error;
  const retry = () => {
    quests.reload();
    progress.reload();
    users.reload();
  };

  return (
    <>
      <CreateQuestCard onCreated={quests.reload} />
      <Card className="lg:col-span-2" title="Quest progress" description="Progress counts only after you verify it. You can verify your own users only.">
        {quests.data === undefined || progress.data === undefined || users.data === undefined ? (
          error ? <ErrorState message={error} onRetry={retry} /> : <Loading />
        ) : (
          <>
            {error && <ErrorState message={error} onRetry={retry} />}
            {quests.data.length === 0 ? (
              <EmptyState title="No quests yet" description="Create a weekly quest to start." />
            ) : (
              quests.data.map((q) => (
                <QuestProgress
                  key={q.id}
                  quest={q}
                  rows={rowsFor(q, users.data ?? [], progress.data ?? [])}
                  onChanged={(paid) => {
                    progress.reload();
                    if (paid) onXpChanged?.();
                  }}
                />
              ))
            )}
          </>
        )}
      </Card>
    </>
  );
}

type Row = { userId: string; name: string; managedByYou: boolean; progress?: PmQuestProgressView };

/**
 * A PM's own users always get a row (to record a count), and so does anyone, from any PM, who has progress. A user who
 * is archived is not in the user list: their row shows the User ID.
 */
function rowsFor(quest: QuestView, users: { userId: string; name: string; managedByYou: boolean }[], progress: PmQuestProgressView[]): Row[] {
  const byUser = new Map(progress.filter((p) => p.questId === quest.id).map((p) => [p.userId, p]));
  const rows: Row[] = users
    .filter((u) => u.managedByYou || byUser.has(u.userId))
    .map((u) => ({ userId: u.userId, name: u.name, managedByYou: u.managedByYou, progress: byUser.get(u.userId) }));
  const listed = new Set(rows.map((r) => r.userId));
  for (const p of byUser.values()) if (!listed.has(p.userId)) rows.push({ userId: p.userId, name: p.userId, managedByYou: p.managedByYou, progress: p });
  return rows;
}

function CreateQuestCard({ onCreated }: { onCreated: () => void }) {
  const toast = useToast();
  const week = weekStartOf(todayISO());
  const [form, setForm] = useState({ name: "", description: "", target: 3, reward: 20, startDate: week, endDate: addDays(week, 6) });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const result = await createQuest(form);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setError("");
    setForm({ ...form, name: "", description: "" });
    toast("Quest created.");
    onCreated();
  }

  return (
    <Card title="Create weekly quest">
      <div className="space-y-3">
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}
        <Field label="Name" htmlFor="qn">
          <Input id="qn" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Goal" htmlFor="qd">
          <Textarea id="qd" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target" htmlFor="qt">
            <Input id="qt" type="number" min={1} value={form.target} onChange={(e) => setForm({ ...form, target: Number(e.target.value) })} />
          </Field>
          <Field label="Reward (XP)" htmlFor="qr">
            <Input id="qr" type="number" min={0} value={form.reward} onChange={(e) => setForm({ ...form, reward: Number(e.target.value) })} />
          </Field>
          <Field label="Start" htmlFor="qs">
            <Input id="qs" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End" htmlFor="qe">
            <Input id="qe" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
        </div>
        <Button className="w-full" loading={busy} onClick={submit}>
          Create quest
        </Button>
      </div>
    </Card>
  );
}

function QuestProgress({ quest, rows, onChanged }: { quest: QuestView; rows: Row[]; onChanged: (paid: boolean) => void }) {
  return (
    <div className="mb-5">
      <p className="font-medium">
        {quest.name}{" "}
        <span className="text-sm font-normal text-muted">
          · target {quest.target} · +{quest.reward} XP · {formatDate(quest.startDate)} – {formatDate(quest.endDate)}
        </span>
      </p>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No users yet.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {rows.map((row) => (
            <ProgressRow key={row.userId} quest={quest} row={row} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ProgressRow({ quest, row, onChanged }: { quest: QuestView; row: Row; onChanged: (paid: boolean) => void }) {
  const toast = useToast();
  const [count, setCount] = useState(String(row.progress?.count ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    const result = await recordAndVerify(quest.id, row.userId, Number(count));
    setBusy(false);
    if (!result.ok || !result.data) return setError(result.ok ? "Something went wrong. Try again." : result.error);
    setError("");
    const outcome = result.data;
    if (outcome.paid) toast(`Verified: +${outcome.amount} XP paid to ${row.name}.`);
    else if (outcome.reason === "BELOW_TARGET") toast(`Recorded ${outcome.count} of ${outcome.target}: below the target, so no XP.`);
    else toast("Already paid: no more XP for this quest.");
    onChanged(outcome.paid);
  }

  return (
    <li className="flex flex-wrap items-center gap-3 text-sm">
      <span className="w-40">{row.name}</span>
      {row.managedByYou ? (
        <>
          <Input aria-label={`Count for ${row.name}`} type="number" min={0} className="w-20" value={count} onChange={(e) => setCount(e.target.value)} />
          <Button size="sm" variant="secondary" loading={busy} onClick={save}>
            Record and verify
          </Button>
        </>
      ) : (
        <span className="text-muted">
          {row.progress?.count ?? 0}/{quest.target} · managed by another PM
        </span>
      )}
      <span className="text-xs text-muted">{row.progress?.verifiedAt ? `verified ${formatDate(row.progress.verifiedAt)}` : "not verified"}</span>
      {error && (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      )}
    </li>
  );
}
