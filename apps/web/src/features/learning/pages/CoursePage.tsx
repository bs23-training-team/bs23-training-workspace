"use client";

// One assigned course of the learner, with the topic graph (GET /learning/roadmap/:courseId).

import { useParams } from "next/navigation";
import { useCourse } from "../hooks";
import { LearnerCourseView, LearnerNotAssigned } from "../components/learner-roadmap";
import { ErrorState, Loading } from "@/components/ui/ui";

export default function TraineeCoursePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const course = useCourse(courseId);

  if (course.loading) return <Loading label="Loading the course…" />;
  if (course.error) {
    // The API refuses a course that is not assigned to this learner. That is not a broken screen,
    // it is the answer, so it is shown as the answer.
    if (course.error.toLowerCase().includes("not assigned") || course.error.toLowerCase().includes("not found")) {
      return <LearnerNotAssigned />;
    }
    return <ErrorState message={course.error} onRetry={course.reload} />;
  }
  if (!course.data) return <LearnerNotAssigned />;

  return <LearnerCourseView course={course.data} onChanged={course.reload} />;
}
