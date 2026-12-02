"use client";

// The learner screens of the assignment and quiz workflow.
//
// The shapes are the API's own views, so the screen shows exactly what the API answered. No
// business rule lives here: the API decides what a learner may answer and what a learner may
// read, and the screen shows the answer.

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, ClipboardList, FileText, Trophy } from "lucide-react";
import { submitAssignment, type TraineeAssignment } from "../assignment-api";
import { Alert, Badge, Button, Card, EmptyState, ProgressBar, Textarea } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/** The status of an assignment, as the learner may read it. */
const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  GENERATING: "Being prepared",
  PENDING_REVIEW: "Being reviewed",
  APPROVED: "Ready",
  REJECTED: "Not approved",
  REVISION_REQUESTED: "Being rewritten",
  VALIDATION_FAILED: "Could not be prepared",
  FAILED: "Could not be prepared",
};

const statusTone = (status: string) => (status === "APPROVED" ? "green" : status === "FAILED" ? "red" : "gray");

/** The link back to the roadmap, shown on every learner screen. */
export function LearnerAssignmentBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
      <ArrowLeft className="h-4 w-4" aria-hidden /> {label}
    </Link>
  );
}

/**
 * Every assignment the learner may answer.
 *
 * Only a published assignment is listed, because that is what the API returns: a draft, an
 * assignment waiting for a review and a rejected assignment are not the learner's to read.
 */
export function LearnerAssignmentList({
  assignments,
  onChanged,
}: {
  assignments: TraineeAssignment[];
  onChanged: () => void;
}) {
  if (!assignments.length) {
    return (
      <EmptyState
        title="No assignments yet"
        description="Assignments appear here once your PM publishes them. Each one is set from a lesson of your course."
      />
    );
  }

  return (
    <div className="space-y-4">
      {assignments.map((assignment) => {
        const graded = assignment.evaluation?.pmScore != null;
        return (
          <Card key={assignment.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{assignment.outcome || "Assignment"}</h2>
                <p className="mt-1 text-sm text-muted">Version {assignment.version}</p>
              </div>
              <div className="flex items-center gap-2">
                {graded && (
                  <Badge tone="green">
                    <Trophy className="mr-1 h-3 w-3" aria-hidden />
                    {assignment.evaluation?.pmScore}/{assignment.rubric?.totalMarks ?? "?"}
                  </Badge>
                )}
                <Badge tone={statusTone(assignment.status)}>{STATUS_LABEL[assignment.status] ?? assignment.status}</Badge>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href={`/trainee/assignments/${assignment.id}`}
                className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                {assignment.submissions.length ? "Open assignment" : "Start assignment"}
              </Link>
              <span className="text-xs text-muted">
                {assignment.submissions.length}/{assignment.maxSubmissions} handed in
                {assignment.dueDate ? ` · due ${assignment.dueDate}` : ""}
              </span>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * One assignment, with the answer the learner hands in.
 *
 * The submission limit is the API's rule: the button is disabled once the limit is reached, and
 * the API refuses an answer beyond it as well.
 */
export function LearnerAssignmentView({
  assignment,
  onChanged,
}: {
  assignment: TraineeAssignment;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const used = assignment.submissions.length;
  const exhausted = used >= assignment.maxSubmissions;
  const graded = assignment.evaluation?.pmScore != null;

  const send = async () => {
    setBusy(true);
    setError("");
    const result = await submitAssignment(assignment.id, body);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast("Answer handed in.");
    setBody("");
    onChanged();
  };

  return (
    <div className="mx-auto max-w-3xl">
      <LearnerAssignmentBackLink href="/trainee/assignments" label="My assignments" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{assignment.outcome || "Assignment"}</h1>
          <p className="mt-1 text-xs text-muted">Version {assignment.version}</p>
        </div>
        <Badge tone={statusTone(assignment.status)}>{STATUS_LABEL[assignment.status] ?? assignment.status}</Badge>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="red">{error}</Alert>
        </div>
      )}

      {graded && (
        <div className="mt-4">
          <Alert tone="green" title="Your mark">
            You scored {assignment.evaluation?.pmScore} out of {assignment.rubric?.totalMarks}.
            {assignment.evaluation?.feedback ? ` ${assignment.evaluation.feedback}` : ""}
          </Alert>
        </div>
      )}

      <div className="mt-6 space-y-5">
        <Card title="What to do">
          <p className="whitespace-pre-wrap text-sm">{assignment.instructions}</p>
        </Card>

        {assignment.deliverables.length > 0 && (
          <Card title="What to hand in">
            <ul className="space-y-3">
              {assignment.deliverables.map((deliverable) => (
                <li key={deliverable.title} className="flex gap-2">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{deliverable.title}</p>
                    <p className="text-sm text-muted">{deliverable.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {assignment.rubric && (
          <Card title="How your answer is marked" description={`Out of ${assignment.rubric.totalMarks} marks`}>
            <ul className="space-y-1 text-sm">
              {assignment.rubric.criteria.map((criterion) => (
                <li key={criterion.criterion} className="flex justify-between gap-3">
                  <span>{criterion.criterion}</span>
                  <span className="shrink-0 text-muted">{criterion.marks} marks</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title="Your answer">
          {exhausted ? (
            <p className="text-sm text-muted">
              You have handed in {used} {used === 1 ? "answer" : "answers"}, which is the limit for this
              assignment.
            </p>
          ) : (
            <>
              <Textarea
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your answer here."
                aria-label="Your answer"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-muted">
                  {used}/{assignment.maxSubmissions} handed in
                </p>
                <Button loading={busy} disabled={!body.trim()} onClick={send}>
                  Hand in answer
                </Button>
              </div>
            </>
          )}
        </Card>

        {assignment.submissions.length > 0 && (
          <Card title="Your hand-ins">
            <ul className="divide-y divide-line">
              {assignment.submissions.map((submission) => (
                <li key={submission.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-2">
                    {submission.status === "GRADED" && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />}
                    Attempt {submission.version}
                  </span>
                  <span className="text-xs text-muted">
                    {submission.status} · {new Date(submission.submittedAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

/** The progress of the learner over every assignment. */
export function LearnerAssignmentProgress({
  progress,
}: {
  progress: {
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
  };
}) {
  const { assigned, submitted, graded } = progress.totals;
  const pct = assigned ? Math.round((graded / assigned) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Assigned">
          <p className="text-2xl font-semibold">{assigned}</p>
        </Card>
        <Card title="Handed in">
          <p className="text-2xl font-semibold">{submitted}</p>
        </Card>
        <Card title="Graded">
          <p className="text-2xl font-semibold">{graded}</p>
        </Card>
      </div>

      {assigned > 0 && (
        <Card title="Graded progress">
          <ProgressBar value={pct} tone="green" label="Assignments graded" />
        </Card>
      )}

      {progress.assignments.length === 0 ? (
        <EmptyState title="No assignments yet" description="Assignments appear here once your PM publishes them." />
      ) : (
        <Card title="Your assignments">
          <ul className="divide-y divide-line">
            {progress.assignments.map((assignment) => (
              <li key={assignment.assignmentId} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-muted" aria-hidden />
                  <div>
                    <Link
                      href={`/trainee/assignments/${assignment.assignmentId}`}
                      className="text-sm font-medium hover:text-brand-700"
                    >
                      Lesson {assignment.lessonId}
                    </Link>
                    {assignment.feedback && <p className="text-xs text-muted">{assignment.feedback}</p>}
                  </div>
                </div>
                {assignment.grade != null ? (
                  <Badge tone="green">{assignment.grade}</Badge>
                ) : (
                  <Badge tone={assignment.submitted ? "blue" : "gray"}>
                    {assignment.submitted ? "Awaiting mark" : "Not handed in"}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
