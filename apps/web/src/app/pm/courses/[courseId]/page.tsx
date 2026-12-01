"use client";

import { useParams } from "next/navigation";
import { CourseRoadmapView } from "@/features/course-roadmap";
import { AssignCourseBar } from "@/features/course-roadmap/components/AssignCourseBar";

export default function CourseRoadmapPage() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;

  return (
    <CourseRoadmapView
      courseId={courseId}
      basePath="/pm/courses"
      mode="pm"
      headerExtra={<AssignCourseBar courseId={courseId} />}
    />
  );
}
