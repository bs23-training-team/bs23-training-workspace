"use client";

// One topic of an assigned course, with its lessons (GET /learning/roadmap/:courseId/topics/:moduleId).

import { useParams } from "next/navigation";
import { useCourse, useTopic } from "../hooks";
import { LearnerNotAssigned, LearnerTopicView } from "../components/learner-roadmap";
import { ErrorState, Loading } from "@/components/ui/ui";

export default function TraineeTopicPage() {
  const { courseId, topicId } = useParams<{ courseId: string; topicId: string }>();
  const course = useCourse(courseId);
  const topic = useTopic(courseId, topicId);

  if (course.loading || topic.loading) return <Loading label="Loading the topic…" />;
  if (course.error) return <ErrorState message={course.error} onRetry={course.reload} />;
  if (topic.error) {
    if (topic.error.toLowerCase().includes("not found")) return <LearnerNotAssigned />;
    return <ErrorState message={topic.error} onRetry={topic.reload} />;
  }
  if (!course.data || !topic.data) return <LearnerNotAssigned />;

  // A change on the topic changes the course graph too, so both reads are refreshed.
  const onChanged = () => {
    topic.reload();
    course.reload();
  };

  return <LearnerTopicView course={course.data} topic={topic.data} onChanged={onChanged} />;
}
