import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  CEFRLevel,
  Prisma,
  ReviewOutcome,
  StudyStatus,
  Vocabulary,
  VocabularyModerationStatus,
  VocabularyProgress,
  VocabularyTranslation,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService as AppConfigService } from '../config/config.service';
import { GetDailyQueryDto } from './dto/get-daily-query.dto';
import { RecordReviewDto } from './dto/record-review.dto';
import {
  DailyStudyResponseDto,
  VocabularyCardDto,
  VocabularyProgressDto,
} from './dto/vocabulary-card.dto';
import { GetSettingsQueryDto, StudySettingsDto, UpsertSettingsDto } from './dto/settings.dto';
import { UserStatsDto } from './dto/stats.dto';

@Injectable()
export class VocabularyService {
  private readonly demoEmail = 'demo@wort.app';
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

    const saved = await this.prisma.studySetting.upsert({
      where: { userId: resolvedUserId },
      update: {
        preferredLevel,
        dailyNewWords,
        dailyReviewLimit,
        notificationsEnabled: dto.notificationsEnabled,
      },
      create: {
        userId: resolvedUserId,
        preferredLevel,
        dailyNewWords,
        dailyReviewLimit,
        notificationsEnabled: dto.notificationsEnabled,
      },
    });

    return saved;
  }

  async getUserStats(userId: string): Promise<UserStatsDto> {
    const resolvedUserId = await this.resolveUserId(userId);
    if (!resolvedUserId) {
      return { userId: userId ?? 'guest', passed: 0, retried: 0, totalSeen: 0 };
    }
    const [passed, retried, total] = await Promise.all([
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId, reviewOutcome: ReviewOutcome.PASS },
      }),
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId, reviewOutcome: ReviewOutcome.RETRY },
      }),
      this.prisma.vocabularyProgress.count({
        where: { userId: resolvedUserId },
      }),
    ]);

    return {
      userId: resolvedUserId,
      passed,
      retried,
      totalSeen: total,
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
      },
    });

    return demoUser.id;
  }
}
