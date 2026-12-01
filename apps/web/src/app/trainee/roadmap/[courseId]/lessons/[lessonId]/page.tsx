"use client";

import { useParams } from "next/navigation";
import { EmptyState, Loading } from "@/components/ui/ui";
import { useMe } from "@/features/shell";
import { LessonView } from "@/features/course-roadmap";
import { useAssignedCourse } from "../../useAssignedCourse";

export default function TraineeLessonPage() {
  const params = useParams<{ courseId: string; lessonId: string }>();
  const { courseId, lessonId } = params;
  const { user } = useMe();

  const { assigned, loading } = useAssignedCourse(courseId, user.id);

  if (loading) return <Loading label="Loading the lesson…" />;

  if (!assigned) {
    return (
      <EmptyState
        title="Not assigned to you"
        description="This course has not been assigned to you. Ask your PM to assign it, then open it again."
      />
    );
  }

  return <LessonView courseId={courseId} lessonId={lessonId} basePath="/trainee/roadmap" mode="user" />;
}
