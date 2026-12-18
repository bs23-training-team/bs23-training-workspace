"use client";

import { type Position, type AttendanceMode, type Resource } from "@/lib/mock/types";
import { Result, fail, nowIso, ok } from "@/lib/mock/core";
import { getDB, mutate } from "@/lib/mock/store";
import { uid, todayISO } from "@/lib/utils";


export interface TraineeInput {
  traineeId: string;
  name: string;
  email: string;
  tempPassword?: string;
  position: Position;
  attendanceMode: AttendanceMode;
  resource: Resource;
  onboardDate: string;
  /** Departure date (ISO). Empty is allowed only for a reactivated user whose date is not set yet. */
  periodEnd: string;
  teamIds: string[];
}

export function assessmentSettingsError(input: { skillAssessmentMinutes: number; skillAssessmentMarks: number }): string | null {
  if (!Number.isInteger(input.skillAssessmentMinutes) || input.skillAssessmentMinutes < 1 || input.skillAssessmentMinutes > 2_147_483_647) return "Skill assessment time must be a positive whole number of minutes.";
  if (!Number.isInteger(input.skillAssessmentMarks) || input.skillAssessmentMarks < 1 || input.skillAssessmentMarks > 1000) return "Skill assessment marks must be a whole number (1–1000).";
  return null;
}

/** Moves every active trainee whose period has ended to the Archive. Returns how many were archived. */
export function archiveExpiredTrainees(): number {
  const today = todayISO();
  // An empty periodEnd means no end date is set (reactivated user): never auto-archived.
  const expired = (t: { archivedAt?: string; periodEnd: string }) => !t.archivedAt && !!t.periodEnd && t.periodEnd <= today;
  if (!getDB().trainees.some(expired)) return 0;
  let n = 0;
  mutate((d) => {
    for (const t of d.trainees) {
      if (!expired(t)) continue;
      t.archivedAt = today;
      n++;
    }
    d.sessions = d.sessions.filter((s) => !d.trainees.some((t) => t.userId === s.userId && t.archivedAt));
  });
  return n;
}

export function saveFeedback(pmId: string, traineeUserId: string, text: string): Result {
  if (!text.trim()) return fail("Feedback cannot be empty.");
  mutate((d) => {
    const prev = d.feedback.filter((f) => f.traineeUserId === traineeUserId).sort((a, b) => b.version - a.version)[0];
    d.feedback.push({ id: uid("f"), traineeUserId, authorId: pmId, text: text.trim(), version: (prev?.version ?? 0) + 1, createdAt: nowIso() });
  });
  return ok();
}

export function retryEmail(id: string) {
  mutate((d) => {
    const e = d.emailDeliveries.find((x) => x.id === id)!;
    e.attempts += 1;
    e.status = d.integrations.find((i) => i.key === "EMAIL")?.status === "Connected" ? "ACCEPTED" : "FAILED";
  });
}
