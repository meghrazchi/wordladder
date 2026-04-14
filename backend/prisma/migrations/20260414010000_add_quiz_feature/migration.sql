CREATE TYPE "QuizMode" AS ENUM ('MCQ_WORD_TO_TRANSLATION', 'MCQ_TRANSLATION_TO_WORD', 'TYPE_TRANSLATION', 'TYPE_WORD');
CREATE TYPE "QuizAttemptStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'ABANDONED');

CREATE TABLE "QuizAttempt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "level" "CEFRLevel" NOT NULL,
    "mode" "QuizMode" NOT NULL,
    "questionCount" INTEGER NOT NULL,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "accuracy" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "timezone" TEXT,
    "uiLanguageCode" TEXT NOT NULL DEFAULT 'en',
    "learningLanguageCode" TEXT NOT NULL DEFAULT 'de',
    "status" "QuizAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "durationSec" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "questionsJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuizAnswer" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "attemptId" UUID NOT NULL,
    "questionIndex" INTEGER NOT NULL,
    "vocabularyId" UUID,
    "prompt" TEXT NOT NULL,
    "correctAnswer" TEXT NOT NULL,
    "selectedAnswer" TEXT,
    "isCorrect" BOOLEAN NOT NULL,
    "responseMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizAnswer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QuizAnswer_attemptId_questionIndex_key" ON "QuizAnswer"("attemptId", "questionIndex");
CREATE INDEX "QuizAttempt_userId_startedAt_idx" ON "QuizAttempt"("userId", "startedAt");
CREATE INDEX "QuizAttempt_status_startedAt_idx" ON "QuizAttempt"("status", "startedAt");
CREATE INDEX "QuizAttempt_mode_startedAt_idx" ON "QuizAttempt"("mode", "startedAt");
CREATE INDEX "QuizAttempt_level_startedAt_idx" ON "QuizAttempt"("level", "startedAt");
CREATE INDEX "QuizAnswer_attemptId_idx" ON "QuizAnswer"("attemptId");
CREATE INDEX "QuizAnswer_vocabularyId_idx" ON "QuizAnswer"("vocabularyId");

ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuizAnswer" ADD CONSTRAINT "QuizAnswer_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "QuizAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuizAnswer" ADD CONSTRAINT "QuizAnswer_vocabularyId_fkey"
  FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary"("id") ON DELETE SET NULL ON UPDATE CASCADE;
