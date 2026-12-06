"use client";

// Reads for the engagement panels, with the three states a panel shows: loading, error, data.
// A panel reloads when its `refreshKey` changes (the page bumps it after an XP decision) or when it calls `reload()`.

import { useCallback, useEffect, useState } from "react";
import type { LeaderboardWindow } from "@bs23/contracts";
import {
  errorText,
  getKudosLimits,
  getLeaderboard,
  getLeaderboardPreference,
  getMyKudos,
  getMyQuestProgress,
  getMyStanding,
  getMyUserId,
  getPeers,
  getPmKudos,
  getPmQuestProgress,
  getQuests,
  getQuestUsers,
} from "./api";

export type Loaded<T> = {
  /** The last answer. It stays while a reload is running, and when a reload fails. */
  data: T | undefined;
  /** The API's message when the latest read failed. */
  error: string | null;
  loading: boolean;
  reload: () => void;
};

/** `read` must be the same function on every render (a function declared outside the component). */
function useRead<T>(read: () => Promise<T>, refreshKey = 0): Loaded<T> {
  const [version, setVersion] = useState(0);
  const [answer, setAnswer] = useState<{ key: string; data?: T; error: string | null }>({ key: "", error: null });
  const key = `${version}:${refreshKey}`;

  useEffect(() => {
    let outdated = false; // a newer read, or leaving the page, wins over this answer
    read().then(
      (data) => {
        if (!outdated) setAnswer({ key, data, error: null });
      },
      (e: unknown) => {
        if (!outdated) setAnswer((last) => ({ key, data: last.data, error: errorText(e) }));
      },
    );
    return () => {
      outdated = true;
    };
  }, [read, key]);

  // Next.js keeps a visited page with its state and shows it again, perhaps to another account: forget the answer
  // when the page is left.
  useEffect(() => () => setAnswer({ key: "", error: null }), []);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const loading = answer.key !== key;
  return { data: answer.data, error: loading ? null : answer.error, loading, reload };
}

export const useQuests = (refreshKey?: number) => useRead(getQuests, refreshKey);

export const useMyQuestProgress = (refreshKey?: number) => useRead(getMyQuestProgress, refreshKey);

export const usePmQuestProgress = (refreshKey?: number) => useRead(getPmQuestProgress, refreshKey);

export const useQuestUsers = (refreshKey?: number) => useRead(getQuestUsers, refreshKey);

export const usePmKudos = (refreshKey?: number) => useRead(getPmKudos, refreshKey);

export const useKudosLimits = (refreshKey?: number) => useRead(getKudosLimits, refreshKey);

export const useMyKudos = (refreshKey?: number) => useRead(getMyKudos, refreshKey);

export const usePeers = (refreshKey?: number) => useRead(getPeers, refreshKey);

export const useMyUserId = () => useRead(getMyUserId);

export const useMyStanding = () => useRead(getMyStanding);

export function useLeaderboard(window: LeaderboardWindow, refreshKey?: number) {
  const read = useCallback(() => getLeaderboard(window), [window]);
  return useRead(read, refreshKey);
}

export const useLeaderboardPreference = (refreshKey?: number) => useRead(getLeaderboardPreference, refreshKey);
