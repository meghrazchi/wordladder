CREATE TABLE "StudyConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabledLevels" "CEFRLevel"[] NOT NULL DEFAULT ARRAY['A1'::"CEFRLevel", 'A2'::"CEFRLevel", 'B1'::"CEFRLevel", 'B2'::"CEFRLevel", 'C1'::"CEFRLevel", 'C2'::"CEFRLevel"],
    "guestDailyNewWords" INTEGER NOT NULL DEFAULT 10,
    "defaultDailyNewWords" INTEGER NOT NULL DEFAULT 10,
    "maxDailyNewWords" INTEGER NOT NULL DEFAULT 50,
    "defaultDailyReviewLimit" INTEGER NOT NULL DEFAULT 20,
    "maxDailyReviewLimit" INTEGER NOT NULL DEFAULT 200,
    "retryDelayMinutes" INTEGER NOT NULL DEFAULT 5,
    "passCadenceDays" INTEGER[] NOT NULL DEFAULT ARRAY[1, 3, 7, 14]::INTEGER[],
    "featuredSetIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyConfig_pkey" PRIMARY KEY ("id")
);

INSERT INTO "StudyConfig" ("id")
VALUES ('default')
ON CONFLICT ("id") DO NOTHING;
