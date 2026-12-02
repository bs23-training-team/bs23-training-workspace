"use client";

import { useParams } from "next/navigation";
import { EmptyState, ErrorState, Loading } from "@/components/ui/ui";
import { LearnerAssignmentView } from "@/features/learning/components/learner-assignments";
import { FeatureGate } from "@/features/learning/components/feature-gate";
import { ASSIGNMENTS_ENABLED } from "@/features/learning/feature-flags";
import { useMyAssignment } from "@/features/learning/hooks";

/**
 * One assignment of the learner, with the answer they hand in.
 *
 * The API refuses an assignment that is not published, so a draft is never shown here.
 */
export default function TraineeAssignmentPage() {
  const params = useParams<{ assignmentId: string }>();
  // The read is switched off with the flag: a screen that is not offered must not ask the API for
  // the assignment either, not even when the route is reached directly.
  const assignment = useMyAssignment(params.assignmentId, ASSIGNMENTS_ENABLED);

  if (assignment.loading) return <Loading label="Loading the assignment…" />;

  if (assignment.error) {
    return <ErrorState message={assignment.error} onRetry={assignment.reload} />;
  }

  if (!assignment.data) {
    return (
      <EmptyState
        title="Assignment not found"
        description="This assignment is not available to you. Ask your PM if you expected to see it."
      />
    );
  }

  return (
    <FeatureGate enabled={ASSIGNMENTS_ENABLED} title="Assignments">
      <LearnerAssignmentView assignment={assignment.data} onChanged={assignment.reload} />
    </FeatureGate>
  );
}
