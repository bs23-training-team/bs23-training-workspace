"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/ui";
import { PmQuizGenerator } from "@/features/learning/components/pm-assignments";
import { FeatureGate } from "@/features/learning/components/feature-gate";
import { QUIZZES_ENABLED } from "@/features/learning/feature-flags";
import { Input } from "@/components/ui/ui";

/**
 * The PM's quiz generator.
 *
 * The batch is written from the lesson and offered to E03 as a request. E03 creates the question
 * set; E05 writes none of E03's rows.
 */
export default function PmQuizzesPage() {
  const [lessonId, setLessonId] = useState("");
  const [moduleId, setModuleId] = useState("");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Quizzes"
        description="Generate a quiz from a lesson: fifteen questions, eight theoretical and seven analytical, with four options each and one mark each."
      />

      <FeatureGate enabled={QUIZZES_ENABLED} title="Quizzes">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="quizLessonId" className="mb-1 block text-xs font-medium text-muted">
              Lesson id
            </label>
            <Input
              id="quizLessonId"
              value={lessonId}
              onChange={(e) => setLessonId(e.target.value)}
              placeholder="e.g. lesson-retries-1"
            />
          </div>
          <div>
            <label htmlFor="quizModuleId" className="mb-1 block text-xs font-medium text-muted">
              Topic id (optional)
            </label>
            <Input
              id="quizModuleId"
              value={moduleId}
              onChange={(e) => setModuleId(e.target.value)}
              placeholder="Defaults to the topic of the lesson"
            />
          </div>
        </div>

        {lessonId.trim() ? (
          <PmQuizGenerator lessonId={lessonId.trim()} moduleId={moduleId.trim() || undefined} />
        ) : (
          <p className="text-sm text-muted">Enter a lesson id to generate a quiz from it.</p>
        )}
      </FeatureGate>
    </div>
  );
}
