CREATE TABLE "ReviewEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vocabularyId" UUID NOT NULL,
    "userId" UUID,
    "guestId" TEXT,
    "outcome" "ReviewOutcome" NOT NULL,
    "uiLanguageCode" TEXT,
    "learningLanguageCode" TEXT NOT NULL,
    "vocabularyLevel" "CEFRLevel" NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ReviewEvent_reviewedAt_idx" ON "ReviewEvent"("reviewedAt");
CREATE INDEX "ReviewEvent_userId_reviewedAt_idx" ON "ReviewEvent"("userId", "reviewedAt");
CREATE INDEX "ReviewEvent_guestId_reviewedAt_idx" ON "ReviewEvent"("guestId", "reviewedAt");
CREATE INDEX "ReviewEvent_vocabularyId_reviewedAt_idx" ON "ReviewEvent"("vocabularyId", "reviewedAt");
CREATE INDEX "ReviewEvent_vocabularyLevel_reviewedAt_idx" ON "ReviewEvent"("vocabularyLevel", "reviewedAt");
CREATE INDEX "ReviewEvent_learningLanguageCode_reviewedAt_idx" ON "ReviewEvent"("learningLanguageCode", "reviewedAt");

ALTER TABLE "ReviewEvent"
ADD CONSTRAINT "ReviewEvent_vocabularyId_fkey" FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReviewEvent"
ADD CONSTRAINT "ReviewEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
