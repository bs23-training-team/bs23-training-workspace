"use client";

// The PM screens of the assignment workflow.
//
// The PM creates a draft, sends it for generation, reviews what came back, and publishes it.
// Every one of those steps is a decision the API makes: the screen asks and shows the answer.

import { useState } from "react";
import { CircleCheck, ListChecks, Sparkles } from "lucide-react";
import {
  approveAssignment,
  generateAssignment,
  publishAssignment,
  rejectAssignment,
  requestAssignmentRevision,
  type PmAssignment,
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

/** The icon of a section, used by the page headers. */
export function AssignmentIcon() {
  return <ListChecks className="h-4 w-4" aria-hidden />;
}
