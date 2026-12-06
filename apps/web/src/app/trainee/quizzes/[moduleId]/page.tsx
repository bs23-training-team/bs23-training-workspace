"use client";

import { useParams } from "next/navigation";
import { ErrorState, Loading, PageHeader } from "@/components/ui/ui";
import { LearnerTopicQuiz } from "@/features/learning/components/learner-quiz";
import { FeatureGate } from "@/features/learning/components/feature-gate";
import { QUIZZES_ENABLED } from "@/features/learning/feature-flags";
import { useTopicQuiz } from "@/features/learning/hooks";

/**
 * The quiz of one topic.
 *
 * The quiz itself is E03's: the API mounts E03's question set and the learner takes it through
 * E03's attempt lifecycle. The screen shows what the API answered.
 */
export default function TraineeQuizPage() {
  const params = useParams<{ moduleId: string }>();
  // The read is switched off with the flag: a screen that is not offered must not ask the API for
  // the quiz either, not even when the route is reached directly.
  const quiz = useTopicQuiz(params.moduleId, QUIZZES_ENABLED);

  if (quiz.loading) return <Loading label="Loading the quiz…" />;

  if (quiz.error) {
    return <ErrorState message={quiz.error} onRetry={quiz.reload} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Topic quiz"
        description="Answer the questions of this topic. The attempt limit and the marking are the API's rules."
      />
      <FeatureGate enabled={QUIZZES_ENABLED} title="Quizzes">
        {quiz.data && <LearnerTopicQuiz topicQuiz={quiz.data} onChanged={quiz.reload} />}
      </FeatureGate>
    </div>
  );
}
