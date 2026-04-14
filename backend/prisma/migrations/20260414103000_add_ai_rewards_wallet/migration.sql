-- CreateEnum
CREATE TYPE "RewardTransactionType" AS ENUM ('POINTS_EARNED', 'TOKENS_GRANTED', 'TOKENS_SPENT');

-- CreateEnum
CREATE TYPE "RewardTransactionSource" AS ENUM (
  'REVIEW_PASS',
  'REVIEW_RETRY',
  'QUIZ_COMPLETED',
  'ACTIVITY_MILESTONE',
  'ADMIN_GRANT',
  'AI_FEATURE'
);

-- CreateTable
CREATE TABLE "UserRewardWallet" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "activityPoints" INTEGER NOT NULL DEFAULT 0,
  "aiTokens" INTEGER NOT NULL DEFAULT 30,
  "lifetimePoints" INTEGER NOT NULL DEFAULT 0,
  "lifetimeBonusTokens" INTEGER NOT NULL DEFAULT 0,
  "lifetimeAdminGrantedTokens" INTEGER NOT NULL DEFAULT 0,
  "lifetimeSpentTokens" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserRewardWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRewardTransaction" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "type" "RewardTransactionType" NOT NULL,
  "source" "RewardTransactionSource" NOT NULL,
  "pointsDelta" INTEGER NOT NULL DEFAULT 0,
  "tokensDelta" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserRewardTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserRewardWallet_userId_key" ON "UserRewardWallet"("userId");

-- CreateIndex
CREATE INDEX "UserRewardTransaction_userId_createdAt_idx" ON "UserRewardTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UserRewardTransaction_source_createdAt_idx" ON "UserRewardTransaction"("source", "createdAt");

-- AddForeignKey
ALTER TABLE "UserRewardWallet"
ADD CONSTRAINT "UserRewardWallet_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardTransaction"
ADD CONSTRAINT "UserRewardTransaction_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill wallets for existing users
INSERT INTO "UserRewardWallet" ("userId")
SELECT "id" FROM "User"
ON CONFLICT ("userId") DO NOTHING;
