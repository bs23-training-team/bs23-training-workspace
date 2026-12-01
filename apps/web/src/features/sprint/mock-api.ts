"use client";

// The mock left over from the sprint module.
//
// The sprint screens (the trainee's Daily Sprint and the PM's team sheet) are connected to the
// API, so they no longer read or write the mock store. This file keeps the two functions that
// still belong to screens of **other** modules, which have no API for their sprint data yet:
//
// - `verifyTaskOwner` — the trainee profile page (E02) shows the sprint tasks of a user and
//   lets the PM record the owner's answer. The API has `POST /pm/sprint/tasks/:id/owner-reply`
//   (P7), but that route needs a task id from the API, and the profile page shows mock tasks.
//   When E02 connects its profile page, this function goes away with it.
// - `alertStaleOwnerApprovals` — the shell tells a PM about tasks whose owner has not replied
//   for a day. The API has the query but no route for it yet.
//
// Delete this file when the last of the two screens is connected (docs/web-api-integration.md).

import { type DB, type SprintTask, type TaskVerification } from "@/lib/mock/types";
import { Result, fail, ok, notify } from "@/lib/mock/core";
import { mutate, getDB } from "@/lib/mock/store";
import { nameOf, inScope, traineeOf } from "@/lib/mock/selectors";

/**
 * Stand-in for the owner's reply to the approval email (the real reply arrives through the
 * RND/SBU API).
 */
export function verifyTaskOwner(pmId: string, taskId: string, status: Exclude<TaskVerification, "PENDING">): Result {
  const task = getDB().sprintTasks.find((x) => x.id === taskId);
  if (!task || !task.ownerId) return fail("This task has no owner to approve it.");
  if (!inScope(getDB(), pmId, task.traineeUserId)) return fail("This user is not in your scope.");
  if (task.verification !== "PENDING") return fail("The owner has already replied about this task.");
  mutate((d) => {
    const x = d.sprintTasks.find((y) => y.id === taskId)!;
    const owner = d.taskOwners.find((o) => o.id === x.ownerId);
    x.verification = status;
    const approved = status === "VERIFIED";
    const t = traineeOf(d, x.traineeUserId);
    const link = "/pm/trainees/" + x.traineeUserId;
    notify(d, t?.pmId ?? pmId, "Sprint awaiting review", approved ? "Task approved by owner" : "Task declined by owner", `${owner?.name ?? "Owner"} ${approved ? "approved" : "declined"} "${x.title}" (${nameOf(d, x.traineeUserId)}).`, link);
    if (!approved) notify(d, x.traineeUserId, "Sprint awaiting review", "Task declined", `${owner?.name ?? "The owner"} declined "${x.title}". Check with them or update the task.`, "/trainee/daily-sprint");
  });
  return ok();
}

const DAY_MS = 24 * 60 * 60 * 1000;

const staleApproval = (t: SprintTask) => t.verification === "PENDING" && !!t.ownerRequestedAt && Date.now() - Date.parse(t.ownerRequestedAt) >= DAY_MS;

/**
 * Tells each PM once about tasks that are still awaiting an owner's approval after a day.
 */
export function alertStaleOwnerApprovals(): number {
  const pending = getDB().sprintTasks.filter((t) => staleApproval(t) && !t.pendingAlertSent);
  if (!pending.length) return 0;
  mutate((d) => {
    for (const x of d.sprintTasks.filter((t) => staleApproval(t) && !t.pendingAlertSent)) {
      x.pendingAlertSent = true;
      const t = traineeOf(d, x.traineeUserId);
      const owner = d.taskOwners.find((o) => o.id === x.ownerId);
      if (t) notify(d, t.pmId, "Sprint awaiting review", "Task approval still pending", `${owner?.name ?? "The owner"} has not replied about "${x.title}" (${nameOf(d, x.traineeUserId)}) for over a day.`, "/pm/trainees/" + x.traineeUserId);
    }
  });
  return pending.length;
}

/** The mock store, for the callers that still need to read the sprint rows. */
export type SprintMockDb = DB;
