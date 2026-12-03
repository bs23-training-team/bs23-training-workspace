"use client";

// Read-only calls behind the Skills, Learning and Sprint parts of one user's profile (PM side). Each route is owned by another
// module (E03 assessment, E05 learning, E06 sprint); the API decides what a PM may read, this file only asks.
// Every PM of the workspace may read every user (docs/architecture.md section 4.3).

import type { LearnerRoadmap, SprintBoardView, SprintHistoryView, SprintSummaryView } from "@bs23/contracts";
import { request } from "@/lib/api-client";

/** One skill result of the first-login Skill Assessment. */
export interface SkillResultItem {
  skillId: string;
  name: string;
  status: "STRONG" | "DEVELOPING" | "NEEDS_REVISION" | "NOT_ASSESSED";
  total: number;
  correct: number;
  skipped: number;
  marksAwarded: number;
  marksPossible: number;
  percentage: number | null;
}

/** One line of the saved skill analysis: a skill result and the comment written for it. */
export type SkillAnalysisItem = SkillResultItem & { comment: string };

/** A course suggested to the user after the Skill Assessment. */
export interface CourseSuggestion {
  id: string;
  courseId: string | null;
  title: string;
  skill: string | null;
  reason: string;
  priority: "HIGH" | "MEDIUM" | "LOW" | string;
  status: string;
}

/** Answer of GET /assessment/users/:userId/skill-profile. */
export interface UserSkillProfile {
  user: { userId: string; name: string };
  /** The courses suggested to the user (also when the assessment is not finished). */
  recommendations: CourseSuggestion[];
  /** null when the user has not started the first-login Skill Assessment. */
  assessment: {
    id: string;
    version: number;
    status: string;
    level: string | null;
    submittedAt: string | null;
    /** What the user filled in: q1 experience, q2 interests, q3 roles, q4 skills. */
    intake: { q1?: string; q2?: string[]; q3?: string[]; q4?: string[] } | null;
    selectedSkills: string[];
    results: { marksObtained: number; totalMarks: number; skills: SkillResultItem[] } | null;
    analysis: { strengths: SkillAnalysisItem[]; practice: SkillAnalysisItem[]; notAssessed: SkillAnalysisItem[] } | null;
    analysedAt: string | null;
  } | null;
}

/** The assignment results of one user (E05 progress). */
export interface UserAssignmentProgress {
  assignments: {
    assignmentId: string;
    lessonId: string;
    version: number;
    status: string;
    dueDate: string | null;
    submitted: boolean;
    submissionStatus: "SUBMITTED" | "UNDER_REVIEW" | "GRADED" | "RETURNED" | null;
    submissionVersion: number | null;
    grade: number | null;
    feedback: string | null;
    gradedAt: string | null;
  }[];
  totals: { assigned: number; submitted: number; graded: number; gradedPct: number };
}

const id = (userId: string) => encodeURIComponent(userId);

export const getUserSkillProfile = (userId: string) => request<UserSkillProfile>(`/assessment/users/${id(userId)}/skill-profile`);
export const getUserRoadmap = (userId: string) => request<LearnerRoadmap>(`/learning/users/${id(userId)}/roadmap`);
export const getUserAssignmentProgress = (userId: string) => request<UserAssignmentProgress>(`/learning/users/${id(userId)}/progress`);
export const getUserSprintSummary = (userId: string) => request<SprintSummaryView>(`/pm/sprint/users/${id(userId)}/summary`);
export const getUserSprintHistory = (userId: string, limit = 14) => request<SprintHistoryView>(`/pm/sprint/users/${id(userId)}/history?limit=${limit}`);
export const getUserSprintBoard = (userId: string, date: string) => request<SprintBoardView>(`/pm/sprint/users/${id(userId)}/board?date=${encodeURIComponent(date)}`);
