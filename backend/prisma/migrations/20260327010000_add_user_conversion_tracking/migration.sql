ALTER TABLE "User"
ADD COLUMN "convertedFromGuestId" TEXT,
ADD COLUMN "convertedAt" TIMESTAMP(3);

CREATE INDEX "User_convertedAt_idx" ON "User"("convertedAt");
