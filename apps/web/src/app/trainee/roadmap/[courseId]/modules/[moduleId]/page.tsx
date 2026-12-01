"use client";

import { useParams } from "next/navigation";
import { EmptyState, Loading } from "@/components/ui/ui";
import { useMe } from "@/features/shell";
import { ModuleView } from "@/features/course-roadmap";
import { useAssignedCourse } from "../../useAssignedCourse";

export default function TraineeModulePage() {
  const params = useParams<{ courseId: string; moduleId: string }>();
  const { courseId, moduleId } = params;
  const { user } = useMe();

  const { assigned, loading } = useAssignedCourse(courseId, user.id);

  if (loading) return <Loading label="Loading the module…" />;

  if (!assigned) {
    return (
      <EmptyState
        title="Not assigned to you"
        description="This course has not been assigned to you. Ask your PM to assign it, then open it again."
      />
    );
  }

  return <ModuleView courseId={courseId} moduleId={moduleId} basePath="/trainee/roadmap" mode="user" />;
}
