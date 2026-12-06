"use client";

// The E05 actions of a lesson inside the learning roadmap: "Mark as done" and the entry point to
// the quiz of the topic the lesson belongs to.
//
// ## Why this is a separate component
//
// The lesson *content* is E04's: the roadmap renders the markdown of the lesson, its references and
// the links to the neighbouring lessons. The *progress* of a lesson is E05's: only E05 knows which
// lessons a learner has done, and the API that records it (`POST /learning/lessons/:id/complete`)
// belongs to E05. So the screen that reads the lesson stays E04's, and E05 mounts its own controls
// next to it.
//
// ## What the API decides, and what this screen decides
//
// Nothing about the rules lives here. The API decides whether a lesson may be completed, whether
// the learner is assigned to the course, and how many attempts a quiz has left. This screen asks
// and shows the answer.
//
// ## The quiz is a topic quiz, not a lesson quiz
//
// The backend contract is topic-level: the quiz belongs to a module (`GET
// /learning/quiz/modules/:moduleId`), so the entry point on a lesson leads to the quiz of the
// *topic* the lesson belongs to. There is no lesson-level assessment API, and none is invented
// here. The lesson's `moduleId` is what points at it.

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ListChecks } from "lucide-react";
import { completeLesson } from "../api";
import { useLesson, useTopic, useTopicQuiz } from "../hooks";
import { QUIZZES_ENABLED } from "../feature-flags";
import { Alert, Badge, Button, Card, ProgressBar } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/**
 * "Mark as done" for one lesson.
 *
 * The state is the API's: the screen sends `POST /learning/lessons/:id/complete` and shows what
 * came back. A lesson that was already done is not sent again — the button is gone — and a
 * request in flight cannot be started twice, because the button is disabled while it runs.
 */
export function LearnerLessonDone({
  lessonId,
  completed,
  onChanged,
  compact = false,
}: {
  lessonId: string;
  /** A small button for use inside a list row. */
  compact?: boolean;
  /** Whether the learner has already completed this lesson, as the API reported it. */
  completed: boolean;
  /** Called after the API accepted the completion, so the screen can refresh. */
  onChanged?: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The API's own answer is the state. `justCompleted` only covers the moment between the API
  // accepting the completion and the re-read that brings the new answer back.
  const [justCompleted, setJustCompleted] = useState(false);
  const done = completed || justCompleted;

  const markDone = async () => {
    // A second click while the request is running must not send a second request.
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await completeLesson(lessonId, false);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setJustCompleted(true);
    toast(result.data!.completed ? "Lesson completed." : "This lesson was already completed.");
    onChanged?.();
  };

  return (
    <div className="space-y-3">
      {error && <Alert tone="red">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        {done ? (
          <Badge tone="green">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Completed
          </Badge>
        ) : (
          <Button size={compact ? "sm" : undefined} variant={compact ? "secondary" : undefined} loading={busy} onClick={() => void markDone()}>
            Mark as done
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * The entry point to the quiz of the topic this lesson belongs to.
 *
 * The quiz is the topic's, not the lesson's: the API publishes one question set per module. So the
 * button on a lesson leads to the quiz of its topic, on the route that already serves it.
 *
 * The entry point stays behind `NEXT_PUBLIC_E05_QUIZZES`, for the same reason the quizzes page
 * does: the quiz the API answers with is still E05's in-memory gateway, not E03's persistent
 * question sets and attempts. Until E03 exports that service, the quiz must not be offered as if
 * it were durable. See `apps/api/src/modules/learning/quiz/quiz-gateway.port.ts` for what E03 has
 * to provide.
 */
export function LearnerTopicQuizEntry({
  moduleId,
  moduleTitle,
}: {
  /** The module (topic) the lesson belongs to. */
  moduleId: string;
  /** The title of that module, shown on the card. */
  moduleTitle?: string;
}) {
  // The read is switched off with the flag: a screen that is not offered must not ask the API for
  // the quiz either, not even when the route is reached directly. `useTopicQuiz` takes the flag
  // as its `enabled` argument, so the request is never started while the flag is off.
  const quiz = useTopicQuiz(moduleId, QUIZZES_ENABLED);

  // The flag is off: the screen is not offered.
  if (!QUIZZES_ENABLED) return null;

  // A topic without a published quiz shows no button. While the read runs, nothing is shown yet:
  // a button that leads to a screen without a quiz is worse than a moment of nothing.
  if (quiz.loading) return null;
  if (!quiz.data?.quiz) return null;

  return (
    <Card
      title="Topic quiz"
      description={
        moduleTitle
          ? `Take the topic quiz: ${moduleTitle}. The quiz covers the whole topic, not only this lesson.`
          : "Take the topic quiz. The quiz covers the whole topic, not only this lesson."
      }
    >
      <Link
        href={`/trainee/quizzes/${moduleId}`}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
      >
        <ListChecks className="h-4 w-4" aria-hidden />
        Take the topic quiz
      </Link>
    </Card>
  );
}

/**
 * Everything E05 adds to one lesson of the learning roadmap: "Mark as done" and the entry point
 * to the quiz of its topic.
 *
 * The lesson is read through E05's own endpoint, because only that read knows whether the learner
 * has done the lesson: E04's lesson read carries the content, not the progress. The content itself
 * is left to the roadmap that already renders it — this component only adds the actions.
 */
export function LearnerLessonActions({
  courseId,
  lessonId,
  moduleTitle,
}: {
  courseId: string;
  lessonId: string;
  /** The title of the topic the lesson belongs to, shown on the quiz card. */
  moduleTitle?: string;
}) {
  const lesson = useLesson(courseId, lessonId);

  if (lesson.loading) return null;
  if (lesson.error) return <Alert tone="red">{lesson.error}</Alert>;
  if (!lesson.data) return null;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Your progress</h2>
        <div className="mt-3">
          <LearnerLessonDone lessonId={lesson.data.id} completed={lesson.data.completed} onChanged={lesson.reload} />
        </div>
      </div>

      <LearnerTopicQuizEntry moduleId={lesson.data.moduleId} moduleTitle={moduleTitle} />
    </div>
  );
}

/**
 * Everything E05 adds to one topic of the learning roadmap: the state of the topic and the entry
 * point to its quiz.
 *
 * The topic's own screen — its lessons and their recommended videos — is E04's. This is E05's part
 * of it: how far the learner has come through the topic, and where the quiz of the topic is.
 */
export function LearnerTopicActions({
  courseId,
  moduleId,
}: {
  courseId: string;
  /** The module (topic) of the course. */
  moduleId: string;
}) {
  const topic = useTopic(courseId, moduleId);

  if (topic.loading) return null;
  if (topic.error) return <Alert tone="red">{topic.error}</Alert>;
  if (!topic.data) return null;

  const lessons = topic.data.lessons;
  const done = lessons.filter((lesson) => lesson.completed).length;
  const pct = Math.round((done / Math.max(1, lessons.length)) * 100);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Your progress in this topic</h2>
        <p className="mt-1 text-xs text-muted">
          {done}/{lessons.length} lessons · {pct}%
        </p>
        <div className="mt-3">
          <ProgressBar value={pct} label="Topic progress" />
        </div>
      </div>

      <LearnerTopicQuizEntry moduleId={moduleId} moduleTitle={topic.data.title} />
    </div>
  );
}
