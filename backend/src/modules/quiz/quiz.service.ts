import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CEFRLevel,
  Prisma,
  QuizAttemptStatus,
  QuizMode,
  Vocabulary,
  VocabularyModerationStatus,
  VocabularyTranslation,
} from '@prisma/client';
import {
  FinishQuizDto,
  QuizHistoryQueryDto,
  QuizLimitQueryDto,
  StartQuizDto,
} from './dto/quiz.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { RewardsService } from '../rewards/rewards.service';

type QuizQuestionSnapshot = {
  questionIndex: number;
  vocabularyId: string;
  prompt: string;
  correctAnswer: string;
  options?: string[];
};

@Injectable()
export class QuizService {
  private readonly maxDailyAttempts = 5;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rewardsService: RewardsService,
  ) {}

  async startQuiz(dto: StartQuizDto) {
    const userId = await this.resolveUserId(dto.userId);
    const timezone = this.resolveTimezone(dto.timezone);

    const usedToday = await this.countAttemptsToday(userId, timezone);
    if (usedToday >= this.maxDailyAttempts) {
      throw new BadRequestException('Daily quiz limit reached (max 5 attempts per day).');
    }

    const learningLanguageCode = dto.learningLang ?? 'de';
    const uiLanguageCode = dto.lang ?? 'en';
    const translationLanguagePriority = this.uniqueValues([uiLanguageCode, 'en']);
    const preferredVocabularyIds = this.uniqueValues(dto.vocabularyIds ?? []);
    let source: 'deck' | 'pool' | 'pool-fallback' = 'pool';
    let warning: string | undefined;
    let normalizedCandidates = preferredVocabularyIds.length
      ? await this.findCandidatesByVocabularyIds(
          preferredVocabularyIds,
          translationLanguagePriority,
        )
      : [];

    if (preferredVocabularyIds.length && normalizedCandidates.length) {
      source = 'deck';
    } else {
      const pooledCandidates = await this.findCandidatePool({
        level: dto.level,
        learningLanguageCode,
        setId: dto.setId,
        translationLanguagePriority,
      });

      if (preferredVocabularyIds.length) {
        source = 'pool-fallback';
        if (pooledCandidates.length) {
          warning =
            'Deck words were not quiz-ready, so the quiz used vocabulary pool words for this level.';
        }
      } else {
        source = 'pool';
      }

      normalizedCandidates = pooledCandidates;
    }

    if (!normalizedCandidates.length) {
      throw new BadRequestException(
        `Not enough vocabulary for this level/mode. Found 0 usable items for level ${dto.level}.`,
      );
    }

    const resolvedQuestionCount = Math.min(dto.questionCount, normalizedCandidates.length);
    const questions = this.buildQuestions(normalizedCandidates, dto.mode, resolvedQuestionCount);

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        userId,
        level: dto.level,
        mode: dto.mode,
        questionCount: questions.length,
        timezone,
        uiLanguageCode,
        learningLanguageCode,
        questionsJson: questions as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      attemptId: attempt.id,
      mode: attempt.mode,
      level: attempt.level,
      questionCount: attempt.questionCount,
      requestedQuestionCount: dto.questionCount,
      usedToday: usedToday + 1,
      dailyLimit: this.maxDailyAttempts,
      remainingToday: Math.max(0, this.maxDailyAttempts - usedToday - 1),
      source,
      warning,
      questions: questions.map((question) => this.toPublicQuestion(question)),
    };
  }

  async finishQuiz(attemptId: string, dto: FinishQuizDto) {
    const userId = await this.resolveUserId(dto.userId);

    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
    });

    if (!attempt || attempt.userId !== userId) {
      throw new NotFoundException('Quiz attempt not found');
    }
    if (attempt.status !== QuizAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Quiz attempt is already finished');
    }

    const questions = this.parseQuestions(attempt.questionsJson);
    const answerMap = new Map(dto.answers.map((answer) => [answer.questionIndex, answer]));

    const answersPayload = questions.map((question) => {
      const submitted = answerMap.get(question.questionIndex);
      const selectedAnswer = submitted?.answer?.trim() || null;
      const isCorrect = selectedAnswer
        ? this.normalizeForMatch(selectedAnswer) ===
          this.normalizeForMatch(question.correctAnswer)
        : false;

      return {
        questionIndex: question.questionIndex,
        vocabularyId: question.vocabularyId,
        prompt: question.prompt,
        correctAnswer: question.correctAnswer,
        selectedAnswer,
        isCorrect,
        responseMs: submitted?.responseMs,
      };
    });

    const correctCount = answersPayload.filter((answer) => answer.isCorrect).length;
    const total = questions.length;
    const score = total ? Math.round((correctCount / total) * 100) : 0;
    const accuracy = total ? Number((correctCount / total).toFixed(4)) : 0;
    const finishedAt = new Date();

    await this.prisma.$transaction([
      this.prisma.quizAnswer.createMany({
        data: answersPayload.map((answer) => ({
          attemptId: attempt.id,
          questionIndex: answer.questionIndex,
          vocabularyId: answer.vocabularyId,
          prompt: answer.prompt,
          correctAnswer: answer.correctAnswer,
          selectedAnswer: answer.selectedAnswer,
          isCorrect: answer.isCorrect,
          responseMs: answer.responseMs,
        })),
      }),
      this.prisma.quizAttempt.update({
        where: { id: attempt.id },
        data: {
          status: QuizAttemptStatus.COMPLETED,
          finishedAt,
          durationSec: dto.durationSec ?? null,
          correctCount,
          score,
          accuracy,
        },
      }),
    ]);

    await this.rewardsService.recordQuizCompletion(userId, correctCount, total);

    return {
      attemptId: attempt.id,
      status: QuizAttemptStatus.COMPLETED,
      mode: attempt.mode,
      level: attempt.level,
      questionCount: total,
      correctCount,
      score,
      accuracy,
      durationSec: dto.durationSec ?? null,
      startedAt: attempt.startedAt,
      finishedAt,
      answers: answersPayload,
    };
  }

  async getHistory(query: QuizHistoryQueryDto) {
    const userId = await this.resolveUserId(query.userId);
    const timezone = this.resolveTimezone(query.timezone);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const [total, attempts, usedToday] = await Promise.all([
      this.prisma.quizAttempt.count({ where: { userId } }),
      this.prisma.quizAttempt.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          level: true,
          mode: true,
          questionCount: true,
          correctCount: true,
          score: true,
          accuracy: true,
          status: true,
          durationSec: true,
          startedAt: true,
          finishedAt: true,
          _count: {
            select: {
              answers: true,
            },
          },
        },
      }),
      this.countAttemptsToday(userId, timezone),
    ]);

    return {
      page,
      limit,
      total,
      dailyLimit: this.maxDailyAttempts,
      usedToday,
      remainingToday: Math.max(0, this.maxDailyAttempts - usedToday),
      items: attempts.map((attempt) => ({
        id: attempt.id,
        level: attempt.level,
        mode: attempt.mode,
        questionCount: attempt.questionCount,
        answeredCount: attempt._count.answers,
        correctCount: attempt.correctCount,
        score: attempt.score,
        accuracy: attempt.accuracy,
        status: attempt.status,
        durationSec: attempt.durationSec,
        startedAt: attempt.startedAt,
        finishedAt: attempt.finishedAt,
      })),
    };
  }

  async getAttempt(attemptId: string, userIdRaw: string) {
    const userId = await this.resolveUserId(userIdRaw);

    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: {
          orderBy: { questionIndex: 'asc' },
        },
      },
    });

    if (!attempt || attempt.userId !== userId) {
      throw new NotFoundException('Quiz attempt not found');
    }

    const questions = this.parseQuestions(attempt.questionsJson).map((question) =>
      this.toPublicQuestion(question),
    );

    return {
      id: attempt.id,
      level: attempt.level,
      mode: attempt.mode,
      questionCount: attempt.questionCount,
      correctCount: attempt.correctCount,
      score: attempt.score,
      accuracy: attempt.accuracy,
      status: attempt.status,
      durationSec: attempt.durationSec,
      startedAt: attempt.startedAt,
      finishedAt: attempt.finishedAt,
      questions,
      answers: attempt.answers,
    };
  }

  async getLimit(query: QuizLimitQueryDto) {
    const userId = await this.resolveUserId(query.userId);
    const timezone = this.resolveTimezone(query.timezone);
    const usedToday = await this.countAttemptsToday(userId, timezone);

    return {
      dailyLimit: this.maxDailyAttempts,
      usedToday,
      remainingToday: Math.max(0, this.maxDailyAttempts - usedToday),
      timezone,
    };
  }

  private toCandidate(
    item: Vocabulary & { translations?: Pick<VocabularyTranslation, 'languageCode' | 'definition'>[] },
    translationLanguagePriority: string[],
  ):
    | {
        id: string;
        word: string;
        translation: string;
      }
    | null {
    const usableTranslations = (item.translations ?? [])
      .map((entry) => ({
        languageCode: entry.languageCode,
        definition: entry.definition?.trim(),
      }))
      .filter((entry): entry is { languageCode: string; definition: string } =>
        Boolean(entry.definition),
      );

    const preferredTranslation = translationLanguagePriority
      .map((code) =>
        usableTranslations.find(
          (entry) => entry.languageCode.toLowerCase() === code.toLowerCase(),
        ),
      )
      .find((entry): entry is { languageCode: string; definition: string } => Boolean(entry));

    const translation =
      preferredTranslation?.definition ??
      usableTranslations[0]?.definition ??
      this.getFallbackMeaning(item);

    if (!translation) return null;

    return {
      id: item.id,
      word: item.word,
      translation,
    };
  }

  private async findCandidatePool(params: {
    level: CEFRLevel;
    learningLanguageCode: string;
    setId?: string;
    translationLanguagePriority: string[];
  }) {
    const strategies: Array<{ languageCode?: string; setId?: string }> = [
      { languageCode: params.learningLanguageCode, setId: params.setId },
      ...(params.setId ? [{ languageCode: params.learningLanguageCode }] : []),
      { setId: params.setId },
      {},
    ];
    const seen = new Set<string>();

    for (const strategy of strategies) {
      const key = `${strategy.languageCode ?? '*'}|${strategy.setId ?? '*'}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const candidates = await this.prisma.vocabulary.findMany({
        where: {
          level: params.level,
          moderationStatus: VocabularyModerationStatus.APPROVED,
          ...(strategy.languageCode ? { languageCode: strategy.languageCode } : {}),
          ...(strategy.setId
            ? {
                setItems: {
                  some: {
                    setId: strategy.setId,
                  },
                },
              }
            : {}),
        },
        include: {
          translations: {
            orderBy: { updatedAt: 'desc' },
            select: {
              languageCode: true,
              definition: true,
            },
          },
        },
      });

      const normalized = candidates
        .map((item) => this.toCandidate(item, params.translationLanguagePriority))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      if (normalized.length) return normalized;
    }

    return [];
  }

  private async findCandidatesByVocabularyIds(
    vocabularyIds: string[],
    translationLanguagePriority: string[],
  ) {
    const candidates = await this.prisma.vocabulary.findMany({
      where: {
        id: { in: vocabularyIds },
        moderationStatus: VocabularyModerationStatus.APPROVED,
      },
      include: {
        translations: {
          orderBy: { updatedAt: 'desc' },
          select: {
            languageCode: true,
            definition: true,
          },
        },
      },
    });

    return candidates
      .map((item) => this.toCandidate(item, translationLanguagePriority))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }

  private buildQuestions(
    candidates: Array<{ id: string; word: string; translation: string }>,
    mode: QuizMode,
    questionCount: number,
  ): QuizQuestionSnapshot[] {
    const picked = this.shuffle([...candidates]).slice(0, questionCount);
    const translationPool = this.uniqueValues(candidates.map((item) => item.translation));
    const wordPool = this.uniqueValues(candidates.map((item) => item.word));

    return picked.map((item, index) => {
      if (mode === QuizMode.MCQ_WORD_TO_TRANSLATION) {
        return {
          questionIndex: index,
          vocabularyId: item.id,
          prompt: item.word,
          correctAnswer: item.translation,
          options: this.buildOptions(item.translation, translationPool),
        };
      }

      if (mode === QuizMode.MCQ_TRANSLATION_TO_WORD) {
        return {
          questionIndex: index,
          vocabularyId: item.id,
          prompt: item.translation,
          correctAnswer: item.word,
          options: this.buildOptions(item.word, wordPool),
        };
      }

      if (mode === QuizMode.TYPE_WORD) {
        return {
          questionIndex: index,
          vocabularyId: item.id,
          prompt: item.translation,
          correctAnswer: item.word,
        };
      }

      return {
        questionIndex: index,
        vocabularyId: item.id,
        prompt: item.word,
        correctAnswer: item.translation,
      };
    });
  }

  private buildOptions(correctAnswer: string, pool: string[]) {
    const distractors = this.shuffle(pool.filter((item) => item !== correctAnswer)).slice(0, 3);
    if (!distractors.length) {
      return [correctAnswer];
    }
    return this.shuffle([correctAnswer, ...distractors]);
  }

  private getFallbackMeaning(item: Vocabulary): string | null {
    const cleanedWord = item.word.trim().toLowerCase();
    const candidates = [item.notes, item.example, item.grammar, item.lemma]
      .map((entry) => entry?.trim())
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => entry.replace(/\s+/g, ' '));

    for (const candidate of candidates) {
      if (candidate.toLowerCase() !== cleanedWord) {
        return candidate;
      }
    }

    return null;
  }

  private toPublicQuestion(question: QuizQuestionSnapshot) {
    return {
      questionIndex: question.questionIndex,
      vocabularyId: question.vocabularyId,
      prompt: question.prompt,
      options: question.options,
    };
  }

  private parseQuestions(value: Prisma.JsonValue): QuizQuestionSnapshot[] {
    if (!Array.isArray(value)) {
      throw new BadRequestException('Corrupted quiz questions payload');
    }

    return value.map((question) => {
      const payload = question as QuizQuestionSnapshot;
      if (
        typeof payload?.questionIndex !== 'number' ||
        typeof payload?.vocabularyId !== 'string' ||
        typeof payload?.prompt !== 'string' ||
        typeof payload?.correctAnswer !== 'string'
      ) {
        throw new BadRequestException('Corrupted quiz questions payload');
      }
      return {
        questionIndex: payload.questionIndex,
        vocabularyId: payload.vocabularyId,
        prompt: payload.prompt,
        correctAnswer: payload.correctAnswer,
        options: Array.isArray(payload.options)
          ? payload.options.filter((item): item is string => typeof item === 'string')
          : undefined,
      };
    });
  }

  private normalizeForMatch(value: string) {
    return value
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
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

  private async countAttemptsToday(userId: string, timezone: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*)::bigint as count
      FROM "QuizAttempt"
      WHERE "userId" = ${userId}::uuid
        AND ("startedAt" AT TIME ZONE ${timezone})::date = (now() AT TIME ZONE ${timezone})::date
    `;

    return Number(rows[0]?.count ?? 0n);
  }

  private async resolveUserId(userId: string): Promise<string> {
    if (!userId || userId.startsWith('g-')) {
      throw new UnauthorizedException('Quizzes are available only for authenticated users');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user.id;
  }

  private shuffle<T>(items: T[]): T[] {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
    }
    return items;
  }

  private uniqueValues(items: string[]) {
    return [...new Set(items.filter(Boolean))];
  }
}
