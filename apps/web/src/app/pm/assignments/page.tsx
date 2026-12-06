"use client";

import { useState } from "react";
import { ErrorState, Loading, PageHeader } from "@/components/ui/ui";
import { PmAssignmentList } from "@/features/learning/components/pm-assignments";
import { FeatureGate } from "@/features/learning/components/feature-gate";
import { createAssignment } from "@/features/learning/assignment-api";
import { ASSIGNMENTS_ENABLED } from "@/features/learning/feature-flags";
import { usePmAssignments } from "@/features/learning/hooks";
import { useToast } from "@/components/ui/toast";
import { Button, Card, Input } from "@/components/ui/ui";

/**
 * The PM's assignments: the drafts, the ones waiting for review, and the published ones.
 *
 * The PM creates a draft for a lesson, sends it for generation, and reviews what came back.
 */
export default function PmAssignmentsPage() {
  const toast = useToast();
  // The read is switched off with the flag: a screen that is not offered must not ask the API for
  // the assignments either, not even when the route is reached directly.
  const assignments = usePmAssignments(ASSIGNMENTS_ENABLED);
  const [lessonId, setLessonId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    setBusy(true);
    setError("");
    const result = await createAssignment({ lessonId });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setLessonId("");
    toast("Draft created.");
    assignments.reload();
  };

  if (assignments.loading) return <Loading label="Loading the assignments…" />;

  if (assignments.error) {
    return <ErrorState message={assignments.error} onRetry={assignments.reload} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Assignments"
        description="The assignments of your workspace. Generate one from a lesson, review it, then publish it to your trainees."
      />

      <FeatureGate enabled={ASSIGNMENTS_ENABLED} title="Assignments">
        <Card
          title="New assignment"
          description="Create a draft for a lesson. The content is written from the lesson itself when you generate it."
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <label htmlFor="lessonId" className="mb-1 block text-xs font-medium text-muted">
                Lesson id
              </label>
              <Input
                id="lessonId"
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                placeholder="e.g. lesson-retries-1"
              />
            </div>
            <Button loading={busy} disabled={!lessonId.trim()} onClick={create}>
              Create draft
            </Button>
          </div>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </Card>

        <PmAssignmentList assignments={assignments.data ?? []} onChanged={assignments.reload} />
      </FeatureGate>
    </div>
  );
}
