"use client";

// Real API client for the engagement feature (E10). Types come from the contract; the routes are listed in
// apps/api/src/modules/engagement/README.md. A panel that is not connected yet still uses ./mock-api.
//
// - A read throws the shared client's ApiError (see ./hooks for the loading and error states).
// - A change returns a `Result`, like ./mock-api, so a panel shows the API's own message. The API checks every rule.

import type {
  CreateQuestRequest,
  CreateQuestResponse,
  KudosPage,
  PmGrowthSummaryPage,
  PmGrowthSummaryRow,
  PmKudosView,
  PmQuestProgressView,
  QuestPage,
  QuestProgressView,
  QuestView,
  SetQuestProgressResponse,
  VerifyQuestResponse,
} from "@bs23/contracts";
import { ApiError, request } from "@/lib/api-client";
import { fail, ok, type Result } from "@/lib/mock/core";

export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

function withQuery(path: string, params: Record<string, string | null | undefined>) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value) query.set(name, value);
  return query.size ? `${path}?${query}` : path;
}

/** Follows `nextCursor` to the last page (at most `maxPages`), for the lists a panel shows whole. */
async function allPages<P extends { nextCursor: string | null }, T>(
  read: (cursor: string | null) => Promise<P>,
  rows: (page: P) => T[],
  maxPages = 50,
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i++) {
    const page: P = await read(cursor);
    all.push(...rows(page));
    cursor = page.nextCursor;
    if (cursor === null) break;
  }
  return all;
}

async function change<T>(path: string, body: unknown): Promise<Result<T>> {
  try {
    return ok(await request<T>(path, { method: "POST", body }));
  } catch (e) {
    return fail(errorText(e));
  }
}

const id = encodeURIComponent;

// ---------- Quests ----------

const getQuestPage = (cursor: string | null) => request<QuestPage>(withQuery("/quests", { cursor }));

/** Every quest of the workspace, newest first. */
export const getQuests = (): Promise<QuestView[]> => allPages(getQuestPage, (page) => page.quests);

/** A user's own progress. */
export const getMyQuestProgress = () => request<QuestProgressView[]>("/me/quest-progress");

/** A PM reads the progress of every active user; `managedByYou` says whose it is to verify. */
export const getPmQuestProgress = () => request<PmQuestProgressView[]>("/pm/quest-progress");

/**
 * The users a PM can record progress for: every active user, with `managedByYou`. This reads the growth summary
 * of growth-core (E09), the same list its PM page uses.
 */
export const getQuestUsers = (): Promise<PmGrowthSummaryRow[]> =>
  allPages(
    (cursor) => request<PmGrowthSummaryPage>(withQuery("/pm/growth-summary", { cursor })),
    (page) => page.users,
  );

export const createQuest = (body: CreateQuestRequest) => change<CreateQuestResponse>("/pm/quests", body);

/**
 * Records a user's count and then verifies it: two calls of the API, in this order. The API pays the XP once, when the
 * verified count reaches the target. If the first call is refused, the second is not made.
 */
export async function recordAndVerify(questId: string, userId: string, count: number): Promise<Result<VerifyQuestResponse>> {
  const recorded = await change<SetQuestProgressResponse>(`/pm/quests/${id(questId)}/progress`, { userId, count });
  if (!recorded.ok) return fail(recorded.error);
  return change<VerifyQuestResponse>(`/pm/quests/${id(questId)}/verify`, { userId });
}

// ---------- Kudos (PM) ----------

/** The kudos a PM reads (newest first). `suspicious` is a PM's information and is never in a user's list. */
export const getPmKudos = (): Promise<PmKudosView[]> =>
  allPages(
    (cursor) => request<KudosPage<PmKudosView>>(withQuery("/kudos", { cursor })),
    (page) => page.kudos,
    10,
  );
