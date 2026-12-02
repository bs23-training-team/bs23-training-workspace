"use client";

// The PM screens of the assignment and quiz workflows.
//
// The PM creates a draft, sends it for generation, reviews what came back, and publishes it.
// Every one of those steps is a decision the API makes: the screen asks and shows the answer.

import { useState } from "react";
import { CircleCheck, FileQuestion, ListChecks, Sparkles } from "lucide-react";
import {
  approveAssignment,
  generateAssignment,
  generateQuiz,
  publishAssignment,
  rejectAssignment,
  requestAssignmentRevision,
  type GeneratedQuestion,
  type PmAssignment,
  type QuizGenerationOutcome,
} from "../assignment-api";
import { Alert, Badge, Button, Card, EmptyState, Input } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/** The status of an assignment, as the PM reads it. */
const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  GENERATING: "Being generated",
  PENDING_REVIEW: "Waiting for review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REVISION_REQUESTED: "Rewrite asked for",
  VALIDATION_FAILED: "Generation rejected",
  FAILED: "Generation failed",
};

const statusTone = (status: string) => {
  if (status === "APPROVED" || status === "PUBLISHED") return "green";
  if (status === "FAILED" || status === "VALIDATION_FAILED" || status === "REJECTED") return "red";
  if (status === "PENDING_REVIEW" || status === "GENERATING") return "blue";
  return "gray";
};

/**
 * Every assignment of the workspace, with the actions the current status allows.
 *
 * The buttons follow the API's lifecycle: a draft can be generated, a draft waiting for review
 * can be approved, rejected or sent back, and an approved assignment can be published. The screen
 * does not add a transition the API does not have.
 */
export function PmAssignmentList({
  assignments,
  onChanged,
}: {
  assignments: PmAssignment[];
  onChanged: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (id: string, action: string, call: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(id);
    setError("");
    const result = await call();
    setBusy("");
    if (!result.ok) return setError(result.error ?? "The action failed.");
    toast(action);
    onChanged();
  };

  if (!assignments.length) {
    return (
      <EmptyState
        title="No assignments yet"
        description="Create a draft for a lesson, then send it for generation. The content is written from the lesson itself."
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div>
          <Alert tone="red">{error}</Alert>
        </div>
      )}

      {assignments.map((assignment) => (
        <Card key={assignment.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {assignment.outcome || `Lesson ${assignment.lessonId}`}
              </h2>
              <p className="mt-1 text-xs text-muted">
                Lesson {assignment.lessonId} · version {assignment.version} ·{" "}
                {assignment.submissionCount} hand-ins
              </p>
              {assignment.rejectedReason && (
                <p className="mt-1 text-xs text-red-600">Rejected: {assignment.rejectedReason}</p>
              )}
            </div>
            <Badge tone={statusTone(assignment.status)}>
              {STATUS_LABEL[assignment.status] ?? assignment.status}
            </Badge>
          </div>

          {assignment.rubric && (
            <div className="mt-3 text-xs text-muted">
              Rubric: {assignment.rubric.totalMarks} marks across{" "}
              {assignment.rubric.criteria.length} criteria
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {(assignment.status === "DRAFT" || assignment.status === "REVISION_REQUESTED") && (
              <Button
                size="sm"
                loading={busy === assignment.id}
                onClick={() =>
                  run(assignment.id, "Sent for generation.", () =>
                    generateAssignment(assignment.id),
                  )
                }
              >
                <Sparkles className="mr-1 h-3.5 w-3.5" aria-hidden />
                Generate content
              </Button>
            )}

            {assignment.status === "PENDING_REVIEW" && (
              <>
                <Button
                  size="sm"
                  loading={busy === assignment.id}
                  onClick={() =>
                    run(assignment.id, "Approved.", () => approveAssignment(assignment.id))
                  }
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === assignment.id}
                  onClick={() => {
                    const reason = window.prompt("Why is this assignment rejected?");
                    if (!reason) return;
                    return run(assignment.id, "Rejected.", () =>
                      rejectAssignment(assignment.id, reason),
                    );
                  }}
                >
                  Reject
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={busy === assignment.id}
                  onClick={() =>
                    run(assignment.id, "A rewrite was asked for.", () =>
                      requestAssignmentRevision(assignment.id),
                    )
                  }
                >
                  Ask for a rewrite
                </Button>
              </>
            )}

            {assignment.status === "APPROVED" && !assignment.publishedAt && (
              <Button
                size="sm"
                loading={busy === assignment.id}
                onClick={() =>
                  run(assignment.id, "Published.", () => publishAssignment(assignment.id))
                }
              >
                Publish
              </Button>
            )}

            {assignment.publishedAt && (
              <span className="text-xs text-muted">
                Published {new Date(assignment.publishedAt).toLocaleString()}
              </span>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * The quiz generator.
 *
 * The batch is 15 questions: 8 theoretical and 7 analytical, four options A to D, one correct
 * answer each, one mark each, with an explanation. A batch that fails any check is rejected
 * entirely, so what is shown is always a whole batch.
 */
export function PmQuizGenerator({ lessonId, moduleId }: { lessonId: string; moduleId?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<QuizGenerationOutcome | null>(null);

  const generate = async () => {
    setBusy(true);
    setError("");
    setOutcome(null);
    const result = await generateQuiz({ lessonId, moduleId });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setOutcome(result.data!);
    // "Offered", not "generated": the batch is held in memory and is not stored, so it is not a
    // quiz that exists until E03 creates a question set from it.
    toast("Quiz offered.");
  };

  return (
    <div className="space-y-5">
      {error && (
        <div>
          <Alert tone="red" title="The quiz was not generated">
            {error}
          </Alert>
        </div>
      )}

      <Card
        title="Generate a quiz"
        description="Fifteen questions from the lesson: eight theoretical and seven analytical, four options each, one mark each."
        action={
          <Button size="sm" loading={busy} onClick={generate}>
            <Sparkles className="mr-1 h-3.5 w-3.5" aria-hidden />
            Generate
          </Button>
        }
      >
        <p className="text-sm text-muted">Lesson {lessonId}</p>
      </Card>

      {outcome && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Card title="Questions">
              <p className="text-2xl font-semibold">{outcome.totalCount}</p>
            </Card>
            <Card title="Theoretical">
              <p className="text-2xl font-semibold">{outcome.theoreticalCount}</p>
            </Card>
            <Card title="Analytical">
              <p className="text-2xl font-semibold">{outcome.analyticalCount}</p>
            </Card>
            <Card title="Marks">
              <p className="text-2xl font-semibold">{outcome.totalMarks}</p>
            </Card>
          </div>

          <Card
            title="The request to E03"
            description="E05 offers the batch to E03 as a request. E03 creates the question set."
          >
            <p className="mb-3 text-sm text-muted">
              This batch is held in memory only. It is not stored, and it is not a quiz a trainee
              can take until E03 has created a question set from it.
            </p>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Question set</dt>
                <dd className="font-medium">{outcome.receipt.questionSetId}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Content version</dt>
                <dd className="font-mono text-xs">{outcome.receipt.contentVersion}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Source</dt>
                <dd className="font-medium">{outcome.request.source}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Prompt</dt>
                <dd className="font-medium">
                  {outcome.promptVersion} · {outcome.planVersion}
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="The questions">
            <ol className="space-y-4">
              {outcome.questions.map((question) => (
                <PmQuestion key={question.position} question={question} />
              ))}
            </ol>
          </Card>
        </>
      )}
    </div>
  );
}

/** One generated question, with its options and its answer. */
function PmQuestion({ question }: { question: GeneratedQuestion }) {
  return (
    <li className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium">
          {question.position}. {question.text}
        </p>
        <div className="flex gap-2">
          <Badge tone={question.category === "THEORETICAL" ? "blue" : "purple"}>{question.category}</Badge>
          <Badge tone="gray">{question.marks} mark</Badge>
        </div>
      </div>
      <ul className="mt-2 space-y-1">
        {question.options.map((option) => (
          <li key={option.label} className="flex items-start gap-2 text-sm">
            <span className="w-4 shrink-0 font-medium">{option.label}</span>
            <span className={option.isCorrect ? "font-medium text-emerald-700" : "text-muted"}>
              {option.text}
            </span>
            {option.isCorrect && (
              <CircleCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Correct answer" />
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{question.explanation}</p>
    </li>
  );
}

/** The icon of a section, used by the page headers. */
export function AssignmentIcon() {
  return <ListChecks className="h-4 w-4" aria-hidden />;
}

/** The icon of the quiz section. */
export function QuizIcon() {
  return <FileQuestion className="h-4 w-4" aria-hidden />;
}
