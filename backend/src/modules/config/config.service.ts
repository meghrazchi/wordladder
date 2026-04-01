import { BadRequestException, Injectable } from '@nestjs/common';
import { CEFRLevel } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  LanguageDto,
  LanguageUpdateItemDto,
  UpdateLanguagesDto,
} from './dto/language.dto';
import { StudyConfigDto, UpdateStudyConfigDto } from './dto/study-config.dto';

@Injectable()
export class ConfigService {
  private readonly allLevels: CEFRLevel[] = [
    CEFRLevel.A1,
    CEFRLevel.A2,
    CEFRLevel.B1,
    CEFRLevel.B2,
    CEFRLevel.C1,
    CEFRLevel.C2,
  ];
  private readonly defaultLanguages = [
    { code: 'ar', label: 'العربية' },
    { code: 'de', label: 'Deutsch' },
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Español' },
    { code: 'fa', label: 'فارسی' },
    { code: 'fr', label: 'Français' },
  ];

  constructor(private readonly prisma: PrismaService) {}

  async getLanguages(): Promise<LanguageDto[]> {
    await this.ensureDefaultLanguages();
    const langs = await (this.prisma as any).languageConfig.findMany({
      orderBy: { code: 'asc' },
    });
    return langs.map((lang) => ({
      code: lang.code,
      label: lang.label,
      active: lang.active,
    }));
  }

  async updateLanguages(payload: UpdateLanguagesDto): Promise<LanguageDto[]> {
    await this.ensureDefaultLanguages();
    const codes = payload.languages.map((l: LanguageUpdateItemDto) => l.code);
    await this.prisma.$transaction(
      payload.languages.map((lang: LanguageUpdateItemDto) =>
        (this.prisma as any).languageConfig.upsert({
          where: { code: lang.code },
          update: {
            label: lang.label?.trim() || lang.code,
            active: lang.active,
          },
          create: {
            code: lang.code,
            label: lang.label?.trim() || lang.code,
            active: lang.active,
          },
        }),
      ),
    );
    const langs = await (this.prisma as any).languageConfig.findMany({
      where: { code: { in: codes } },
    });
    return langs.map((lang) => ({
      code: lang.code,
      label: lang.label,
      active: lang.active,
    }));
  }

  async getStudyConfig(): Promise<StudyConfigDto> {
    const config = await this.ensureStudyConfig();
    const enabledLevels = this.normalizeEnabledLevels(config.enabledLevels);
    const featuredSets = await this.loadFeaturedSets(config.featuredSetIds);

    return {
      enabledLevels,
      guestLevel: enabledLevels[0] ?? CEFRLevel.A1,
      guestDailyNewWords: config.guestDailyNewWords,
      defaultDailyNewWords: config.defaultDailyNewWords,
      maxDailyNewWords: config.maxDailyNewWords,
      defaultDailyReviewLimit: config.defaultDailyReviewLimit,
      maxDailyReviewLimit: config.maxDailyReviewLimit,
      retryDelayMinutes: config.retryDelayMinutes,
      passCadenceDays: config.passCadenceDays.length
        ? config.passCadenceDays
        : [1, 3, 7, 14],
      featuredSetIds: config.featuredSetIds,
      featuredSets,
    };
  }

  async updateStudyConfig(
    payload: UpdateStudyConfigDto,
  ): Promise<StudyConfigDto> {
    const enabledLevels = this.normalizeEnabledLevels(payload.enabledLevels);
    if (!enabledLevels.length) {
      throw new BadRequestException(
        'At least one CEFR level must remain enabled',
      );
    }
    if (payload.defaultDailyNewWords > payload.maxDailyNewWords) {
      throw new BadRequestException(
        'Default daily words cannot exceed the max daily words',
      );
    }
    if (payload.defaultDailyReviewLimit > payload.maxDailyReviewLimit) {
      throw new BadRequestException(
        'Default review limit cannot exceed the max review limit',
      );
    }

    const featuredSetIds = [
      ...new Set((payload.featuredSetIds ?? []).filter(Boolean)),
    ];
    if (featuredSetIds.length) {
      const count = await this.prisma.vocabularySet.count({
        where: { id: { in: featuredSetIds } },
      });
      if (count !== featuredSetIds.length) {
        throw new BadRequestException(
          'One or more featured deck ids are invalid',
        );
      }
    }

    await this.prisma.studyConfig.upsert({
      where: { id: 'default' },
      update: {
        enabledLevels,
        guestDailyNewWords: payload.guestDailyNewWords,
        defaultDailyNewWords: payload.defaultDailyNewWords,
        maxDailyNewWords: payload.maxDailyNewWords,
        defaultDailyReviewLimit: payload.defaultDailyReviewLimit,
        maxDailyReviewLimit: payload.maxDailyReviewLimit,
        retryDelayMinutes: payload.retryDelayMinutes,
        passCadenceDays: payload.passCadenceDays,
        featuredSetIds,
      },
      create: {
        id: 'default',
        enabledLevels,
        guestDailyNewWords: payload.guestDailyNewWords,
        defaultDailyNewWords: payload.defaultDailyNewWords,
        maxDailyNewWords: payload.maxDailyNewWords,
        defaultDailyReviewLimit: payload.defaultDailyReviewLimit,
        maxDailyReviewLimit: payload.maxDailyReviewLimit,
        retryDelayMinutes: payload.retryDelayMinutes,
        passCadenceDays: payload.passCadenceDays,
        featuredSetIds,
      },
    });

    return this.getStudyConfig();
  }

  private async ensureStudyConfig() {
    const existing = await this.prisma.studyConfig.findUnique({
      where: { id: 'default' },
    });
    if (existing) return existing;

    return this.prisma.studyConfig.create({
      data: { id: 'default' },
    });
  }

  private normalizeEnabledLevels(levels: CEFRLevel[]) {
    const unique = new Set(levels);
    return this.allLevels.filter((level) => unique.has(level));
  }

  private async loadFeaturedSets(ids: string[]) {
    if (!ids.length) return [];

    const sets = await this.prisma.vocabularySet.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        slug: true,
        languageCode: true,
        levelHint: true,
        description: true,
        _count: {
          select: {
            items: true,
          },
        },
      },
    });

    const byId = new Map(sets.map((set) => [set.id, set]));
    return ids
      .map((id) => byId.get(id))
      .filter((set): set is NonNullable<typeof set> => Boolean(set))
      .map((set) => ({
        id: set.id,
        name: set.name,
        slug: set.slug,
        languageCode: set.languageCode,
        levelHint: set.levelHint ?? null,
        description: set.description ?? null,
        itemCount: set._count.items,
      }));
  }

  private async ensureDefaultLanguages() {
    await this.prisma.$transaction(
      this.defaultLanguages.map((lang) =>
        (this.prisma as any).languageConfig.upsert({
          where: { code: lang.code },
          update: {},
          create: {
            code: lang.code,
            label: lang.label,
            active: true,
          },
        }),
      ),
    );
  }
}
