"use client";

import { useParams } from "next/navigation";
import { LessonView } from "@/features/course-roadmap";

export default function LessonPage() {
  const params = useParams<{ courseId: string; lessonId: string }>();
  const { courseId, lessonId } = params;

  return <LessonView courseId={courseId} lessonId={lessonId} basePath="/pm/courses" mode="pm" />;
}
