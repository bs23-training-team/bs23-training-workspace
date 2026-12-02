"use client";

// The learner screen of the topic quiz.
//
// The quiz itself is E03's: the API mounts E03's question set, and the learner takes it through
// E03's attempt lifecycle. The screen shows what the API answered and hands the answers back; it
// decides nothing about the attempt limit, the lifecycle or the grade.
//
// While E03 exports no course-quiz service, the API answers through its own in-memory gateway.
// The screen is written against the API's shape, so it works the same way when E03's service
// takes over.

import { useState } from "react";
import { CircleCheck, CircleX, Clock, ListChecks } from "lucide-react";
import { startQuizAttempt, submitQuizAttempt, type TopicQuiz } from "../assignment-api";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/**
 * The quiz of a topic, with the learner's attempts of it.
 *
 * The learner picks the options, hands the answers in, and the API grades the attempt through
 * E03's rules.
 */
export function LearnerTopicQuiz({
  topicQuiz,
  onChanged,
}: {
  topicQuiz: TopicQuiz;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const quiz = topicQuiz.quiz;
  const attempts = topicQuiz.attempts;
  const used = attempts.length;
  const exhausted = quiz ? used >= quiz.attemptLimit : false;
  const openAttempt = attempts.find((attempt) => !attempt.isFinalised);

  if (!quiz) {
    return (
      <EmptyState
        title="No quiz for this topic yet"
        description="A quiz appears here once your PM has published one for this topic."
      />
    );
  }

  const choose = (questionId: string, optionId: string) => {
    setAnswers((last) => ({ ...last, [questionId]: optionId }));
  };

  const start = async () => {
    setBusy(true);
    setError("");
    const result = await startQuizAttempt(quiz.moduleId);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast("Attempt started.");
    onChanged();
  };

  const send = async (attemptId: string) => {
    setBusy(true);
    setError("");
    const result = await submitQuizAttempt(
      attemptId,
      Object.entries(answers).map(([questionId, selectedOptionId]) => ({
        questionId,
        selectedOptionId,
      })),
    );
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast("Answers handed in.");
    setAnswers({});
    onChanged();
  };

  return (
    <div className="space-y-5">
      {error && (
        <div>
          <Alert tone="red">{error}</Alert>
        </div>
      )}

      <Card
        title={quiz.title}
        description={`${quiz.questions.length} questions · ${quiz.durationMin} minutes`}
        action={
          <Badge tone={exhausted ? "red" : "blue"}>
            {used}/{quiz.attemptLimit} attempts
          </Badge>
        }
      >
        <p className="flex items-center gap-2 text-xs text-muted">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          {exhausted
            ? "You have used every attempt of this quiz."
            : `You may attempt this quiz ${quiz.attemptLimit} times.`}
        </p>
      </Card>

      {openAttempt && (
        <Card title={`Attempt ${openAttempt.attemptNo}`} description="Pick one answer per question, then hand in.">
          <ol className="space-y-5">
            {quiz.questions.map((question, index) => (
              <li key={question.id}>
                <p className="text-sm font-medium">
                  {index + 1}. {question.text}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {question.options.map((option) => (
                    <li key={option.id}>
                      <label className="flex cursor-pointer items-start gap-2 text-sm">
                        <input
                          type="radio"
                          name={question.id}
                          value={option.id}
                          checked={answers[question.id] === option.id}
                          onChange={() => choose(question.id, option.id)}
                          className="mt-1"
                        />
                        <span>{option.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex justify-end">
            <Button
              loading={busy}
              disabled={Object.keys(answers).length < quiz.questions.length}
              onClick={() => send(openAttempt.id)}
            >
              Hand in answers
            </Button>
          </div>
        </Card>
      )}

      {!openAttempt && !exhausted && (
        <div className="flex justify-end">
          <Button loading={busy} onClick={start}>
            Start attempt
          </Button>
        </div>
      )}

      {attempts.length > 0 && (
        <Card title="Your attempts">
          <ul className="divide-y divide-line">
            {attempts.map((attempt) => (
              <li key={attempt.id} className="flex items-center justify-between py-2 text-sm">
                <span className="flex items-center gap-2">
                  {attempt.isFinalised ? (
                    <CircleCheck className="h-4 w-4 text-emerald-600" aria-hidden />
                  ) : (
                    <ListChecks className="h-4 w-4 text-muted" aria-hidden />
                  )}
                  Attempt {attempt.attemptNo}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  {attempt.status}
                  {attempt.finalScore != null && <Badge tone="green">{attempt.finalScore}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {attempts.some((attempt) => attempt.finalScore === 0 && attempt.isFinalised) && (
        <Alert tone="amber" title="No answers were correct">
          <CircleX className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          Review the lesson and try again if you have attempts left.
        </Alert>
      )}
    </div>
  );
}
