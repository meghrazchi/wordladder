-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE "PosTag" AS ENUM ('NOUN', 'VERB', 'ADJ', 'ADV', 'PRON', 'DET', 'ADP', 'CONJ', 'INTJ', 'NUM', 'AUX', 'PART', 'PROPN', 'OTHER');
CREATE TYPE "CEFRLevel" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE "StudyStatus" AS ENUM ('NOT_STARTED', 'DUE', 'IN_REVIEW', 'MASTERED', 'PAUSED');
CREATE TYPE "ReviewOutcome" AS ENUM ('PASS', 'RETRY', 'SKIP');
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED', 'PENDING_VERIFICATION');

-- Tables
CREATE TABLE "User" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT,
  "firstName" TEXT,
  "lastName" TEXT,
  "passwordHash" TEXT,
  "role" "UserRole" NOT NULL DEFAULT 'USER',
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastLoginAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE INDEX "User_status_idx" ON "User"("status");

CREATE TABLE "EmailVerification" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "token" TEXT NOT NULL UNIQUE,
  "userId" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmailVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EmailVerification_userId_idx" ON "EmailVerification"("userId");
CREATE INDEX "EmailVerification_token_idx" ON "EmailVerification"("token");

CREATE TABLE "RefreshToken" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tokenHash" TEXT NOT NULL,
  "userId" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

CREATE TABLE "Session" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID,
  "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "Vocabulary" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "rank" INTEGER NOT NULL,
  "word" TEXT NOT NULL,
  "lemma" TEXT NOT NULL,
  "pos" "PosTag" NOT NULL,
  "pronunciation" TEXT,
  "grammar" TEXT,
  "exampleDe" TEXT,
  "level" "CEFRLevel" NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Vocabulary_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Vocabulary_rank_key" UNIQUE ("rank")
);
CREATE INDEX "Vocabulary_level_idx" ON "Vocabulary"("level");

CREATE TABLE "VocabularyProgress" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "vocabularyId" UUID NOT NULL,
  "userId" UUID,
  "guestId" TEXT,
  "status" "StudyStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "lastSeenAt" TIMESTAMP(3),
  "nextReviewAt" TIMESTAMP(3),
  "reviewOutcome" "ReviewOutcome",
  "visits" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VocabularyProgress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VocabularyProgress_vocabularyId_fkey" FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VocabularyProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VocabularyProgress_vocabularyId_userId_key" UNIQUE ("vocabularyId","userId"),
  CONSTRAINT "VocabularyProgress_vocabularyId_guestId_key" UNIQUE ("vocabularyId","guestId")
);
CREATE INDEX "VocabularyProgress_nextReviewAt_idx" ON "VocabularyProgress"("nextReviewAt");
CREATE INDEX "VocabularyProgress_status_idx" ON "VocabularyProgress"("status");
CREATE INDEX "VocabularyProgress_guestId_idx" ON "VocabularyProgress"("guestId");

CREATE TABLE "StudySetting" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID UNIQUE,
  "preferredLevel" "CEFRLevel" NOT NULL DEFAULT 'A1',
  "dailyNewWords" INTEGER NOT NULL DEFAULT 10,
  "dailyReviewLimit" INTEGER NOT NULL DEFAULT 20,
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudySetting_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudySetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
