import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  CEFRLevel,
  ReviewOutcome,
  StudyStatus,
  VocabularyModerationStatus,
} from '@prisma/client';
import { VocabularyService } from './vocabulary.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('VocabularyService', () => {
  const prisma = {
    vocabulary: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    vocabularyProgress: {
      count: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    reviewEvent: {
      create: jest.fn(),
    },
    studySetting: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      upsert: jest.fn(),
    },
  } as unknown as PrismaService;
  const appConfig = {
    getStudyConfig: jest.fn(),
  };
  const rewards = {
    recordReviewActivity: jest.fn(),
    getWalletByUserId: jest.fn().mockResolvedValue({
      activityPoints: 0,
      aiTokens: 0,
      pointsToNextBonus: 100,
      nextBonusAtPoints: 100,
      pointsPerBonusCycle: 100,
      bonusTokensPerCycle: 5,
    }),
  };
  const vocabularyEmbeddingService = {
    embedText: jest.fn(),
  };

  let service: VocabularyService;

  beforeEach(() => {
    jest.resetAllMocks();
    appConfig.getStudyConfig.mockResolvedValue({
      enabledLevels: [CEFRLevel.A1, CEFRLevel.A2, CEFRLevel.B1, CEFRLevel.B2, CEFRLevel.C1, CEFRLevel.C2],
      guestLevel: CEFRLevel.A1,
      guestDailyNewWords: 10,
      defaultDailyNewWords: 10,
      maxDailyNewWords: 50,
      defaultDailyReviewLimit: 20,
      maxDailyReviewLimit: 200,
      retryDelayMinutes: 5,
      passCadenceDays: [1, 3, 7, 14],
      featuredSetIds: [],
      featuredSets: [],
    });
    service = new VocabularyService(
      prisma,
      appConfig as any,
      rewards as any,
      vocabularyEmbeddingService as any,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns registration prompt when guest daily limit is reached', async () => {
    const now = new Date('2026-01-01T12:00:00Z');
    jest.useFakeTimers().setSystemTime(now);
    (prisma.vocabularyProgress.count as jest.Mock).mockResolvedValue(5);

    const result = await service.getDaily({
      userId: 'g-guest',
      level: CEFRLevel.A2,
      limit: 5,
    });

    expect(result.cards).toHaveLength(0);
    expect(result.registrationRequired).toBe(true);
    expect(result.dailyLimit).toBe(5);
    expect(prisma.vocabulary.findMany).not.toHaveBeenCalled();
  });

  it('filters out non-due cards and returns due list for authenticated user', async () => {
    const now = new Date('2026-01-02T08:00:00Z');
    jest.useFakeTimers().setSystemTime(now);

    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'user-1' });
    (prisma.studySetting.findUnique as jest.Mock).mockResolvedValue(null);

    const cards = [
      {
        id: 'v-pass-future',
        rank: 1,
        word: 'alpha',
        lemma: 'alpha',
        pos: 'NOUN',
        level: CEFRLevel.A1,
        progresses: [
          {
            status: StudyStatus.IN_REVIEW,
            lastSeenAt: now,
            nextReviewAt: new Date(now.getTime() + 60 * 60 * 1000),
            reviewOutcome: ReviewOutcome.PASS,
            visits: 1,
          },
        ],
      },
      {
        id: 'v-retry-due',
        rank: 2,
        word: 'beta',
        lemma: 'beta',
        pos: 'NOUN',
        level: CEFRLevel.A1,
        progresses: [
          {
            status: StudyStatus.DUE,
            lastSeenAt: new Date(now.getTime() - 10 * 60 * 1000),
            nextReviewAt: new Date(now.getTime() - 5 * 60 * 1000),
            reviewOutcome: ReviewOutcome.RETRY,
            visits: 2,
          },
        ],
      },
      {
        id: 'v-mastered',
        rank: 3,
        word: 'gamma',
        lemma: 'gamma',
        pos: 'NOUN',
        level: CEFRLevel.A1,
        progresses: [
          {
            status: StudyStatus.MASTERED,
            lastSeenAt: now,
            nextReviewAt: null,
            reviewOutcome: ReviewOutcome.PASS,
            visits: 5,
          },
        ],
      },
    ];

    (prisma.vocabulary.findMany as jest.Mock).mockResolvedValue(cards);

    const result = await service.getDaily({ userId: 'user-1', limit: 10, level: CEFRLevel.A1 });

    expect(result.cards.map((c) => c.id)).toEqual(['v-retry-due']);
    expect(result.due.map((c) => c.id)).toEqual(['v-retry-due']);
    expect(prisma.vocabulary.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          moderationStatus: VocabularyModerationStatus.APPROVED,
        }),
      }),
    );
  });

  it('recordReview schedules retry for guest and upserts progress', async () => {
    const now = new Date('2026-01-03T09:00:00Z');
    jest.useFakeTimers().setSystemTime(now);

    (prisma.vocabulary.findUnique as jest.Mock).mockResolvedValue({
      id: 'v1',
      rank: 1,
      word: 'alpha',
      lemma: 'alpha',
      pos: 'NOUN',
      level: CEFRLevel.A1,
    });
    (prisma.vocabularyProgress.findUnique as jest.Mock).mockResolvedValue({
      visits: 1,
    });
    (prisma.vocabularyProgress.upsert as jest.Mock).mockResolvedValue({
      vocabularyId: 'v1',
      guestId: 'g-guest',
      status: StudyStatus.DUE,
      lastSeenAt: now,
      nextReviewAt: new Date(now.getTime() + 5 * 60 * 1000),
      reviewOutcome: ReviewOutcome.RETRY,
      visits: 2,
    });
    (prisma.reviewEvent.create as jest.Mock).mockResolvedValue({ id: 're-1' });
    (prisma.vocabulary.update as jest.Mock).mockResolvedValue(undefined);

    const result = await service.recordReview({
      vocabularyId: 'v1',
      userId: 'g-guest',
      outcome: ReviewOutcome.RETRY,
    });

    expect(prisma.vocabularyProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          vocabularyId_guestId: { vocabularyId: 'v1', guestId: 'g-guest' },
        },
      }),
    );
    expect(result.status).toBe(StudyStatus.DUE);
    expect(result.visits).toBe(2);
    expect(result.nextReviewAt).toBe(new Date(now.getTime() + 5 * 60 * 1000).toISOString());
  });

  it('throws when vocabulary does not exist', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.user.create as jest.Mock).mockResolvedValue({ id: 'user-1' });
    (prisma.vocabulary.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.recordReview({ vocabularyId: 'missing', userId: 'user-1', outcome: ReviewOutcome.PASS }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('prevents settings access for guests', async () => {
    await expect(
      service.getSettings({ userId: 'g-guest', preferredLevel: CEFRLevel.A1 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
