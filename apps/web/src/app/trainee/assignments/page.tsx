"use client";

import { ErrorState, Loading, PageHeader } from "@/components/ui/ui";
import {
  LearnerAssignmentList,
  LearnerAssignmentProgress,
} from "@/features/learning/components/learner-assignments";
import { FeatureGate } from "@/features/learning/components/feature-gate";
import { ASSIGNMENTS_ENABLED } from "@/features/learning/feature-flags";
import { useAssignmentProgress, useMyAssignments } from "@/features/learning/hooks";

/**
 * The learner's assignments: the ones waiting to be answered, and the progress over all of them.
 *
 * The API decides what is listed: only a published assignment is the learner's to read.
 */
export default function TraineeAssignmentsPage() {
  // The reads are switched off with the flag: a screen that is not offered must not ask the API
  // for the assignments either, not even when the route is reached directly.
  const assignments = useMyAssignments(ASSIGNMENTS_ENABLED);
  const progress = useAssignmentProgress(ASSIGNMENTS_ENABLED);

  if (assignments.loading) return <Loading label="Loading your assignments…" />;

  if (assignments.error) {
    return <ErrorState message={assignments.error} onRetry={assignments.reload} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="My assignments"
        description="The assignments set from the lessons of your courses. Hand in your answer, and read your mark here."
      />

      <FeatureGate enabled={ASSIGNMENTS_ENABLED} title="Assignments">
        {progress.data && <LearnerAssignmentProgress progress={progress.data} />}

        <LearnerAssignmentList assignments={assignments.data ?? []} onChanged={assignments.reload} />
      </FeatureGate>
    </div>
  );
}
