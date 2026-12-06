"use client";

// One lesson of an assigned course (GET /learning/roadmap/:courseId/lessons/:lessonId).

import { useParams } from "next/navigation";
import { useCourse, useLesson } from "../hooks";
import { LearnerLessonView, LearnerNotAssigned } from "../components/learner-roadmap";
import { ErrorState, Loading } from "@/components/ui/ui";

export default function TraineeLessonPage() {
  const { courseId, subtopicId } = useParams<{ courseId: string; topicId: string; subtopicId: string }>();
  const course = useCourse(courseId);
  const lesson = useLesson(courseId, subtopicId);

  if (course.loading || lesson.loading) return <Loading label="Loading the lesson…" />;
  if (course.error) return <ErrorState message={course.error} onRetry={course.reload} />;
  if (lesson.error) {
    if (lesson.error.toLowerCase().includes("not found")) return <LearnerNotAssigned />;
    return <ErrorState message={lesson.error} onRetry={lesson.reload} />;
  }
  if (!course.data || !lesson.data) return <LearnerNotAssigned />;

  // Completing a lesson changes the topic and the course progress, so every read is refreshed.
  const onChanged = () => {
    lesson.reload();
    course.reload();
  };

  return <LearnerLessonView course={course.data} lesson={lesson.data} onChanged={onChanged} />;
}
