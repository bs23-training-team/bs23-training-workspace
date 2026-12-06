-- CreateEnum
CREATE TYPE "LessonQuizQuestionType" AS ENUM ('THEORETICAL', 'ANALYTICAL');

-- CreateEnum
CREATE TYPE "LessonQuizAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED');

-- CreateTable
CREATE TABLE "LessonQuiz" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "totalQuestions" INTEGER NOT NULL DEFAULT 15,
    "theoreticalCount" INTEGER NOT NULL DEFAULT 8,
    "analyticalCount" INTEGER NOT NULL DEFAULT 7,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonQuiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonQuizQuestion" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "LessonQuizQuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "marks" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonQuizQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonQuizOption" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "isCorrect" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonQuizOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonQuizAttempt" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptNo" INTEGER NOT NULL,
    "status" "LessonQuizAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "score" INTEGER,
    "totalMarks" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonQuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonQuizResponse" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "selectedOptionId" TEXT,
    "isCorrect" BOOLEAN,
    "marksAwarded" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonQuizResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonQuiz_lessonId_idx" ON "LessonQuiz"("lessonId");

-- CreateIndex
CREATE INDEX "LessonQuiz_workspaceId_idx" ON "LessonQuiz"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonQuiz_workspaceId_lessonId_key" ON "LessonQuiz"("workspaceId", "lessonId");

-- CreateIndex
CREATE INDEX "LessonQuizQuestion_workspaceId_idx" ON "LessonQuizQuestion"("workspaceId");

-- CreateIndex
CREATE INDEX "LessonQuizQuestion_quizId_idx" ON "LessonQuizQuestion"("quizId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonQuizQuestion_quizId_position_key" ON "LessonQuizQuestion"("quizId", "position");

-- CreateIndex
CREATE INDEX "LessonQuizOption_workspaceId_idx" ON "LessonQuizOption"("workspaceId");

-- CreateIndex
CREATE INDEX "LessonQuizOption_questionId_idx" ON "LessonQuizOption"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonQuizOption_questionId_label_key" ON "LessonQuizOption"("questionId", "label");

-- CreateIndex
CREATE INDEX "LessonQuizAttempt_workspaceId_idx" ON "LessonQuizAttempt"("workspaceId");

-- CreateIndex
CREATE INDEX "LessonQuizAttempt_userId_status_idx" ON "LessonQuizAttempt"("userId", "status");

-- CreateIndex
CREATE INDEX "LessonQuizAttempt_quizId_idx" ON "LessonQuizAttempt"("quizId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonQuizAttempt_quizId_userId_attemptNo_key" ON "LessonQuizAttempt"("quizId", "userId", "attemptNo");

-- CreateIndex
CREATE INDEX "LessonQuizResponse_workspaceId_idx" ON "LessonQuizResponse"("workspaceId");

-- CreateIndex
CREATE INDEX "LessonQuizResponse_questionId_idx" ON "LessonQuizResponse"("questionId");

-- CreateIndex
CREATE INDEX "LessonQuizResponse_selectedOptionId_idx" ON "LessonQuizResponse"("selectedOptionId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonQuizResponse_attemptId_questionId_key" ON "LessonQuizResponse"("attemptId", "questionId");

-- AddForeignKey
ALTER TABLE "LessonQuiz" ADD CONSTRAINT "LessonQuiz_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuiz" ADD CONSTRAINT "LessonQuiz_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "LessonContent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizQuestion" ADD CONSTRAINT "LessonQuizQuestion_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizQuestion" ADD CONSTRAINT "LessonQuizQuestion_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "LessonQuiz"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizOption" ADD CONSTRAINT "LessonQuizOption_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizOption" ADD CONSTRAINT "LessonQuizOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "LessonQuizQuestion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizAttempt" ADD CONSTRAINT "LessonQuizAttempt_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizAttempt" ADD CONSTRAINT "LessonQuizAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizResponse" ADD CONSTRAINT "LessonQuizResponse_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizResponse" ADD CONSTRAINT "LessonQuizResponse_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "LessonQuizAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizResponse" ADD CONSTRAINT "LessonQuizResponse_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "LessonQuizQuestion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonQuizResponse" ADD CONSTRAINT "LessonQuizResponse_selectedOptionId_fkey" FOREIGN KEY ("selectedOptionId") REFERENCES "LessonQuizOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- DB: The rule "a question has exactly one correct option". Prisma cannot express a partial
-- unique index, so it is written here. Without it, a batch with two correct options would be
-- accepted and every attempt of that question would be marked wrong.
CREATE UNIQUE INDEX "LessonQuizOption_one_correct_per_question"
    ON "LessonQuizOption" ("questionId")
    WHERE "isCorrect" = true;

-- DB: A question is worth at least one mark.
ALTER TABLE "LessonQuizQuestion" ADD CONSTRAINT "chk_lesson_quiz_question_marks" CHECK ("marks" >= 1);

-- DB: The score of an attempt is between zero and the marks of its quiz.
ALTER TABLE "LessonQuizAttempt" ADD CONSTRAINT "chk_lesson_quiz_attempt_score" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= "totalMarks"));

-- DB: Marks awarded for a response are never negative.
ALTER TABLE "LessonQuizResponse" ADD CONSTRAINT "chk_lesson_quiz_response_marks" CHECK ("marksAwarded" IS NULL OR "marksAwarded" >= 0);
