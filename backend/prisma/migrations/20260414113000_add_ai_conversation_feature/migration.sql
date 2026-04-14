-- CreateEnum
CREATE TYPE "AiConversationMessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "AiConversationSessionStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateTable
CREATE TABLE "AiConversationSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "scenario" TEXT NOT NULL,
  "level" "CEFRLevel" NOT NULL,
  "learningLanguageCode" TEXT NOT NULL DEFAULT 'de',
  "uiLanguageCode" TEXT NOT NULL DEFAULT 'en',
  "status" "AiConversationSessionStatus" NOT NULL DEFAULT 'ACTIVE',
  "totalTurns" INTEGER NOT NULL DEFAULT 0,
  "totalUserMessages" INTEGER NOT NULL DEFAULT 0,
  "totalAssistantMessages" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AiConversationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiConversationMessage" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sessionId" UUID NOT NULL,
  "role" "AiConversationMessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "tokenCost" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AiConversationMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiConversationSession_userId_startedAt_idx" ON "AiConversationSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "AiConversationSession_status_lastMessageAt_idx" ON "AiConversationSession"("status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "AiConversationMessage_sessionId_createdAt_idx" ON "AiConversationMessage"("sessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "AiConversationSession"
ADD CONSTRAINT "AiConversationSession_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiConversationMessage"
ADD CONSTRAINT "AiConversationMessage_sessionId_fkey"
FOREIGN KEY ("sessionId") REFERENCES "AiConversationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
