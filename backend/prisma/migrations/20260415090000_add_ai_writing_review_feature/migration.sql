-- Add writing review source to rewards enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'RewardTransactionSource'
      AND e.enumlabel = 'WRITING_REVIEW'
  ) THEN
    ALTER TYPE "RewardTransactionSource" ADD VALUE 'WRITING_REVIEW';
  END IF;
END $$;

-- CreateTable
CREATE TABLE "AiWritingReview" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "uiLanguageCode" TEXT NOT NULL DEFAULT 'en',
  "detectedLanguageCode" TEXT,
  "sourceText" TEXT NOT NULL,
  "correctedText" TEXT,
  "feedbackSummary" TEXT,
  "score" INTEGER,
  "issueCount" INTEGER NOT NULL DEFAULT 0,
  "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
  "tokenCost" INTEGER NOT NULL DEFAULT 0,
  "model" TEXT,
  "requestMeta" JSONB,
  "issuesJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AiWritingReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiWritingReview_userId_createdAt_idx" ON "AiWritingReview"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AiWritingReview_uiLanguageCode_createdAt_idx" ON "AiWritingReview"("uiLanguageCode", "createdAt");

-- CreateIndex
CREATE INDEX "AiWritingReview_detectedLanguageCode_createdAt_idx" ON "AiWritingReview"("detectedLanguageCode", "createdAt");

-- AddForeignKey
ALTER TABLE "AiWritingReview"
ADD CONSTRAINT "AiWritingReview_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
