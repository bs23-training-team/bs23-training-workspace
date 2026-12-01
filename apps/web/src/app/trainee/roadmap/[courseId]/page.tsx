"use client";

import { useParams } from "next/navigation";
import { EmptyState, Loading } from "@/components/ui/ui";
import { useMe } from "@/features/shell";
import { CourseRoadmapView } from "@/features/course-roadmap";
import { useAssignedCourse } from "./useAssignedCourse";

export default function TraineeCourseRoadmapPage() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;
  const { user } = useMe();

  const { assigned, loading } = useAssignedCourse(courseId, user.id);

  if (loading) return <Loading label="Loading the roadmap…" />;

  if (!assigned) {
    return (
      <EmptyState
        title="Not assigned to you"
        description="This course has not been assigned to you. Ask your PM to assign it, then open it again."
      />
    );
  }

  return <CourseRoadmapView courseId={courseId} basePath="/trainee/roadmap" mode="user" />;
}
