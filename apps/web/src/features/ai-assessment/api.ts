"use client";

// Final Assessment. PM side: the AI suggests questions on a user's work (nothing is saved), the PM gives the kept ones to the user,
// and later reads the list and the report. User side: the assessment the PM gave, taken with a timer and proctoring.
// The API decides what each side may see (the user never gets the right options). See docs/web-api-integration.md.

import type {
  AiAssessmentQuestionsResponse,
  AiAssessmentStart,
  AssignFinalAssessmentRequest,
  FinalAssessmentSavedAnswer,
  PmFinalAssessmentDetail,
  PmFinalAssessmentItem,
  RecordFinalAssessmentEventRequest,
  UserFinalAssessmentItem,
  UserFinalAssessmentView,
} from "@bs23/contracts";
import { request } from "@/lib/api-client";

const id = (v: string) => encodeURIComponent(v);

// ---- PM
export const suggestQuestions = (input: AiAssessmentStart) =>
  request<AiAssessmentQuestionsResponse>("/pm/ai-assessment/questions", { method: "POST", body: input });
export const assignAssessment = (input: AssignFinalAssessmentRequest) =>
  request<PmFinalAssessmentItem>("/pm/ai-assessment/assessments", { method: "POST", body: input });
export const listAssessments = () => request<PmFinalAssessmentItem[]>("/pm/ai-assessment/assessments");
export const getAssessment = (assessmentId: string) => request<PmFinalAssessmentDetail>(`/pm/ai-assessment/assessments/${id(assessmentId)}`);
export const regradeAssessment = (assessmentId: string) =>
  request<PmFinalAssessmentDetail>(`/pm/ai-assessment/assessments/${id(assessmentId)}/report`, { method: "POST" });
export const closeAssessment = (assessmentId: string) =>
  request<PmFinalAssessmentDetail>(`/pm/ai-assessment/assessments/${id(assessmentId)}/close`, { method: "POST" });
export const cancelAssessment = (assessmentId: string) =>
  request<void>(`/pm/ai-assessment/assessments/${id(assessmentId)}`, { method: "DELETE" });

// ---- user
export const listMyAssessments = () => request<UserFinalAssessmentItem[]>("/me/final-assessments");
export const getMyAssessment = (assessmentId: string) => request<UserFinalAssessmentView>(`/me/final-assessments/${id(assessmentId)}`);
export const startMyAssessment = (assessmentId: string) =>
  request<UserFinalAssessmentView>(`/me/final-assessments/${id(assessmentId)}/start`, { method: "POST" });
export const saveMyAnswers = (assessmentId: string, answers: FinalAssessmentSavedAnswer[]) =>
  request<UserFinalAssessmentView>(`/me/final-assessments/${id(assessmentId)}/answers`, { method: "PUT", body: { answers } });
export const recordMyEvent = (assessmentId: string, event: RecordFinalAssessmentEventRequest) =>
  request<void>(`/me/final-assessments/${id(assessmentId)}/events`, { method: "POST", body: event });
export const submitMyAssessment = (assessmentId: string) =>
  request<UserFinalAssessmentView>(`/me/final-assessments/${id(assessmentId)}/submit`, { method: "POST" });
