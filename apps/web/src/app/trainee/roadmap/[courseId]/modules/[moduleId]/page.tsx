"use client";

import { useParams } from "next/navigation";
import { EmptyState, Loading } from "@/components/ui/ui";
import { ModuleView } from "@/features/course-roadmap";
import { LearnerTopicActions } from "@/features/learning";
import { useAssignedCourse } from "../../useAssignedCourse";

export default function TraineeModulePage() {
  const params = useParams<{ courseId: string; moduleId: string }>();
  const { courseId, moduleId } = params;

  const { assigned, loading } = useAssignedCourse(courseId);

  if (loading) return <Loading label="Loading the module…" />;

  if (!assigned) {
    return (
      <EmptyState
        title="Not assigned to you"
        description="This course has not been assigned to you. Ask your PM to assign it, then open it again."
      />
    );
  }

  // The topic and its lessons are E04's (the roadmap renders them and the recommended videos).
  // The learner's progress through the topic and the entry point to the topic's quiz are E05's, and
  // they live in E05's own feature folder: this route only mounts them under the topic.
  return (
    <>
      <ModuleView courseId={courseId} moduleId={moduleId} basePath="/trainee/roadmap" mode="user" />
      <div className="mx-auto mt-8 max-w-3xl">
        <LearnerTopicActions courseId={courseId} moduleId={moduleId} />
      </div>
    </>
  );
}
