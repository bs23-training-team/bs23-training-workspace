ALTER TYPE "ExpertiseStatus" ADD VALUE 'PENDING_CONFIGURATION';

ALTER TABLE "ExpertiseVersion"
    ALTER COLUMN "startedAt" DROP NOT NULL,
    ALTER COLUMN "startedAt" DROP DEFAULT;

ALTER TYPE "ExpertiseStatus" ADD VALUE 'READY_TO_START';

CREATE TYPE "ExpertiseQuestionCategory" AS ENUM ('THEORY', 'ANALYSIS', 'PROBLEM_SOLVING', 'PSEUDOCODE');

ALTER TABLE "ExpertiseVersion" ADD COLUMN "questionsGeneratedAt" TIMESTAMP(3);

CREATE TABLE "ExpertiseQuestion" (
    "expertiseVersionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL CHECK ("position" > 0),
    "category" "ExpertiseQuestionCategory" NOT NULL,
    "topic" TEXT NOT NULL,
    "marks" INTEGER NOT NULL CHECK ("marks" > 0),
    "estimatedMinutes" INTEGER NOT NULL CHECK ("estimatedMinutes" > 0),
    "rubric" JSONB,
    CONSTRAINT "ExpertiseQuestion_pkey" PRIMARY KEY ("expertiseVersionId", "position"),
    CONSTRAINT "ExpertiseQuestion_expertiseVersionId_fkey" FOREIGN KEY ("expertiseVersionId") REFERENCES "ExpertiseVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ExpertiseQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ExpertiseQuestion_questionId_key" ON "ExpertiseQuestion"("questionId");

ALTER TABLE "ExpertiseAnswer"
    ADD COLUMN "answerText" TEXT,
    ALTER COLUMN "skillId" DROP NOT NULL,
    ALTER COLUMN "correct" DROP NOT NULL;

ALTER TYPE "ProctorRule" ADD VALUE 'WINDOW_BLUR';
ALTER TYPE "ProctorRule" ADD VALUE 'COPY';
ALTER TYPE "ProctorRule" ADD VALUE 'CUT';
ALTER TYPE "ProctorRule" ADD VALUE 'PASTE';

ALTER TABLE "ProctoringViolation" ADD COLUMN "eventId" TEXT;
CREATE UNIQUE INDEX "ProctoringViolation_expertiseVersionId_eventId_key"
    ON "ProctoringViolation"("expertiseVersionId", "eventId");

ALTER TABLE "ExpertiseAnswer"
    ADD COLUMN "marksAwarded" DECIMAL(8, 2) CHECK ("marksAwarded" >= 0),
    ADD COLUMN "criterionGrades" JSONB;

ALTER TABLE "ExpertiseVersion" ADD COLUMN "recommendationsGeneratedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Recommendation_expertiseVersionId_courseId_key"
    ON "Recommendation"("expertiseVersionId", "courseId");

DROP INDEX "Recommendation_userId_courseId_key";
CREATE UNIQUE INDEX "Recommendation_unlinked_userId_courseId_key"
    ON "Recommendation"("userId", "courseId") WHERE "expertiseVersionId" IS NULL;

ALTER TABLE "Recommendation"
    ALTER COLUMN "courseId" DROP NOT NULL,
    ADD COLUMN "proposedTitle" TEXT,
    ADD COLUMN "proposedSkill" TEXT,
    ADD CONSTRAINT "Recommendation_unmatched_proposal_check" CHECK (
        "courseId" IS NOT NULL OR (
            "expertiseVersionId" IS NOT NULL
            AND NULLIF(btrim("proposedTitle"), '') IS NOT NULL
            AND NULLIF(btrim("proposedSkill"), '') IS NOT NULL
        )
    );

CREATE UNIQUE INDEX "Recommendation_expertiseVersionId_proposedTitle_key"
    ON "Recommendation"("expertiseVersionId", "proposedTitle");

-- Allow a new proposal run for old assessments whose catalog-only result was empty.
UPDATE "ExpertiseVersion" AS assessment
SET "recommendationsGeneratedAt" = NULL
WHERE assessment."recommendationsGeneratedAt" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "Recommendation" WHERE "expertiseVersionId" = assessment."id"
  );

ALTER TYPE "ProctorRule" ADD VALUE 'AWAY';
ALTER TYPE "ProctorRule" ADD VALUE 'QUESTION_COPY';
ALTER TYPE "ProctorRule" ADD VALUE 'ANSWER_PASTE';

ALTER TABLE "ProctoringViolation" ADD COLUMN "questionId" TEXT;
ALTER TABLE "ProctoringViolation" ADD CONSTRAINT "ProctoringViolation_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpertiseVersion"
    DROP COLUMN "practicalAnswer",
    DROP COLUMN "timeTakenSec",
    DROP COLUMN "marksPerQuestion";
