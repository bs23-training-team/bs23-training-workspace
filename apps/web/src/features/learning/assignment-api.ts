"use client";

// The API client for the assignment and quiz workflows of E05.
//
// The routes are the ones in apps/api/src/modules/learning: the PM routes live under
// /learning/assignments and /learning/quizzes, and the learner routes under /learning/my.
//
// - A read throws the shared client's ApiError (see ./hooks for the loading and error states).
// - A change returns a `Result`, like ./mock-api, so a screen shows the API's own message. The API
//   checks every rule: the web does not decide who may approve, publish or grade.
//
// The learner is never named in a request: the API takes it from the signed-in token, so the web
// sends no userId and no workspaceId.

import { ApiError, request } from "@/lib/api-client";
import { fail, ok, type Result } from "@/lib/mock/core";

export const errorText = (e: unknown) =>
  e instanceof ApiError ? e.message : "Something went wrong. Try again.";

// ---------- The shapes the API answers with ----------
//
// They are declared here rather than imported from the contract because the assignment and quiz
// shapes are not in @bs23/contracts yet: the contract carries the assignment DTOs, but not the
// PM view, the trainee view or the quiz batch. They are added when E11 approves the models.

/** One thing the learner is asked to hand in. */
export interface AssignmentDeliverable {
  title: string;
  description: string;
}

/** The rubric as the learner may read it: the criteria and their marks, not the answer key. */
export interface AssignmentRubric {
  totalMarks: number;
  criteria: { criterion: string; marks: number }[];
}

/** One hand-in of the learner. */
export interface AssignmentSubmission {
  id: string;
  version: number;
  status: string;
  submittedAt: string;
}

/** The final grade of the learner, when the PM has set one. */
export interface AssignmentEvaluation {
  pmScore: number | null;
  feedback: string | null;
  evaluatedAt: string;
}

/** An assignment as the learner reads it. */
export interface TraineeAssignment {
  id: string;
  lessonId: string;
  version: number;
  status: string;
  instructions: string;
  deliverables: AssignmentDeliverable[];
  outcome: string;
  dueDate: string | null;
  maxSubmissions: number;
  rubric: AssignmentRubric | null;
  submissions: AssignmentSubmission[];
  evaluation: AssignmentEvaluation | null;
}

/** One criterion of a rubric, as the PM reads it. */
export interface RubricCriterion {
  criterion: string;
  description: string;
  marks: number;
  weight: number;
}

/** An assignment as the PM reads it. */
export interface PmAssignment {
  id: string;
  workspaceId: string;
  lessonId: string;
  version: number;
  status: string;
  instructions: string;
  deliverables: AssignmentDeliverable[];
  outcome: string;
  dueDate: string | null;
  maxSubmissions: number;
  contentHash: string | null;
  rubricId: string;
  approvedById: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  rejectedReason: string | null;
  createdAt: string;
  updatedAt: string;
  rubric: {
    id: string;
    assignmentId: string;
    version: number;
    criteria: RubricCriterion[];
    totalMarks: number;
  } | null;
  submissionCount: number;
}

/** The progress of the learner over every assignment. */
export interface AssignmentProgress {
  totals: { assigned: number; submitted: number; graded: number };
  assignments: {
    assignmentId: string;
    lessonId: string;
    status: string;
    submitted: boolean;
    graded: boolean;
    grade: number | null;
    feedback: string | null;
  }[];
}

/** One option of a quiz question, without saying which one is correct. */
export interface QuizQuestionView {
  id: string;
  type: string;
  text: string;
  options: { id: string; text: string }[];
}

/** The quiz of a topic, as the learner reads it. */
export interface TopicQuiz {
  quiz: {
    questionSetId: string;
    title: string;
    moduleId: string;
    durationMin: number;
    attemptLimit: number;
    questions: QuizQuestionView[];
  } | null;
  attempts: {
    id: string;
    questionSetId: string;
    attemptNo: number;
    status: string;
    finalScore: number | null;
    isFinalised: boolean;
    startedAt: string;
    submittedAt: string | null;
  }[];
}

/** One option of a generated question, as the PM reads it. */
export interface GeneratedOption {
  label: string;
  text: string;
  isCorrect: boolean;
}

/** One generated question, as the PM reads it. */
export interface GeneratedQuestion {
  position: number;
  category: "THEORETICAL" | "ANALYTICAL";
  text: string;
  options: GeneratedOption[];
  correctLabel: string;
  marks: number;
  explanation: string;
}

/** The outcome of a quiz generation, as the PM reads it. */
export interface QuizGenerationOutcome {
  status: string;
  questions: GeneratedQuestion[];
  totalCount: number;
  theoreticalCount: number;
  analyticalCount: number;
  totalMarks: number;
  provider: string;
  model: string;
  promptVersion: string;
  jobVersion: string;
  planVersion: string;
  contentHash: string;
  receipt: {
    questionSetId: string;
    contentVersion: string;
    questionCount: number;
    createdAt: string;
  };
  /** The request E05 made of E03, as the API answered it back. */
  request: {
    lessonId: string;
    courseId: string;
    moduleId: string;
    title: string;
    type: string;
    source: string;
    durationMin: number;
    attemptLimit: number;
    contentVersion: string;
    questions: {
      category: string;
      text: string;
      options: { label: string; text: string; isCorrect: boolean }[];
      correctOption: string;
      marks: number;
      explanation: string;
    }[];
  };
}

// ---------- The learner reads ----------

/** Every assignment the learner may answer. */
export function getMyAssignments(): Promise<TraineeAssignment[]> {
  return request<TraineeAssignment[]>("/learning/my/assignments");
}

/** One assignment the learner may answer. */
export function getMyAssignment(assignmentId: string): Promise<TraineeAssignment> {
  return request<TraineeAssignment>(`/learning/my/assignments/${encodeURIComponent(assignmentId)}`);
}

/** The progress of the learner over every assignment. */
export function getAssignmentProgress(): Promise<AssignmentProgress> {
  return request<AssignmentProgress>("/learning/progress/assignments");
}

/** The quiz of a topic, with the learner's attempts of it. */
export function getTopicQuiz(moduleId: string): Promise<TopicQuiz> {
  return request<TopicQuiz>(`/learning/quiz/modules/${encodeURIComponent(moduleId)}`);
}

// ---------- The learner writes ----------

/** Hand in an answer to an assignment. */
export function submitAssignment(
  assignmentId: string,
  body: string,
): Promise<Result<{ id: string; status: string; version: number }>> {
  return request<{ id: string; status: string; version: number }>(
    `/learning/my/assignments/${encodeURIComponent(assignmentId)}/submissions`,
    { method: "POST", body: { body } },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Start an attempt of the quiz of a topic. */
export function startQuizAttempt(moduleId: string): Promise<Result<{ id: string; attemptNo: number }>> {
  return request<{ id: string; attemptNo: number }>(
    `/learning/quiz/modules/${encodeURIComponent(moduleId)}/attempts`,
    { method: "POST" },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Hand in the answers of an attempt. */
export function submitQuizAttempt(
  attemptId: string,
  answers: { questionId: string; selectedOptionId?: string }[],
): Promise<Result<{ id: string; status: string; finalScore: number | null }>> {
  return request<{ id: string; status: string; finalScore: number | null }>(
    `/learning/quiz/attempts/${encodeURIComponent(attemptId)}/submit`,
    { method: "POST", body: { answers } },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

// ---------- The PM reads ----------

/** Every assignment of the workspace. */
export function getAssignments(filter?: {
  lessonId?: string;
  status?: string;
}): Promise<PmAssignment[]> {
  const query = new URLSearchParams();
  if (filter?.lessonId) query.set("lessonId", filter.lessonId);
  if (filter?.status) query.set("status", filter.status);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<PmAssignment[]>(`/learning/assignments${suffix}`);
}

/** One assignment of the workspace, with its rubric. */
export function getAssignment(assignmentId: string): Promise<PmAssignment> {
  return request<PmAssignment>(`/learning/assignments/${encodeURIComponent(assignmentId)}`);
}

// ---------- The PM writes ----------

/** Create a draft assignment for a lesson. */
export function createAssignment(input: {
  lessonId: string;
  dueDate?: string;
  maxSubmissions?: number;
}): Promise<Result<PmAssignment>> {
  return request<PmAssignment>("/learning/assignments", { method: "POST", body: input })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/**
 * Generate the content of an assignment and send it for review.
 *
 * The lesson content is not sent: the API reads the lesson itself, through E04's authorized
 * lesson-content read path.
 */
export function generateAssignment(
  assignmentId: string,
  sourceEventId?: string,
): Promise<Result<PmAssignment>> {
  return request<PmAssignment>(
    `/learning/assignments/${encodeURIComponent(assignmentId)}/generate`,
    { method: "POST", body: sourceEventId ? { sourceEventId } : {} },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Approve an assignment that is waiting for a review. */
export function approveAssignment(assignmentId: string): Promise<Result<PmAssignment>> {
  return request<PmAssignment>(`/learning/assignments/${encodeURIComponent(assignmentId)}/approve`, {
    method: "POST",
  })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Reject an assignment that is waiting for a review. */
export function rejectAssignment(
  assignmentId: string,
  reason: string,
): Promise<Result<PmAssignment>> {
  return request<PmAssignment>(`/learning/assignments/${encodeURIComponent(assignmentId)}/reject`, {
    method: "POST",
    body: { reason },
  })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Ask for a new version of an assignment. */
export function requestAssignmentRevision(assignmentId: string): Promise<Result<PmAssignment>> {
  return request<PmAssignment>(`/learning/assignments/${encodeURIComponent(assignmentId)}/revision`, {
    method: "POST",
  })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Publish an approved assignment to the learners. */
export function publishAssignment(assignmentId: string): Promise<Result<PmAssignment>> {
  return request<PmAssignment>(`/learning/assignments/${encodeURIComponent(assignmentId)}/publish`, {
    method: "POST",
  })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Mark a submission with the AI's opinion of the grade. */
export function evaluateSubmission(submissionId: string): Promise<Result<{ id: string; aiScore: number | null }>> {
  return request<{ id: string; aiScore: number | null }>(
    `/learning/submissions/${encodeURIComponent(submissionId)}/evaluate`,
    { method: "POST" },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/** Set the PM's final mark of a submission. */
export function gradeSubmission(
  submissionId: string,
  input: { pmScore: number; pmComment?: string; feedback?: string },
): Promise<Result<{ id: string; pmScore: number | null; isFinal: boolean }>> {
  return request<{ id: string; pmScore: number | null; isFinal: boolean }>(
    `/learning/submissions/${encodeURIComponent(submissionId)}/grade`,
    { method: "POST", body: input },
  )
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}

/**
 * Generate a quiz for a lesson.
 *
 * The batch is 15 questions: 8 theoretical and 7 analytical, four options A to D, one correct
 * answer each, one mark each, with an explanation. The API rejects the whole batch when any
 * check fails, so this either returns a full batch or fails.
 */
export function generateQuiz(input: {
  lessonId: string;
  moduleId?: string;
  courseId?: string;
  title?: string;
}): Promise<Result<QuizGenerationOutcome>> {
  return request<QuizGenerationOutcome>("/learning/quizzes/generate", { method: "POST", body: input })
    .then((data) => ok(data))
    .catch((e: unknown) => fail(errorText(e)));
}
