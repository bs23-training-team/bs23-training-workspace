-- CreateEnum
CREATE TYPE "FinalAssessmentStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'SUBMITTED');

-- CreateEnum
CREATE TYPE "FinalAssessmentSubmitReason" AS ENUM ('MANUAL', 'TIME_UP');

-- CreateEnum
CREATE TYPE "FinalAssessmentRule" AS ENUM ('AWAY', 'QUESTION_COPY', 'ANSWER_PASTE');

-- CreateTable
CREATE TABLE "FinalAssessment" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "assessmentDate" DATE NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "setup" JSONB NOT NULL,
    "questions" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "status" "FinalAssessmentStatus" NOT NULL DEFAULT 'ASSIGNED',
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "submitReason" "FinalAssessmentSubmitReason",
    "report" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinalAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinalAssessmentEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "rule" "FinalAssessmentRule" NOT NULL,
    "questionId" INTEGER,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinalAssessmentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinalAssessment_workspaceId_status_idx" ON "FinalAssessment"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "FinalAssessment_userId_status_idx" ON "FinalAssessment"("userId", "status");

-- CreateIndex
CREATE INDEX "FinalAssessmentEvent_assessmentId_occurredAt_idx" ON "FinalAssessmentEvent"("assessmentId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "FinalAssessmentEvent_assessmentId_eventId_key" ON "FinalAssessmentEvent"("assessmentId", "eventId");

-- AddForeignKey
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Pm"("pmId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalAssessmentEvent" ADD CONSTRAINT "FinalAssessmentEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalAssessmentEvent" ADD CONSTRAINT "FinalAssessmentEvent_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "FinalAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinalAssessmentEvent" ADD CONSTRAINT "FinalAssessmentEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them in the schema)
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_period_check" CHECK ("period" IN ('WEEKLY', 'MONTHLY'));
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_durationMin_check" CHECK ("durationMin" BETWEEN 5 AND 240);
ALTER TABLE "FinalAssessment" ADD CONSTRAINT "FinalAssessment_period_range_check" CHECK ("periodEnd" >= "periodStart");
