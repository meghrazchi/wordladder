CREATE TYPE "VocabularyModerationStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Vocabulary"
ADD COLUMN "moderationStatus" "VocabularyModerationStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "moderationNotes" TEXT,
ADD COLUMN "moderatedAt" TIMESTAMP(3);

CREATE INDEX "Vocabulary_moderationStatus_idx" ON "Vocabulary"("moderationStatus");
