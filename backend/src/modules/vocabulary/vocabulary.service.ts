import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  CEFRLevel,
  Prisma,
  PosTag,
  ReviewOutcome,
  StudyStatus,
  Vocabulary,
  VocabularyModerationStatus,
  VocabularyProgress,
  VocabularyTranslation,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService as AppConfigService } from '../config/config.service';
import {
  BONUS_TOKENS_PER_CYCLE,
  POINTS_PER_BONUS_CYCLE,
  RewardsService,
} from '../rewards/rewards.service';
import { GetDailyQueryDto } from './dto/get-daily-query.dto';
import { RecordReviewDto } from './dto/record-review.dto';
import { SemanticSearchQueryDto } from './dto/semantic-search-query.dto';
import {
  DailyStudyResponseDto,
  VocabularyCardDto,
  VocabularyProgressDto,
} from './dto/vocabulary-card.dto';
import { GetSettingsQueryDto, StudySettingsDto, UpsertSettingsDto } from './dto/settings.dto';
import { StatsBadgeDto, UserStatsDto } from './dto/stats.dto';
import { VocabularyEmbeddingService } from './vocabulary-embedding.service';

@Injectable()
export class VocabularyService {
  private readonly demoEmail = 'demo@wort.app';
  private readonly defaultWeeklyReviewGoal = 70;
  private readonly maxWeeklyReviewGoal = 1400;
  private readonly allLevels: CEFRLevel[] = [
    CEFRLevel.A1,
    CEFRLevel.A2,
    CEFRLevel.B1,
    CEFRLevel.B2,
    CEFRLevel.C1,
    CEFRLevel.C2,
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfigService,
    private readonly rewardsService: RewardsService,
    private readonly vocabularyEmbeddingService: VocabularyEmbeddingService,
  ) {}

  async getDaily(query: GetDailyQueryDto): Promise<DailyStudyResponseDto> {
    const today = new Date();
    const uiLang = query.lang ?? 'en';
    const learningLang = query.learningLang ?? 'de';
    const studyConfig = await this.appConfig.getStudyConfig();
    const enabledLevels = this.normalizeEnabledLevels(studyConfig.enabledLevels);
    const guestLevel = studyConfig.guestLevel ?? enabledLevels[0] ?? CEFRLevel.A1;

    const isGuest = !query.userId || query.userId.startsWith('g-');
    const guestId = isGuest ? query.userId ?? undefined : undefined;
    const resolvedUserId = isGuest ? undefined : await this.resolveUserId(query.userId);
    const settings = isGuest
      ? {
          ...this.buildDefaultSettings(studyConfig, guestLevel),
          dailyNewWords: studyConfig.guestDailyNewWords,
        }
      : await this.getSettings({
          userId: resolvedUserId,
          preferredLevel: query.level ?? undefined,
        });
    const requestedLevel = query.level ?? settings.preferredLevel ?? guestLevel;
    const level = isGuest
      ? guestLevel
      : this.resolveAllowedLevel(requestedLevel, enabledLevels, guestLevel);

    const requestedLimit = query.limit ?? 24;
    const dailyLimit = isGuest
      ? Math.max(1, Math.min(studyConfig.guestDailyNewWords, requestedLimit))
      : Math.max(1, Math.min(settings.dailyNewWords ?? requestedLimit, requestedLimit));
    let availableSlots = dailyLimit;
    let seenToday = 0;
    const registrationRequired = isGuest && !!query.level && query.level !== guestLevel;
    const registrationReason = registrationRequired
      ? `Guest mode is limited to level ${guestLevel}. Register or log in to unlock more levels.`
      : undefined;

    const includeProgress: Prisma.VocabularyInclude = {
      translations: {
        where: { languageCode: uiLang },
        orderBy: { updatedAt: 'desc' },
        take: 1,
      },
      ...(resolvedUserId
        ? {
            progresses: {
              where: { userId: resolvedUserId },
              orderBy: { updatedAt: 'desc' as const },
              take: 1,
            },
          }
        : guestId
          ? {
              progresses: {
                where: { guestId },
                orderBy: { updatedAt: 'desc' as const },
                take: 1,
              },
            }
          : {}),
    };

    // If the guest already studied their quota today, short-circuit with a registration prompt
    if (isGuest && guestId) {
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);
      seenToday = await this.prisma.vocabularyProgress.count({
        where: { guestId, lastSeenAt: { gte: startOfDay } },
      });
      if (seenToday >= dailyLimit) {
        return {
          cards: [],
          due: [],
          schedule: {
            month: today.getMonth() + 1,
            day: today.getDate(),
            level,
            total: 0,
            due: 0,
          },
          settings,
          isGuest,
          registrationRequired: true,
          registrationReason:
            registrationReason ??
            `Daily guest limit of ${dailyLimit} words reached. Register or log in for more.`,
          dailyLimit,
          returnedCount: 0,
        };
      }
      availableSlots = Math.max(0, dailyLimit - seenToday);
    }

    const vocabulary = await this.prisma.vocabulary.findMany({
      where: {
        level,
        languageCode: learningLang,
        moderationStatus: VocabularyModerationStatus.APPROVED,
        ...(query.setId
          ? {
              setItems: {
                some: {
                  setId: query.setId,
                },
              },
            }
          : {}),
      },
      orderBy: [{ rank: 'asc' }],
      take: availableSlots,
      include: includeProgress,
    });

    const cards = vocabulary.map((item) => {
      const progress = resolvedUserId
        ? (item as typeof item & { progresses?: VocabularyProgress[] }).progresses?.[0]
        : guestId
          ? (item as typeof item & { progresses?: VocabularyProgress[] }).progresses?.[0]
          : undefined;
      const translation = (item as typeof item & { translations?: VocabularyTranslation[] }).translations?.[0];
      return this.toCardDto(item, progress, translation);
    });

    const now = new Date();

    const filteredCards = cards.filter((card) => {
      const outcome = card.progress?.reviewOutcome;
      const nextAt = card.progress?.nextReviewAt ? new Date(card.progress.nextReviewAt) : null;
      const visits = card.progress?.visits ?? 0;
      const passCadenceLength = studyConfig.passCadenceDays.length || 4;

      // Skip mastered/easy cards (no next review and enough passes)
      if (outcome === ReviewOutcome.SKIP) return false;
      if (outcome === ReviewOutcome.PASS && !nextAt && visits > passCadenceLength) return false;

      if (outcome === ReviewOutcome.PASS && nextAt && nextAt > now) return false;
      if (outcome === ReviewOutcome.RETRY && nextAt && nextAt > now) return false;

      return true;
    });

    const due = filteredCards.filter((card) => {
      if (!card.progress) return false;
      if (card.progress.status === StudyStatus.DUE) return true;
      if (card.progress.nextReviewAt) {
        return new Date(card.progress.nextReviewAt) <= now;
      }
      return false;
    });

    const guestLimitReached =
      isGuest && filteredCards.length === 0 && cards.length >= dailyLimit;

    return {
      cards: filteredCards,
      due,
      schedule: {
        month: today.getMonth() + 1,
        day: today.getDate(),
        level,
        total: filteredCards.length,
        due: due.length,
      },
      settings,
      isGuest,
      registrationRequired: registrationRequired || guestLimitReached,
      registrationReason:
        registrationRequired || guestLimitReached
          ? registrationReason ?? 'Daily guest limit reached. Register to continue.'
          : undefined,
      dailyLimit,
      returnedCount: cards.length,
    };
  }

  async recordReview(dto: RecordReviewDto): Promise<VocabularyProgressDto> {
    const isGuest = !dto.userId || dto.userId.startsWith('g-');
    const guestId = isGuest ? dto.userId ?? undefined : undefined;
    const resolvedUserId = isGuest ? undefined : await this.resolveUserId(dto.userId);
    const studyConfig = await this.appConfig.getStudyConfig();
    const vocabulary = await this.prisma.vocabulary.findUnique({
      where: { id: dto.vocabularyId },
    });
    if (!vocabulary) {
      throw new NotFoundException('Vocabulary not found');
    }

    const now = new Date();
    const existingProgress = resolvedUserId
      ? await this.prisma.vocabularyProgress.findUnique({
          where: {
            vocabularyId_userId: {
              vocabularyId: dto.vocabularyId,
              userId: resolvedUserId,
            },
          },
        })
      : guestId
        ? await this.prisma.vocabularyProgress.findUnique({
            where: {
              vocabularyId_guestId: {
                vocabularyId: dto.vocabularyId,
                guestId,
              },
            },
          })
        : null;

    const visits = (existingProgress?.visits ?? 0) + 1;
    const nextReviewAt = this.computeNextReview(
      dto.outcome,
      now,
      visits,
      studyConfig.retryDelayMinutes,
      studyConfig.passCadenceDays,
    );
    const status = this.resolveStatusFromOutcome(
      dto.outcome,
      visits,
      studyConfig.passCadenceDays.length || 4,
    );

    if (!resolvedUserId && !guestId) {
      return {
        status,
        lastSeenAt: now.toISOString(),
        nextReviewAt: nextReviewAt?.toISOString(),
        reviewOutcome: dto.outcome,
        visits: 1,
      };
    }

    const progress = await this.prisma.vocabularyProgress.upsert({
      where: resolvedUserId
        ? {
            vocabularyId_userId: {
              vocabularyId: dto.vocabularyId,
              userId: resolvedUserId,
            },
          }
        : {
            vocabularyId_guestId: {
              vocabularyId: dto.vocabularyId,
              guestId: guestId!,
            },
          },
      create: {
        vocabularyId: dto.vocabularyId,
        userId: resolvedUserId,
        guestId: resolvedUserId ? undefined : guestId,
        status,
        lastSeenAt: now,
        nextReviewAt,
        reviewOutcome: dto.outcome,
        visits,
      },
      update: {
        status,
        lastSeenAt: now,
        nextReviewAt,
        reviewOutcome: dto.outcome,
        visits,
      },
    });

    await this.prisma.reviewEvent.create({
      data: {
        vocabularyId: dto.vocabularyId,
        userId: resolvedUserId,
        guestId: resolvedUserId ? undefined : guestId,
        outcome: dto.outcome,
        uiLanguageCode: dto.lang ?? undefined,
        learningLanguageCode: dto.learningLang ?? vocabulary.languageCode,
        vocabularyLevel: vocabulary.level,
        reviewedAt: now,
      },
    });

    await this.prisma.vocabulary.update({
      where: { id: dto.vocabularyId },
      data: {},
    });

    if (resolvedUserId) {
      await this.rewardsService.recordReviewActivity(resolvedUserId, dto.outcome);
    }

    return this.toProgressDto(progress);
  }

  async getSettings(query: GetSettingsQueryDto): Promise<StudySettingsDto> {
    if (!query.userId || query.userId.startsWith('g-')) {
      throw new UnauthorizedException('Settings are only available for authenticated users');
    }

    const studyConfig = await this.appConfig.getStudyConfig();
    const enabledLevels = this.normalizeEnabledLevels(studyConfig.enabledLevels);
    const fallbackLevel = this.resolveAllowedLevel(
      query.preferredLevel ?? enabledLevels[0] ?? CEFRLevel.A1,
      enabledLevels,
      enabledLevels[0] ?? CEFRLevel.A1,
    );

    const settings = await this.prisma.studySetting.findUnique({
      where: { userId: query.userId },
    });

    if (!settings) {
      return this.buildDefaultSettings(studyConfig, fallbackLevel);
    }

    return {
      preferredLevel: this.resolveAllowedLevel(settings.preferredLevel, enabledLevels, fallbackLevel),
      dailyNewWords: this.clamp(settings.dailyNewWords, 1, studyConfig.maxDailyNewWords),
      dailyReviewLimit: this.clamp(settings.dailyReviewLimit, 1, studyConfig.maxDailyReviewLimit),
      weeklyReviewGoal: this.clamp(
        settings.weeklyReviewGoal,
        1,
        this.maxWeeklyReviewGoal,
      ),
      notificationsEnabled: settings.notificationsEnabled,
    };
  }

  async upsertSettings(dto: UpsertSettingsDto): Promise<StudySettingsDto> {
    if (!dto.userId || dto.userId.startsWith('g-')) {
      throw new UnauthorizedException('Settings are only available for authenticated users');
    }
    const resolvedUserId = await this.resolveUserId(dto.userId);
    const studyConfig = await this.appConfig.getStudyConfig();
    const enabledLevels = this.normalizeEnabledLevels(studyConfig.enabledLevels);
    const fallbackLevel = enabledLevels[0] ?? CEFRLevel.A1;
    const preferredLevel = this.resolveAllowedLevel(dto.preferredLevel, enabledLevels, fallbackLevel);
    const dailyNewWords = this.clamp(dto.dailyNewWords, 1, studyConfig.maxDailyNewWords);
    const dailyReviewLimit = this.clamp(dto.dailyReviewLimit, 1, studyConfig.maxDailyReviewLimit);
    const weeklyReviewGoal = this.clamp(
      dto.weeklyReviewGoal,
      1,
      this.maxWeeklyReviewGoal,
    );

    const saved = await this.prisma.studySetting.upsert({
      where: { userId: resolvedUserId },
      update: {
        preferredLevel,
        dailyNewWords,
        dailyReviewLimit,
        weeklyReviewGoal,
        notificationsEnabled: dto.notificationsEnabled,
      },
      create: {
        userId: resolvedUserId,
        preferredLevel,
        dailyNewWords,
        dailyReviewLimit,
        weeklyReviewGoal,
        notificationsEnabled: dto.notificationsEnabled,
      },
    });

    return saved;
  }

  async getUserStats(userId: string, timezone?: string): Promise<UserStatsDto> {
    const resolvedUserId = await this.resolveUserId(userId);
    const resolvedTimezone = this.resolveTimezone(timezone);

    if (!resolvedUserId) {
      return this.buildEmptyStats(userId ?? 'guest');
    }
    const [passed, retried, totalSeen, settings, dailyReviewRows, wallet] = await Promise.all([
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId, reviewOutcome: ReviewOutcome.PASS },
      }),
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId, reviewOutcome: ReviewOutcome.RETRY },
      }),
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId },
      }),
      this.prisma.studySetting.findUnique({
        where: { userId: resolvedUserId },
        select: { weeklyReviewGoal: true },
      }),
      this.prisma.$queryRaw<{ day: string; reviews: bigint }[]>`
        SELECT
          to_char(("reviewedAt" AT TIME ZONE ${resolvedTimezone})::date, 'YYYY-MM-DD') AS day,
          count(*)::bigint AS reviews
        FROM "ReviewEvent"
        WHERE "userId" = ${resolvedUserId}::uuid
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      this.rewardsService.getWalletByUserId(resolvedUserId),
    ]);

    const weeklyTarget = this.clamp(
      settings?.weeklyReviewGoal ?? this.defaultWeeklyReviewGoal,
      1,
      this.maxWeeklyReviewGoal,
    );
    const days = dailyReviewRows.map((row) => row.day);
    const totalReviews = dailyReviewRows.reduce(
      (sum, row) => sum + Number(row.reviews || 0n),
      0,
    );
    const currentStreak = this.computeCurrentStreak(days, resolvedTimezone);
    const longestStreak = this.computeLongestStreak(days);
    const { startEpochDay: weekStartEpochDay, endEpochDay: weekEndEpochDay } =
      this.getCurrentWeekRange(resolvedTimezone);
    let weeklyCompleted = 0;
    let activeDaysThisWeek = 0;

    for (const row of dailyReviewRows) {
      const epochDay = this.dateKeyToEpochDay(row.day);
      if (epochDay < weekStartEpochDay || epochDay > weekEndEpochDay) continue;
      const dayCount = Number(row.reviews || 0n);
      weeklyCompleted += dayCount;
      if (dayCount > 0) activeDaysThisWeek += 1;
    }

    const weeklyRemaining = Math.max(0, weeklyTarget - weeklyCompleted);
    const weeklyCompletionRate = weeklyTarget
      ? Math.min(100, Math.round((weeklyCompleted / weeklyTarget) * 100))
      : 0;
    const lastActiveDate = days.length ? days[days.length - 1] : undefined;
    const badges = this.buildBadges({
      longestStreak,
      totalReviews,
      weeklyCompleted,
      weeklyTarget,
    });

    return {
      userId: resolvedUserId,
      passed,
      retried,
      totalSeen,
      totalReviews,
      currentStreak,
      longestStreak,
      activeDaysThisWeek,
      weeklyTarget,
      weeklyCompleted,
      weeklyRemaining,
      weeklyCompletionRate,
      lastActiveDate,
      badges,
      activityPoints: wallet.activityPoints,
      aiTokens: wallet.aiTokens,
      pointsToNextBonus: wallet.pointsToNextBonus,
      nextBonusAtPoints: wallet.nextBonusAtPoints,
      pointsPerBonusCycle: wallet.pointsPerBonusCycle,
      bonusTokensPerCycle: wallet.bonusTokensPerCycle,
    };
  }

  async semanticSearch(query: SemanticSearchQueryDto) {
    const term = query.q.trim();
    const learningLang = (query.learningLang ?? 'de').trim().toLowerCase().slice(0, 10);
    const uiLang = (query.lang ?? 'en').trim().toLowerCase().slice(0, 10);
    const limit = this.clamp(query.limit ?? 20, 1, 50);

    const keywordCandidates = await this.prisma.vocabulary.findMany({
      where: {
        languageCode: learningLang,
        moderationStatus: VocabularyModerationStatus.APPROVED,
        ...(query.level ? { level: query.level } : {}),
        OR: [
          { word: { contains: term, mode: 'insensitive' } },
          { lemma: { contains: term, mode: 'insensitive' } },
          { example: { contains: term, mode: 'insensitive' } },
          {
            translations: {
              some: {
                languageCode: uiLang,
                OR: [
                  { definition: { contains: term, mode: 'insensitive' } },
                  { example: { contains: term, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      },
      orderBy: [{ rank: 'asc' }],
      take: limit * 3,
      include: {
        translations: {
          where: { languageCode: uiLang },
          orderBy: { updatedAt: 'desc' },
          take: 1,
        },
      },
    });

    type SemanticRow = {
      id: string;
      rank: number;
      word: string;
      lemma: string;
      pos: PosTag;
      pronunciation: string | null;
      grammar: string | null;
      example: string | null;
      level: CEFRLevel;
      notes: string | null;
      languageCode: string;
      translation: string | null;
      translationExample: string | null;
      semanticScore: number;
    };

    let semanticRows: SemanticRow[] = [];
    const queryEmbedding = await this.vocabularyEmbeddingService.embedText(term);
    if (queryEmbedding?.length) {
      const vectorLiteral = `[${queryEmbedding.map((value) => Number(value).toFixed(8)).join(',')}]`;
      const levelFilter = query.level
        ? Prisma.sql`AND v.level = ${query.level}::"CEFRLevel"`
        : Prisma.empty;
      try {
        semanticRows = await this.prisma.$queryRaw<SemanticRow[]>(
          Prisma.sql`
            SELECT
              v.id,
              v.rank,
              v.word,
              v.lemma,
              v.pos,
              v.pronunciation,
              v.grammar,
              v.example,
              v.level,
              v.notes,
              v."languageCode" as "languageCode",
              vt.definition as translation,
              vt.example as "translationExample",
              (1 - (v."embedding" <=> ${vectorLiteral}::vector))::float8 as "semanticScore"
            FROM "Vocabulary" v
            LEFT JOIN "VocabularyTranslation" vt
              ON vt."vocabularyId" = v.id
             AND vt."languageCode" = ${uiLang}
            WHERE v."languageCode" = ${learningLang}
              AND v."moderationStatus" = ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"
              AND v."embedding" IS NOT NULL
              ${levelFilter}
            ORDER BY v."embedding" <=> ${vectorLiteral}::vector ASC
            LIMIT ${limit * 4}
          `,
        );
      } catch {
        semanticRows = [];
      }
    }

    const merged = new Map<
      string,
      {
        item: VocabularyCardDto;
        semanticScore: number;
        keywordScore: number;
      }
    >();

    for (const row of semanticRows) {
      merged.set(row.id, {
        item: {
          id: row.id,
          rank: row.rank,
          word: row.word,
          lemma: row.lemma,
          pos: row.pos,
          pronunciation: row.pronunciation,
          grammar: row.grammar,
          example: row.translationExample ?? row.example ?? undefined,
          translation: row.translation ?? undefined,
          level: row.level,
          notes: row.notes,
          languageCode: row.languageCode,
        },
        semanticScore: this.clamp(row.semanticScore ?? 0, 0, 1),
        keywordScore: 0,
      });
    }

    for (const candidate of keywordCandidates) {
      const translation = candidate.translations?.[0];
      const keywordScore = this.computeKeywordScore(term, candidate.word, candidate.lemma, translation?.definition);
      const existing = merged.get(candidate.id);
      if (existing) {
        existing.keywordScore = Math.max(existing.keywordScore, keywordScore);
        continue;
      }

      merged.set(candidate.id, {
        item: this.toCardDto(candidate, undefined, translation),
        semanticScore: 0,
        keywordScore,
      });
    }

    const ranked = [...merged.values()]
      .map((entry) => {
        const hybridScore = entry.semanticScore * 0.75 + entry.keywordScore * 0.25;
        const source =
          entry.semanticScore > 0 && entry.keywordScore > 0
            ? 'hybrid'
            : entry.semanticScore > 0
              ? 'semantic'
              : 'keyword';
        return {
          ...entry.item,
          matchScore: Number(hybridScore.toFixed(4)),
          matchSource: source,
        };
      })
      .sort((left, right) => right.matchScore - left.matchScore || left.rank - right.rank)
      .slice(0, limit);

    return {
      query: term,
      learningLanguageCode: learningLang,
      uiLanguageCode: uiLang,
      usedSemantic: semanticRows.length > 0,
      items: ranked,
    };
  }

  private computeNextReview(
    outcome: ReviewOutcome,
    now: Date,
    visits: number,
    retryDelayMinutes: number,
    passCadenceDays: number[],
  ): Date | null {
    if (outcome === ReviewOutcome.RETRY) {
      return new Date(now.getTime() + retryDelayMinutes * 60 * 1000);
    }

    if (outcome === ReviewOutcome.PASS) {
      const cadence = passCadenceDays.length ? passCadenceDays : [1, 3, 7, 14];
      const stage = Math.min(visits - 1, cadence.length - 1);
      if (visits > cadence.length) {
        return null;
      }
      return new Date(now.getTime() + cadence[stage] * 24 * 60 * 60 * 1000);
    }

    return null;
  }

  private resolveStatusFromOutcome(
    outcome: ReviewOutcome,
    visits: number,
    passCadenceLength: number,
  ): StudyStatus {
    if (outcome === ReviewOutcome.RETRY) {
      return StudyStatus.DUE;
    }

    if (outcome === ReviewOutcome.SKIP) {
      return StudyStatus.MASTERED;
    }

    const mastered = visits > passCadenceLength;
    return mastered ? StudyStatus.MASTERED : StudyStatus.IN_REVIEW;
  }

  private buildDefaultSettings(
    studyConfig: Awaited<ReturnType<AppConfigService['getStudyConfig']>>,
    preferredLevel: CEFRLevel,
  ): StudySettingsDto {
    return {
      preferredLevel,
      dailyNewWords: studyConfig.defaultDailyNewWords,
      dailyReviewLimit: studyConfig.defaultDailyReviewLimit,
      weeklyReviewGoal: this.defaultWeeklyReviewGoal,
      notificationsEnabled: true,
    };
  }

  private normalizeEnabledLevels(levels: CEFRLevel[]) {
    const enabled = new Set(levels);
    const ordered = this.allLevels.filter((level) => enabled.has(level));
    return ordered.length ? ordered : [CEFRLevel.A1];
  }

  private resolveAllowedLevel(level: CEFRLevel, enabledLevels: CEFRLevel[], fallback: CEFRLevel) {
    return enabledLevels.includes(level) ? level : fallback;
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  private buildEmptyStats(userId: string): UserStatsDto {
    const weeklyTarget = this.defaultWeeklyReviewGoal;
    return {
      userId,
      passed: 0,
      retried: 0,
      totalSeen: 0,
      totalReviews: 0,
      currentStreak: 0,
      longestStreak: 0,
      activeDaysThisWeek: 0,
      weeklyTarget,
      weeklyCompleted: 0,
      weeklyRemaining: weeklyTarget,
      weeklyCompletionRate: 0,
      badges: this.buildBadges({
        longestStreak: 0,
        totalReviews: 0,
        weeklyCompleted: 0,
        weeklyTarget,
      }),
      activityPoints: 0,
      aiTokens: 0,
      pointsToNextBonus: POINTS_PER_BONUS_CYCLE,
      nextBonusAtPoints: POINTS_PER_BONUS_CYCLE,
      pointsPerBonusCycle: POINTS_PER_BONUS_CYCLE,
      bonusTokensPerCycle: BONUS_TOKENS_PER_CYCLE,
    };
  }

  private resolveTimezone(timezone?: string): string {
    if (!timezone) return 'UTC';
    try {
      Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
      return timezone;
    } catch {
      return 'UTC';
    }
  }

  private getDateKeyForTimezone(date: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
    const month = parts.find((part) => part.type === 'month')?.value ?? '01';
    const day = parts.find((part) => part.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  }

  private dateKeyToEpochDay(dateKey: string): number {
    const [year, month, day] = dateKey.split('-').map((item) => Number(item));
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  }

  private epochDayToDateKey(epochDay: number): string {
    return new Date(epochDay * 86_400_000).toISOString().slice(0, 10);
  }

  private getCurrentWeekRange(timezone: string) {
    const todayKey = this.getDateKeyForTimezone(new Date(), timezone);
    const todayEpochDay = this.dateKeyToEpochDay(todayKey);
    const dayOfWeek = new Date(`${todayKey}T00:00:00.000Z`).getUTCDay();
    const offsetFromMonday = (dayOfWeek + 6) % 7;
    const startEpochDay = todayEpochDay - offsetFromMonday;
    const endEpochDay = startEpochDay + 6;
    return { startEpochDay, endEpochDay };
  }

  private computeCurrentStreak(activityDays: string[], timezone: string): number {
    if (!activityDays.length) return 0;

    const daySet = new Set(activityDays);
    const todayKey = this.getDateKeyForTimezone(new Date(), timezone);
    let cursor = this.dateKeyToEpochDay(todayKey);
    if (!daySet.has(todayKey)) {
      cursor -= 1;
    }

    let streak = 0;
    while (daySet.has(this.epochDayToDateKey(cursor))) {
      streak += 1;
      cursor -= 1;
    }
    return streak;
  }

  private computeLongestStreak(activityDays: string[]): number {
    if (!activityDays.length) return 0;

    const sorted = [...activityDays].sort();
    let longest = 1;
    let current = 1;

    for (let index = 1; index < sorted.length; index += 1) {
      const previous = this.dateKeyToEpochDay(sorted[index - 1]);
      const next = this.dateKeyToEpochDay(sorted[index]);
      if (next - previous === 1) {
        current += 1;
      } else {
        current = 1;
      }
      if (current > longest) longest = current;
    }

    return longest;
  }

  private buildBadges(input: {
    longestStreak: number;
    totalReviews: number;
    weeklyCompleted: number;
    weeklyTarget: number;
  }): StatsBadgeDto[] {
    const milestones: Array<
      Pick<StatsBadgeDto, 'key' | 'title' | 'description'> & {
        target: number;
        progress: number;
      }
    > = [
      {
        key: 'streak_3',
        title: '3-Day Streak',
        description: 'Study 3 days in a row',
        target: 3,
        progress: input.longestStreak,
      },
      {
        key: 'streak_7',
        title: '7-Day Streak',
        description: 'Study 7 days in a row',
        target: 7,
        progress: input.longestStreak,
      },
      {
        key: 'streak_30',
        title: '30-Day Streak',
        description: 'Study 30 days in a row',
        target: 30,
        progress: input.longestStreak,
      },
      {
        key: 'reviews_100',
        title: '100 Reviews',
        description: 'Complete 100 total reviews',
        target: 100,
        progress: input.totalReviews,
      },
      {
        key: 'weekly_goal',
        title: 'Weekly Goal',
        description: 'Hit your current weekly review goal',
        target: input.weeklyTarget,
        progress: input.weeklyCompleted,
      },
    ];

    return milestones.map((badge) => ({
      ...badge,
      earned: badge.progress >= badge.target,
      progress: Math.min(badge.progress, badge.target),
    }));
  }

  private toCardDto(
    vocabulary: Vocabulary,
    progress?: VocabularyProgress,
    translation?: VocabularyTranslation,
  ): VocabularyCardDto {
    return {
      id: vocabulary.id,
      rank: vocabulary.rank,
      word: vocabulary.word,
      lemma: vocabulary.lemma,
      pos: vocabulary.pos,
      pronunciation: vocabulary.pronunciation,
      grammar: vocabulary.grammar,
      example: translation?.example ?? vocabulary.example ?? undefined,
      translation: translation?.definition ?? undefined,
      level: vocabulary.level,
      notes: vocabulary.notes,
      languageCode: vocabulary.languageCode,
      progress: progress ? this.toProgressDto(progress) : undefined,
    };
  }

  private computeKeywordScore(
    term: string,
    word: string,
    lemma?: string | null,
    translation?: string | null,
  ) {
    const q = term.toLowerCase();
    const w = word.toLowerCase();
    const l = (lemma ?? '').toLowerCase();
    const t = (translation ?? '').toLowerCase();

    if (w === q || l === q || t === q) return 1;
    if (w.startsWith(q) || l.startsWith(q) || t.startsWith(q)) return 0.9;
    if (w.includes(q) || l.includes(q) || t.includes(q)) return 0.75;
    return 0.5;
  }

  private toProgressDto(progress: VocabularyProgress): VocabularyProgressDto {
    return {
      status: progress.status,
      lastSeenAt: progress.lastSeenAt?.toISOString(),
      nextReviewAt: progress.nextReviewAt?.toISOString(),
      reviewOutcome: progress.reviewOutcome ?? undefined,
      visits: progress.visits,
    };
  }

  private async resolveUserId(userId?: string): Promise<string | undefined> {
    if (userId) {
      if (userId.startsWith('g-')) {
        return undefined;
      }
      // Avoid transient duplicates when multiple requests initialize the same user concurrently
      const existing = await this.prisma.user.findUnique({ where: { id: userId } });
      if (existing) return existing.id;
      try {
        const created = await this.prisma.user.create({
          data: {
            id: userId,
            email: `${userId}@local.wort`,
            name: 'Learner',
            firstName: 'Guest',
            lastName: 'User',
            status: 'ACTIVE',
            role: 'USER',
            rewardWallet: {
              create: {},
            },
          },
        });
        return created.id;
      } catch (error: any) {
        // If another request created the same id in the meantime, reuse it
        if (error?.code === 'P2002') {
          const found = await this.prisma.user.findUnique({ where: { id: userId } });
          return found?.id;
        }
        throw error;
      }
    }

    const demoUser = await this.prisma.user.upsert({
      where: { email: this.demoEmail },
      update: {
        name: 'Demo Learner',
        firstName: 'Demo',
        lastName: 'Learner',
        status: 'ACTIVE',
        role: 'USER',
      },
      create: {
        email: this.demoEmail,
        name: 'Demo Learner',
        firstName: 'Demo',
        lastName: 'Learner',
        status: 'ACTIVE',
        role: 'USER',
        rewardWallet: {
          create: {},
        },
      },
    });

    return demoUser.id;
  }
}
