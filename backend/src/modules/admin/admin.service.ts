import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MailerService } from '../../common/mail/mailer.service';
import { CEFRLevel, Prisma, QuizAttemptStatus, QuizMode, UserRole, UserStatus, VocabularyModerationStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { UpdateUserDto } from './dto/update-user.dto';
import { hashPassword } from '../../common/auth/password.util';
import { DEFAULT_BASE_AI_TOKENS, RewardsService } from '../rewards/rewards.service';
import { EmbeddingBackfillFilters, VocabularyEmbeddingService } from '../vocabulary/vocabulary-embedding.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
    private readonly rewardsService: RewardsService,
    private readonly vocabularyEmbeddingService: VocabularyEmbeddingService,
  ) {}

  async stats() {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      pendingUsers,
      disabledUsers,
      adminUsers,
      signups7d,
      signups30d,
      signupsMonthCount,
      vocabTotal,
      vocabNew7d,
      vocabByLang,
      reviews24h,
      reviews7d,
      passes7d,
      activeReviewers24h,
      verificationsSent7d,
      verificationsVerified7d,
      verificationsPending,
      setTotals,
      setItemsTop,
      studyActivity30d,
      studySummary30d,
      hardestWords,
      mostFailedCards,
      retentionByLevel,
      languagePairs,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.USER, status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.PENDING_VERIFICATION } }),
      this.prisma.user.count({ where: { status: UserStatus.DISABLED } }),
      this.prisma.user.count({ where: { role: UserRole.ADMIN } }),
      this.prisma.$queryRaw<
        { date: string; count: bigint }[]
      >`SELECT to_char(("registeredAt" AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') as date, count(*)::bigint
        FROM "User"
        WHERE "registeredAt" >= now() - interval '7 days' AND status = 'ACTIVE' AND role = 'USER'
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<
        { date: string; count: bigint }[]
      >`SELECT to_char(("registeredAt" AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') as date, count(*)::bigint
        FROM "User"
        WHERE "registeredAt" >= now() - interval '30 days' AND status = 'ACTIVE' AND role = 'USER'
        GROUP BY 1 ORDER BY 1`,
      this.prisma.user.count({
        where: {
          status: UserStatus.ACTIVE,
          role: UserRole.USER,
          registeredAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.vocabulary.count(),
      this.prisma.vocabulary.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      this.prisma.vocabulary.groupBy({
        by: ['languageCode'],
        _count: { _all: true },
      }),
      this.prisma.vocabularyProgress.count({
        where: { updatedAt: { gte: oneDayAgo }, reviewOutcome: { not: null } },
      }),
      this.prisma.vocabularyProgress.count({
        where: { updatedAt: { gte: sevenDaysAgo }, reviewOutcome: { not: null } },
      }),
      this.prisma.vocabularyProgress.count({
        where: { updatedAt: { gte: sevenDaysAgo }, reviewOutcome: 'PASS' },
      }),
      this.prisma.vocabularyProgress.aggregate({
        _count: { userId: true },
        where: { updatedAt: { gte: oneDayAgo }, userId: { not: null } },
      }),
      this.prisma.emailVerification.count({
        where: { createdAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.emailVerification.count({
        where: { usedAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.emailVerification.count({
        where: { usedAt: null, expiresAt: { gt: now } },
      }),
      this.prisma.vocabularySet.count(),
      this.prisma.$queryRaw<{ setId: string; name: string; items: bigint }[]>`
        SELECT s.id as "setId", s.name, count(si.*)::bigint as items
        FROM "VocabularySet" s
        LEFT JOIN "VocabularySetItem" si ON si."setId" = s.id
        GROUP BY s.id, s.name
        ORDER BY items DESC
        LIMIT 5
      `,
      this.prisma.$queryRaw<
        {
          date: string;
          reviews: bigint;
          activeLearners: bigint;
          completedLearners: bigint;
        }[]
      >`
        SELECT
          to_char(("reviewedAt" AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') as date,
          count(*)::bigint as reviews,
          count(DISTINCT COALESCE("userId"::text, "guestId"))::bigint as "activeLearners",
          count(
            DISTINCT CASE
              WHEN outcome = 'PASS' THEN COALESCE("userId"::text, "guestId")
              ELSE NULL
            END
          )::bigint as "completedLearners"
        FROM "ReviewEvent"
        WHERE "reviewedAt" >= now() - interval '30 days'
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.$queryRaw<
        {
          activeLearners24h: bigint;
          activeLearners7d: bigint;
          activeLearners30d: bigint;
          completedLearners7d: bigint;
        }[]
      >`
        SELECT
          count(
            DISTINCT CASE
              WHEN "reviewedAt" >= now() - interval '1 day' THEN COALESCE("userId"::text, "guestId")
              ELSE NULL
            END
          )::bigint as "activeLearners24h",
          count(
            DISTINCT CASE
              WHEN "reviewedAt" >= now() - interval '7 days' THEN COALESCE("userId"::text, "guestId")
              ELSE NULL
            END
          )::bigint as "activeLearners7d",
          count(DISTINCT COALESCE("userId"::text, "guestId"))::bigint as "activeLearners30d",
          count(
            DISTINCT CASE
              WHEN "reviewedAt" >= now() - interval '7 days' AND outcome = 'PASS'
                THEN COALESCE("userId"::text, "guestId")
              ELSE NULL
            END
          )::bigint as "completedLearners7d"
        FROM "ReviewEvent"
        WHERE "reviewedAt" >= now() - interval '30 days'
      `,
      this.prisma.$queryRaw<
        {
          vocabularyId: string;
          word: string;
          level: string;
          languageCode: string;
          reviews: bigint;
          retries: bigint;
          retryRate: number;
        }[]
      >`
        SELECT
          v.id as "vocabularyId",
          v.word,
          v.level::text as level,
          v."languageCode" as "languageCode",
          count(*)::bigint as reviews,
          count(*) FILTER (WHERE e.outcome = 'RETRY')::bigint as retries,
          round(
            (count(*) FILTER (WHERE e.outcome = 'RETRY'))::numeric / GREATEST(count(*), 1),
            4
          ) as "retryRate"
        FROM "ReviewEvent" e
        JOIN "Vocabulary" v ON v.id = e."vocabularyId"
        WHERE e."reviewedAt" >= now() - interval '30 days'
        GROUP BY v.id, v.word, v.level, v."languageCode"
        HAVING count(*) >= 3
        ORDER BY "retryRate" DESC, reviews DESC, retries DESC
        LIMIT 5
      `,
      this.prisma.$queryRaw<
        {
          vocabularyId: string;
          word: string;
          level: string;
          languageCode: string;
          reviews: bigint;
          retries: bigint;
          retryRate: number;
        }[]
      >`
        SELECT
          v.id as "vocabularyId",
          v.word,
          v.level::text as level,
          v."languageCode" as "languageCode",
          count(*)::bigint as reviews,
          count(*) FILTER (WHERE e.outcome = 'RETRY')::bigint as retries,
          round(
            (count(*) FILTER (WHERE e.outcome = 'RETRY'))::numeric / GREATEST(count(*), 1),
            4
          ) as "retryRate"
        FROM "ReviewEvent" e
        JOIN "Vocabulary" v ON v.id = e."vocabularyId"
        WHERE e."reviewedAt" >= now() - interval '30 days'
        GROUP BY v.id, v.word, v.level, v."languageCode"
        HAVING count(*) >= 2
        ORDER BY retries DESC, "retryRate" DESC, reviews DESC
        LIMIT 5
      `,
      this.prisma.$queryRaw<
        { level: string; cohortUsers: bigint; retainedUsers: bigint }[]
      >`
        WITH prior AS (
          SELECT DISTINCT "vocabularyLevel"::text as level, "userId"
          FROM "ReviewEvent"
          WHERE "userId" IS NOT NULL
            AND "reviewedAt" >= now() - interval '30 days'
            AND "reviewedAt" < now() - interval '7 days'
        ),
        recent AS (
          SELECT DISTINCT "vocabularyLevel"::text as level, "userId"
          FROM "ReviewEvent"
          WHERE "userId" IS NOT NULL
            AND "reviewedAt" >= now() - interval '7 days'
        )
        SELECT
          lvl.level,
          count(prior."userId")::bigint as "cohortUsers",
          count(recent."userId")::bigint as "retainedUsers"
        FROM (VALUES ('A1'), ('A2'), ('B1'), ('B2'), ('C1'), ('C2')) AS lvl(level)
        LEFT JOIN prior ON prior.level = lvl.level
        LEFT JOIN recent ON recent.level = lvl.level AND recent."userId" = prior."userId"
        GROUP BY lvl.level
        ORDER BY CASE lvl.level
          WHEN 'A1' THEN 1
          WHEN 'A2' THEN 2
          WHEN 'B1' THEN 3
          WHEN 'B2' THEN 4
          WHEN 'C1' THEN 5
          ELSE 6
        END
      `,
      this.prisma.$queryRaw<
        {
          uiLanguageCode: string;
          learningLanguageCode: string;
          reviews: bigint;
          learners: bigint;
        }[]
      >`
        SELECT
          COALESCE(NULLIF("uiLanguageCode", ''), 'unknown') as "uiLanguageCode",
          "learningLanguageCode",
          count(*)::bigint as reviews,
          count(DISTINCT COALESCE("userId"::text, "guestId"))::bigint as learners
        FROM "ReviewEvent"
        WHERE "reviewedAt" >= now() - interval '30 days'
        GROUP BY 1, 2
        ORDER BY reviews DESC, learners DESC
        LIMIT 6
      `,
    ]);

    const reviewSuccessRate7d = reviews7d > 0 ? Number(passes7d) / Number(reviews7d) : null;
    const signups7dNormalized = signups7d.map((r) => ({ date: r.date, count: Number(r.count) }));
    const signups30dNormalized = signups30d.map((r) => ({ date: r.date, count: Number(r.count) }));
    const signups7dCount = signups7dNormalized.reduce((sum, r) => sum + r.count, 0);
    const signups30dCount = signups30dNormalized.reduce((sum, r) => sum + r.count, 0);
    const vocabByLangNormalized = vocabByLang.map((r) => ({
      languageCode: r.languageCode,
      count: r._count._all,
    }));
    const setItemsTopNormalized = setItemsTop.map((r) => ({
      setId: r.setId,
      name: r.name,
      items: Number(r.items),
    }));
    const studySummary = studySummary30d[0] ?? {
      activeLearners24h: BigInt(0),
      activeLearners7d: BigInt(0),
      activeLearners30d: BigInt(0),
      completedLearners7d: BigInt(0),
    };
    const completionRate7d =
      Number(studySummary.activeLearners7d) > 0
        ? Number(studySummary.completedLearners7d) / Number(studySummary.activeLearners7d)
        : null;
    const studyActivityNormalized = studyActivity30d.map((row) => ({
      date: row.date,
      reviews: Number(row.reviews),
      activeLearners: Number(row.activeLearners),
      completedLearners: Number(row.completedLearners),
    }));
    const hardestWordsNormalized = hardestWords.map((row) => ({
      vocabularyId: row.vocabularyId,
      word: row.word,
      level: row.level,
      languageCode: row.languageCode,
      reviews: Number(row.reviews),
      retries: Number(row.retries),
      retryRate: Number(row.retryRate),
    }));
    const mostFailedCardsNormalized = mostFailedCards.map((row) => ({
      vocabularyId: row.vocabularyId,
      word: row.word,
      level: row.level,
      languageCode: row.languageCode,
      reviews: Number(row.reviews),
      retries: Number(row.retries),
      retryRate: Number(row.retryRate),
    }));
    const retentionByLevelNormalized = retentionByLevel.map((row) => {
      const cohortUsers = Number(row.cohortUsers);
      const retainedUsers = Number(row.retainedUsers);

      return {
        level: row.level,
        cohortUsers,
        retainedUsers,
        retentionRate: cohortUsers > 0 ? retainedUsers / cohortUsers : null,
      };
    });
    const languagePairsNormalized = languagePairs.map((row) => ({
      uiLanguageCode: row.uiLanguageCode,
      learningLanguageCode: row.learningLanguageCode,
      reviews: Number(row.reviews),
      learners: Number(row.learners),
    }));

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        pendingVerification: pendingUsers,
        disabled: disabledUsers,
        admins: adminUsers,
        signups7dCount: signups7dCount,
        signups30dCount: signups30dCount,
        signups7d: signups7dNormalized,
        signups30d: signups30dNormalized,
        signupsMonthly: [{ month: 'last-30d', count: signupsMonthCount }],
      },
      vocabulary: {
        total: vocabTotal,
        new7d: vocabNew7d,
        byLanguage: vocabByLangNormalized,
      },
      reviews: {
        last24h: reviews24h,
        last7d: reviews7d,
        successRate7d: reviewSuccessRate7d,
        activeReviewers24h: Number(activeReviewers24h._count.userId ?? 0),
      },
      studyAnalytics: {
        overview: {
          activeLearners24h: Number(studySummary.activeLearners24h),
          activeLearners7d: Number(studySummary.activeLearners7d),
          activeLearners30d: Number(studySummary.activeLearners30d),
          completionRate7d,
          passRate7d: reviewSuccessRate7d,
        },
        activity30d: studyActivityNormalized,
        hardestWords: hardestWordsNormalized,
        mostFailedCards: mostFailedCardsNormalized,
        retentionByLevel: retentionByLevelNormalized,
        languagePairs: languagePairsNormalized,
      },
      verifications: {
        sent7d: verificationsSent7d,
        verified7d: verificationsVerified7d,
        pending: verificationsPending,
      },
      sets: {
        total: setTotals,
        topByItems: setItemsTopNormalized,
      },
      generatedAt: now.toISOString(),
    };
  }

  async getUsersSummary() {
    const [
      total,
      active,
      pendingVerification,
      disabled,
      converted,
      passwordUsers,
      googleUsers,
      hybridUsers,
      progressRows,
      rewardTotals,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.PENDING_VERIFICATION } }),
      this.prisma.user.count({ where: { status: UserStatus.DISABLED } }),
      this.prisma.user.count({ where: { convertedFromGuestId: { not: null } } }),
      this.prisma.user.count({
        where: {
          passwordHash: { not: null },
          googleSubject: null,
        },
      }),
      this.prisma.user.count({
        where: {
          passwordHash: null,
          googleSubject: { not: null },
        },
      }),
      this.prisma.user.count({
        where: {
          passwordHash: { not: null },
          googleSubject: { not: null },
        },
      }),
      this.prisma.vocabularyProgress.count({
        where: {
          userId: { not: null },
        },
      }),
      this.prisma.userRewardWallet.aggregate({
        _sum: {
          activityPoints: true,
          aiTokens: true,
        },
      }),
    ]);

    return {
      total,
      active,
      pendingVerification,
      disabled,
      converted,
      authMethods: {
        password: passwordUsers,
        google: googleUsers,
        hybrid: hybridUsers,
      },
      progressRows,
      rewardTotals: {
        activityPoints: rewardTotals._sum.activityPoints ?? 0,
        aiTokens: rewardTotals._sum.aiTokens ?? 0,
      },
    };
  }

  async listUsers(
    skip = 0,
    take = 20,
    query?: string,
    status?: string,
    authMethod?: string,
    convertedOnly?: string,
  ) {
    const where: any = {};

    if (query) {
      where.OR = [
        { email: { contains: query, mode: 'insensitive' } },
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { name: { contains: query, mode: 'insensitive' } },
        { convertedFromGuestId: { contains: query, mode: 'insensitive' } },
      ];
    }

    if (status) {
      where.status = this.parseUserStatus(status);
    }

    if (authMethod) {
      Object.assign(where, this.resolveUserAuthWhere(authMethod));
    }

    if (this.coerceBooleanFlag(convertedOnly)) {
      where.convertedFromGuestId = { not: null };
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ lastLoginAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          email: true,
          name: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
          registeredAt: true,
          lastLoginAt: true,
          convertedFromGuestId: true,
          convertedAt: true,
          passwordHash: true,
          googleSubject: true,
          _count: {
            select: {
              progresses: true,
            },
          },
          rewardWallet: {
            select: {
              activityPoints: true,
              aiTokens: true,
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      total,
      items: items.map((item) => ({
        id: item.id,
        email: item.email,
        name: item.name,
        firstName: item.firstName,
        lastName: item.lastName,
        role: item.role,
        status: item.status,
        createdAt: item.createdAt,
        registeredAt: item.registeredAt,
        lastLoginAt: item.lastLoginAt,
        convertedFromGuestId: item.convertedFromGuestId,
        convertedAt: item.convertedAt,
        progressCount: item._count.progresses,
        authMethod: this.resolveUserAuthMethod(item.passwordHash, item.googleSubject),
        activityPoints: item.rewardWallet?.activityPoints ?? 0,
        aiTokens: item.rewardWallet?.aiTokens ?? DEFAULT_BASE_AI_TOKENS,
      })),
    };
  }

  async updateUserStatus(id: string, status: UserStatus) {
    if (!Object.values(UserStatus).includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    return this.prisma.user.update({ where: { id }, data: { status } });
  }

  async updateUser(id: string, payload: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        registeredAt: true,
        lastLoginAt: true,
        convertedFromGuestId: true,
        convertedAt: true,
        passwordHash: true,
        googleSubject: true,
        _count: {
          select: {
            progresses: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const hasFirstName = payload.firstName !== undefined;
    const hasLastName = payload.lastName !== undefined;
    const hasRole = payload.role !== undefined;
    const hasPassword = payload.password !== undefined;

    if (!hasFirstName && !hasLastName && !hasRole && !hasPassword) {
      throw new BadRequestException('No user fields provided');
    }

    if (hasPassword && (!payload.password || payload.password.length < 8)) {
      throw new BadRequestException('Password must be at least 8 characters');
    }

    if (hasRole && payload.role !== user.role) {
      if (user.role === UserRole.ADMIN && payload.role !== UserRole.ADMIN) {
        await this.ensureAnotherAdminExists(id);
      }
    }

    const nextFirstName = hasFirstName
      ? this.normalizeOptionalName(payload.firstName)
      : user.firstName;
    const nextLastName = hasLastName ? this.normalizeOptionalName(payload.lastName) : user.lastName;

    if (!nextFirstName || !nextLastName) {
      throw new BadRequestException('First name and last name are required');
    }

    const roleChanged = hasRole && payload.role !== user.role;
    const nameChanged =
      (hasFirstName && nextFirstName !== user.firstName) ||
      (hasLastName && nextLastName !== user.lastName);

    if (!nameChanged && !roleChanged && !hasPassword) {
      throw new BadRequestException('No changes to save');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          ...(hasFirstName ? { firstName: nextFirstName } : {}),
          ...(hasLastName ? { lastName: nextLastName } : {}),
          ...(hasRole ? { role: payload.role } : {}),
          ...(hasPassword ? { passwordHash: hashPassword(payload.password!) } : {}),
          ...(hasFirstName || hasLastName
            ? { name: this.buildUserDisplayName(nextFirstName, nextLastName) }
            : {}),
        },
        select: {
          id: true,
          email: true,
          name: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
          registeredAt: true,
          lastLoginAt: true,
          convertedFromGuestId: true,
          convertedAt: true,
          passwordHash: true,
          googleSubject: true,
          _count: {
            select: {
              progresses: true,
            },
          },
        },
      });

      if (hasPassword) {
        await tx.refreshToken.deleteMany({ where: { userId: id } });
        await tx.session.deleteMany({ where: { userId: id } });
        await (tx as any).passwordReset.deleteMany({ where: { userId: id } }).catch(() => null);
      }

      return updatedUser;
    });

    return {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      firstName: updated.firstName,
      lastName: updated.lastName,
      role: updated.role,
      status: updated.status,
      createdAt: updated.createdAt,
      registeredAt: updated.registeredAt,
      lastLoginAt: updated.lastLoginAt,
      convertedFromGuestId: updated.convertedFromGuestId,
      convertedAt: updated.convertedAt,
      progressCount: updated._count.progresses,
      authMethod: this.resolveUserAuthMethod(updated.passwordHash, updated.googleSubject),
    };
  }

  async resendVerification(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new BadRequestException('User not found');
    const token = randomBytes(24).toString('hex');
    await this.prisma.emailVerification.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    const appOrigin = this.config.get<string>('APP_ORIGIN') ?? 'http://localhost:5173';
    const verifyLink = `${appOrigin}/verify?token=${token}`;
    await this.mailer.sendMail(
      user.email,
      'Verify your Wort Ladder account',
      `<p>Hi ${user.firstName ?? 'there'},</p><p>Please verify your email by clicking the link below:</p><p><a href="${verifyLink}">${verifyLink}</a></p>`,
    );
    return { message: 'Verification email resent' };
  }

  async deleteUser(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new BadRequestException('User not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerification.deleteMany({ where: { userId: id } });
      await tx.refreshToken.deleteMany({ where: { userId: id } });
      await tx.vocabularyProgress.deleteMany({ where: { userId: id } });
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.studySetting.deleteMany({ where: { userId: id } });
      await tx.passwordReset.deleteMany({ where: { userId: id } }).catch(() => null);
      await tx.user.delete({ where: { id } });
    });
    return { message: 'User deleted' };
  }

  async resetUserProgress(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    const deleted = await this.prisma.vocabularyProgress.deleteMany({
      where: { userId: id },
    });

    return {
      message: `Progress reset for ${user.email}`,
      deletedCount: deleted.count,
    };
  }

  async grantUserAiTokens(id: string, tokens: number, reason?: string) {
    const wallet = await this.rewardsService.grantTokensByAdmin(id, tokens, reason);
    return {
      message: `Granted ${tokens} AI tokens`,
      wallet,
    };
  }

  async listVocabulary(
    skip = 0,
    take = 50,
    languageCode?: string,
    level?: string,
    setId?: string,
    moderationStatus?: string,
    query?: string,
    hasEmbedding?: string,
  ) {
    const embeddingFilter = this.parseEmbeddingFilter(hasEmbedding);
    const parsedModerationStatus = moderationStatus
      ? this.parseModerationStatus(moderationStatus)
      : undefined;

    if (embeddingFilter !== undefined) {
      const whereParts: Prisma.Sql[] = [];
      if (languageCode) whereParts.push(Prisma.sql`v."languageCode" = ${languageCode}`);
      if (level) whereParts.push(Prisma.sql`v.level = ${level}::"CEFRLevel"`);
      if (parsedModerationStatus) {
        whereParts.push(
          Prisma.sql`v."moderationStatus" = ${parsedModerationStatus}::"VocabularyModerationStatus"`,
        );
      }
      if (setId) {
        whereParts.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "VocabularySetItem" vsi
            WHERE vsi."vocabularyId" = v.id
              AND vsi."setId" = ${setId}::uuid
          )`,
        );
      }
      if (query) {
        const term = `%${query}%`;
        whereParts.push(
          Prisma.sql`(
            v.word ILIKE ${term}
            OR v.lemma ILIKE ${term}
            OR v.example ILIKE ${term}
            OR v.notes ILIKE ${term}
          )`,
        );
      }
      whereParts.push(
        embeddingFilter
          ? Prisma.sql`v."embedding" IS NOT NULL`
          : Prisma.sql`v."embedding" IS NULL`,
      );

      let whereSql = whereParts[0];
      for (let index = 1; index < whereParts.length; index += 1) {
        whereSql = Prisma.sql`${whereSql} AND ${whereParts[index]}`;
      }

      const orderSql =
        parsedModerationStatus && parsedModerationStatus !== VocabularyModerationStatus.APPROVED
          ? Prisma.sql`ORDER BY v."updatedAt" DESC, v."createdAt" DESC`
          : Prisma.sql`ORDER BY v.rank ASC`;

      const rows = await this.prisma.$queryRaw<
        Array<{
          id: string;
          word: string;
          level: CEFRLevel;
          languageCode: string;
          rank: number;
          example: string | null;
          notes: string | null;
          moderationStatus: VocabularyModerationStatus;
          moderationNotes: string | null;
          moderatedAt: Date | null;
          createdAt: Date;
          updatedAt: Date;
          translationCount: number | bigint;
          hasEmbedding: boolean;
        }>
      >(
        Prisma.sql`SELECT
            v.id,
            v.word,
            v.level,
            v."languageCode" as "languageCode",
            v.rank,
            v.example,
            v.notes,
            v."moderationStatus" as "moderationStatus",
            v."moderationNotes" as "moderationNotes",
            v."moderatedAt" as "moderatedAt",
            v."createdAt" as "createdAt",
            v."updatedAt" as "updatedAt",
            (
              SELECT count(*)::bigint
              FROM "VocabularyTranslation" vt
              WHERE vt."vocabularyId" = v.id
            ) as "translationCount",
            (v."embedding" IS NOT NULL) as "hasEmbedding"
          FROM "Vocabulary" v
          WHERE ${whereSql}
          ${orderSql}
          OFFSET ${skip}
          LIMIT ${take}`,
      );

      const totalRows = await this.prisma.$queryRaw<Array<{ total: number | bigint }>>(
        Prisma.sql`SELECT count(*)::bigint as total
          FROM "Vocabulary" v
          WHERE ${whereSql}`,
      );
      const totalValue = totalRows[0]?.total ?? 0;

      return {
        total: Number(totalValue),
        items: rows.map((row) => ({
          id: row.id,
          word: row.word,
          level: row.level,
          languageCode: row.languageCode,
          rank: row.rank,
          example: row.example,
          notes: row.notes,
          moderationStatus: row.moderationStatus,
          moderationNotes: row.moderationNotes,
          moderatedAt: row.moderatedAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          hasEmbedding: Boolean(row.hasEmbedding),
          _count: {
            translations: Number(row.translationCount ?? 0),
          },
        })),
      };
    }

    const where: any = {};
    if (languageCode) where.languageCode = languageCode;
    if (level) where.level = level as any;
    if (parsedModerationStatus) {
      where.moderationStatus = parsedModerationStatus;
    }
    if (setId) {
      where.setItems = { some: { setId } };
    }
    if (query) {
      where.OR = [
        { word: { contains: query, mode: 'insensitive' } },
        { lemma: { contains: query, mode: 'insensitive' } },
        { example: { contains: query, mode: 'insensitive' } },
        { notes: { contains: query, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.vocabulary.findMany({
        where,
        orderBy:
          parsedModerationStatus && parsedModerationStatus !== VocabularyModerationStatus.APPROVED
            ? [{ updatedAt: 'desc' }, { createdAt: 'desc' }]
            : [{ rank: 'asc' }],
        skip,
        take,
        select: {
          id: true,
          word: true,
          level: true,
          languageCode: true,
          rank: true,
          example: true,
          notes: true,
          moderationStatus: true,
          moderationNotes: true,
          moderatedAt: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              translations: true,
            },
          },
        },
      }),
      this.prisma.vocabulary.count({ where }),
    ]);

    const ids = items.map((item) => item.id);
    let embeddingMap = new Map<string, boolean>();
    if (ids.length) {
      const rows = await this.prisma.$queryRaw<{ id: string; hasEmbedding: boolean }[]>(
        Prisma.sql`SELECT
            v.id,
            (v."embedding" IS NOT NULL) as "hasEmbedding"
          FROM "Vocabulary" v
          WHERE v.id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})`,
      );
      embeddingMap = new Map(rows.map((row) => [row.id, Boolean(row.hasEmbedding)]));
    }

    return {
      total,
      items: items.map((item) => ({
        ...item,
        hasEmbedding: embeddingMap.get(item.id) ?? false,
      })),
    };
  }

  private parseEmbeddingFilter(value?: string): boolean | undefined {
    if (!value) return undefined;
    const normalized = value.trim().toLowerCase();
    if (!normalized) return undefined;
    if (['true', '1', 'yes', 'embedded'].includes(normalized)) return true;
    if (['false', '0', 'no', 'missing'].includes(normalized)) return false;
    throw new BadRequestException('hasEmbedding must be one of: embedded, missing, true, false');
  }

  async upsertVocabulary(id: string | null, data: any) {
    const {
      word,
      level,
      languageCode,
      rank,
      example,
      notes,
      lemma,
      pos,
      grammar,
      pronunciation,
      moderationStatus,
      moderationNotes,
    } = data;
    if (!word || !level || !languageCode || rank === undefined) {
      throw new BadRequestException('word, level, languageCode and rank are required');
    }
    const parsedModerationStatus = moderationStatus
      ? this.parseModerationStatus(moderationStatus)
      : undefined;
    const moderationUpdate =
      parsedModerationStatus !== undefined
        ? {
            moderationStatus: parsedModerationStatus,
            moderationNotes: moderationNotes?.trim() || null,
            moderatedAt: this.isResolvedModerationStatus(parsedModerationStatus) ? new Date() : null,
          }
        : {};

    if (id) {
      const updated = await this.prisma.vocabulary.update({
        where: { id },
        data: {
          word,
          level,
          languageCode,
          rank,
          example,
          notes,
          lemma,
          pos,
          grammar,
          pronunciation,
          ...moderationUpdate,
        },
      });
      await this.vocabularyEmbeddingService.syncVocabularyEmbedding(updated.id);
      return updated;
    }
    const created = await this.prisma.vocabulary.create({
      data: {
        word,
        level,
        languageCode,
        rank,
        example,
        notes,
        lemma,
        pos,
        grammar,
        pronunciation,
        moderationStatus: parsedModerationStatus ?? VocabularyModerationStatus.PENDING,
        moderationNotes: moderationNotes?.trim() || null,
        moderatedAt:
          parsedModerationStatus && this.isResolvedModerationStatus(parsedModerationStatus)
            ? new Date()
            : null,
      },
    });
    await this.vocabularyEmbeddingService.syncVocabularyEmbedding(created.id);
    return created;
  }

  async deleteVocabulary(id: string) {
    await this.prisma.vocabulary.delete({ where: { id } });
    return { message: 'Deleted' };
  }

  async getVocabulary(id: string) {
    return this.prisma.vocabulary.findUnique({
      where: { id },
      select: {
        id: true,
        languageCode: true,
        word: true,
        lemma: true,
        rank: true,
        level: true,
        pos: true,
        pronunciation: true,
        grammar: true,
        example: true,
        notes: true,
        moderationStatus: true,
        moderationNotes: true,
        moderatedAt: true,
        translations: {
          orderBy: { languageCode: 'asc' },
          select: {
            id: true,
            languageCode: true,
            definition: true,
            example: true,
            notes: true,
            updatedAt: true,
          },
        },
      },
    });
  }

  async backfillVocabularyEmbeddings(input: EmbeddingBackfillFilters = {}) {
    const value = typeof input.limit === 'number' ? input.limit : Number(input.limit);
    const batchSize = Number.isFinite(value) && value > 0 ? Math.min(500, Math.floor(value)) : 200;
    const { languageCode, level, setId } = this.normalizeEmbeddingFilters(input);

    return this.vocabularyEmbeddingService.backfillMissingEmbeddings({
      limit: batchSize,
      languageCode,
      level,
      setId,
    });
  }

  async getVocabularyEmbeddingSummary(input: EmbeddingBackfillFilters = {}) {
    const { languageCode, level, setId } = this.normalizeEmbeddingFilters(input);
    const whereParts: Prisma.Sql[] = [];

    if (languageCode) whereParts.push(Prisma.sql`v."languageCode" = ${languageCode}`);
    if (level) whereParts.push(Prisma.sql`v.level = ${level}::"CEFRLevel"`);
    if (setId) {
      whereParts.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM "VocabularySetItem" vsi
          WHERE vsi."vocabularyId" = v.id
            AND vsi."setId" = ${setId}::uuid
        )`,
      );
    }

    const whereSql =
      whereParts.length > 0
        ? whereParts.reduce((acc, part) => Prisma.sql`${acc} AND ${part}`)
        : Prisma.sql`TRUE`;

    const rows = await this.prisma.$queryRaw<
      Array<{
        total: number | bigint;
        embedded: number | bigint;
        missing: number | bigint;
        skipped: number | bigint;
      }>
    >(
      Prisma.sql`SELECT
          count(*)::bigint as total,
          count(*) FILTER (WHERE v."embedding" IS NOT NULL)::bigint as embedded,
          count(*) FILTER (
            WHERE v."embedding" IS NULL
              AND v."moderationStatus" = ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"
          )::bigint as missing,
          count(*) FILTER (
            WHERE v."embedding" IS NULL
              AND v."moderationStatus" <> ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"
          )::bigint as skipped
        FROM "Vocabulary" v
        WHERE ${whereSql}`,
    );

    const summary = rows[0] ?? { total: 0, embedded: 0, missing: 0, skipped: 0 };
    return {
      total: Number(summary.total),
      embedded: Number(summary.embedded),
      missing: Number(summary.missing),
      skipped: Number(summary.skipped),
      filters: {
        languageCode: languageCode ?? null,
        level: level ?? null,
        setId: setId ?? null,
      },
    };
  }

  async getVocabularyEmbeddingSummaryByLanguageLevel(input: EmbeddingBackfillFilters = {}) {
    const { languageCode, level, setId } = this.normalizeEmbeddingFilters(input);
    const whereParts: Prisma.Sql[] = [];

    if (languageCode) whereParts.push(Prisma.sql`v."languageCode" = ${languageCode}`);
    if (level) whereParts.push(Prisma.sql`v.level = ${level}::"CEFRLevel"`);
    if (setId) {
      whereParts.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM "VocabularySetItem" vsi
          WHERE vsi."vocabularyId" = v.id
            AND vsi."setId" = ${setId}::uuid
        )`,
      );
    }

    const whereSql =
      whereParts.length > 0
        ? whereParts.reduce((acc, part) => Prisma.sql`${acc} AND ${part}`)
        : Prisma.sql`TRUE`;

    const rows = await this.prisma.$queryRaw<
      Array<{
        languageCode: string;
        level: CEFRLevel;
        total: number | bigint;
        embedded: number | bigint;
        missing: number | bigint;
        skipped: number | bigint;
      }>
    >(
      Prisma.sql`SELECT
          v."languageCode" as "languageCode",
          v.level,
          count(*)::bigint as total,
          count(*) FILTER (WHERE v."embedding" IS NOT NULL)::bigint as embedded,
          count(*) FILTER (
            WHERE v."embedding" IS NULL
              AND v."moderationStatus" = ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"
          )::bigint as missing,
          count(*) FILTER (
            WHERE v."embedding" IS NULL
              AND v."moderationStatus" <> ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"
          )::bigint as skipped
        FROM "Vocabulary" v
        WHERE ${whereSql}
        GROUP BY v."languageCode", v.level
        ORDER BY v."languageCode" ASC, v.level ASC`,
    );

    return {
      rows: rows.map((row) => ({
        languageCode: row.languageCode,
        level: row.level,
        total: Number(row.total),
        embedded: Number(row.embedded),
        missing: Number(row.missing),
        skipped: Number(row.skipped),
      })),
      filters: {
        languageCode: languageCode ?? null,
        level: level ?? null,
        setId: setId ?? null,
      },
    };
  }

  async getVocabularyModerationSummary() {
    const [counts, recentPending] = await Promise.all([
      this.prisma.vocabulary.groupBy({
        by: ['moderationStatus'],
        _count: { _all: true },
      }),
      this.prisma.vocabulary.findMany({
        where: { moderationStatus: VocabularyModerationStatus.PENDING },
        orderBy: [{ updatedAt: 'desc' }],
        take: 5,
        select: {
          id: true,
          word: true,
          languageCode: true,
          level: true,
          updatedAt: true,
        },
      }),
    ]);

    const normalizedCounts = Object.values(VocabularyModerationStatus).reduce<
      Record<VocabularyModerationStatus, number>
    >(
      (acc, status) => {
        acc[status] = 0;
        return acc;
      },
      {
        DRAFT: 0,
        PENDING: 0,
        APPROVED: 0,
        REJECTED: 0,
      },
    );

    counts.forEach((entry) => {
      normalizedCounts[entry.moderationStatus] = entry._count._all;
    });

    return {
      counts: normalizedCounts,
      recentPending,
    };
  }

  async updateVocabularyModeration(id: string, moderationStatus: string, moderationNotes?: string) {
    const status = this.parseModerationStatus(moderationStatus);
    const existing = await this.prisma.vocabulary.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Vocabulary not found');
    }

    return this.prisma.vocabulary.update({
      where: { id },
      data: {
        moderationStatus: status,
        moderationNotes: moderationNotes?.trim() || null,
        moderatedAt: this.isResolvedModerationStatus(status) ? new Date() : null,
      },
      select: {
        id: true,
        moderationStatus: true,
        moderationNotes: true,
        moderatedAt: true,
      },
    });
  }

  async listVocabSets(skip = 0, take = 20) {
    const [items, total] = await Promise.all([
      this.prisma.vocabularySet.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          name: true,
          slug: true,
          languageCode: true,
          levelHint: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { items: true } },
        },
      }),
      this.prisma.vocabularySet.count(),
    ]);
    return { total, items };
  }

  async createOrUpdateSet(data: { id?: string; name: string; slug?: string; languageCode: string; description?: string; levelHint?: any }) {
    const slug = data.slug ?? data.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/gi, '');
    if (data.id) {
      return this.prisma.vocabularySet.update({
        where: { id: data.id },
        data: { name: data.name, slug, languageCode: data.languageCode, description: data.description, levelHint: data.levelHint },
      });
    }
    return this.prisma.vocabularySet.create({
      data: { name: data.name, slug, languageCode: data.languageCode, description: data.description, levelHint: data.levelHint },
    });
  }

  async deleteSet(id: string) {
    await this.prisma.vocabularySet.delete({ where: { id } });
    return { message: 'Deleted' };
  }

  async getSet(id: string) {
    return this.prisma.vocabularySet.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        languageCode: true,
        description: true,
        levelHint: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async listSetItems(setId: string, skip = 0, take = 50) {
    const [items, total] = await Promise.all([
      this.prisma.vocabularySetItem.findMany({
        where: { setId },
        orderBy: { position: 'asc' },
        skip,
        take,
        select: {
          id: true,
          position: true,
          vocabulary: {
            select: {
              id: true,
              word: true,
              languageCode: true,
              rank: true,
              level: true,
            },
          },
        },
      }),
      this.prisma.vocabularySetItem.count({ where: { setId } }),
    ]);
    return { total, items };
  }

  async addItemToSet(setId: string, vocabularyId: string, position?: number) {
    return this.prisma.vocabularySetItem.create({
      data: { setId, vocabularyId, position },
    });
  }

  async removeItemFromSet(setId: string, vocabularyId: string) {
    await this.prisma.vocabularySetItem.delete({
      where: { setId_vocabularyId: { setId, vocabularyId } },
    });
    return { message: 'Removed' };
  }

  async quizStats(from?: string, to?: string) {
    const now = new Date();
    const fromDate = from ? new Date(from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const toDate = to ? new Date(to) : now;
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [totalAttempts, completedAttempts, attempts24h, attempts7d, avgMetrics, byMode, byLevel, topUsers] =
      await Promise.all([
        this.prisma.quizAttempt.count({
          where: { startedAt: { gte: fromDate, lte: toDate } },
        }),
        this.prisma.quizAttempt.count({
          where: { startedAt: { gte: fromDate, lte: toDate }, status: QuizAttemptStatus.COMPLETED },
        }),
        this.prisma.quizAttempt.count({
          where: { startedAt: { gte: last24h } },
        }),
        this.prisma.quizAttempt.count({
          where: { startedAt: { gte: last7d } },
        }),
        this.prisma.quizAttempt.aggregate({
          where: { status: QuizAttemptStatus.COMPLETED, startedAt: { gte: fromDate, lte: toDate } },
          _avg: {
            score: true,
            accuracy: true,
            durationSec: true,
          },
        }),
        this.prisma.quizAttempt.groupBy({
          by: ['mode'],
          where: { startedAt: { gte: fromDate, lte: toDate } },
          _count: { _all: true },
        }),
        this.prisma.quizAttempt.groupBy({
          by: ['level'],
          where: { startedAt: { gte: fromDate, lte: toDate } },
          _count: { _all: true },
        }),
        this.prisma.$queryRaw<
          {
            userId: string;
            email: string;
            firstName: string | null;
            lastName: string | null;
            attempts: bigint;
            avgScore: number | null;
            avgAccuracy: number | null;
          }[]
        >`
          SELECT
            qa."userId" as "userId",
            u.email as email,
            u."firstName" as "firstName",
            u."lastName" as "lastName",
            count(*)::bigint as attempts,
            avg(qa.score)::float as "avgScore",
            avg(qa.accuracy)::float as "avgAccuracy"
          FROM "QuizAttempt" qa
          JOIN "User" u ON u.id = qa."userId"
          WHERE qa."startedAt" >= ${fromDate} AND qa."startedAt" <= ${toDate}
          GROUP BY qa."userId", u.email, u."firstName", u."lastName"
          ORDER BY attempts DESC, "avgScore" DESC NULLS LAST
          LIMIT 20
        `,
      ]);

    return {
      overview: {
        totalAttempts,
        completedAttempts,
        attempts24h,
        attempts7d,
        completionRate: totalAttempts ? completedAttempts / totalAttempts : null,
        averageScore: avgMetrics._avg.score ?? null,
        averageAccuracy: avgMetrics._avg.accuracy ?? null,
        averageDurationSec: avgMetrics._avg.durationSec ?? null,
      },
      byMode: byMode.map((entry) => ({
        mode: entry.mode,
        count: entry._count._all,
      })),
      byLevel: byLevel.map((entry) => ({
        level: entry.level,
        count: entry._count._all,
      })),
      topUsers: topUsers.map((entry) => ({
        userId: entry.userId,
        email: entry.email,
        firstName: entry.firstName,
        lastName: entry.lastName,
        attempts: Number(entry.attempts),
        avgScore: entry.avgScore ?? null,
        avgAccuracy: entry.avgAccuracy ?? null,
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  async listQuizResults(
    skip = 0,
    take = 20,
    query?: string,
    level?: string,
    mode?: string,
  ) {
    const parsedLevel = level ? this.parseCefrLevel(level) : undefined;
    const parsedMode = mode ? this.parseQuizMode(mode) : undefined;

    const where: any = {};
    if (parsedLevel) where.level = parsedLevel;
    if (parsedMode) where.mode = parsedMode;
    if (query?.trim()) {
      const q = query.trim();
      where.user = {
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
        ],
      };
    }

    const [total, items] = await Promise.all([
      this.prisma.quizAttempt.count({ where }),
      this.prisma.quizAttempt.findMany({
        where,
        skip,
        take,
        orderBy: { startedAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          _count: {
            select: {
              answers: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      items: items.map((item) => ({
        id: item.id,
        userId: item.userId,
        userEmail: item.user.email,
        firstName: item.user.firstName,
        lastName: item.user.lastName,
        level: item.level,
        mode: item.mode,
        questionCount: item.questionCount,
        answeredCount: item._count.answers,
        correctCount: item.correctCount,
        score: item.score,
        accuracy: item.accuracy,
        status: item.status,
        durationSec: item.durationSec,
        startedAt: item.startedAt,
        finishedAt: item.finishedAt,
      })),
    };
  }

  async writingReviewStats(from?: string, to?: string) {
    const now = new Date();
    const fromDate = from ? new Date(from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const toDate = to ? new Date(to) : now;
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalReviews,
      reviews24h,
      reviews7d,
      avgMetrics,
      byDetectedLanguage,
      groupedUsers,
    ] = await Promise.all([
      this.prisma.aiWritingReview.count({
        where: { createdAt: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.aiWritingReview.count({
        where: { createdAt: { gte: last24h } },
      }),
      this.prisma.aiWritingReview.count({
        where: { createdAt: { gte: last7d } },
      }),
      this.prisma.aiWritingReview.aggregate({
        where: { createdAt: { gte: fromDate, lte: toDate } },
        _avg: {
          score: true,
          issueCount: true,
          pointsAwarded: true,
          tokenCost: true,
        },
        _sum: {
          tokenCost: true,
          pointsAwarded: true,
        },
      }),
      this.prisma.aiWritingReview.groupBy({
        by: ['detectedLanguageCode'],
        where: { createdAt: { gte: fromDate, lte: toDate } },
        _count: { _all: true },
      }),
      this.prisma.aiWritingReview.groupBy({
        by: ['userId'],
        where: { createdAt: { gte: fromDate, lte: toDate } },
        _count: { _all: true },
        _avg: {
          score: true,
          issueCount: true,
        },
        orderBy: {
          _count: {
            userId: 'desc',
          },
        },
        take: 20,
      }),
    ]);

    const userIds = groupedUsers.map((entry) => entry.userId);
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        })
      : [];
    const usersById = new Map(users.map((user) => [user.id, user]));
    const topUsers = groupedUsers.map((entry) => {
      const user = usersById.get(entry.userId);
      return {
        userId: entry.userId,
        email: user?.email ?? 'unknown',
        firstName: user?.firstName ?? null,
        lastName: user?.lastName ?? null,
        reviews: entry._count._all,
        avgScore: entry._avg.score ?? null,
        avgIssueCount: entry._avg.issueCount ?? null,
      };
    });

    return {
      overview: {
        totalReviews,
        reviews24h,
        reviews7d,
        averageScore: avgMetrics._avg.score ?? null,
        averageIssueCount: avgMetrics._avg.issueCount ?? null,
        averagePointsAwarded: avgMetrics._avg.pointsAwarded ?? null,
        averageTokenCost: avgMetrics._avg.tokenCost ?? null,
        totalTokenCost: avgMetrics._sum.tokenCost ?? 0,
        totalPointsAwarded: avgMetrics._sum.pointsAwarded ?? 0,
      },
      byDetectedLanguage: byDetectedLanguage.map((entry) => ({
        languageCode: entry.detectedLanguageCode ?? 'unknown',
        count: entry._count._all,
      })),
      topUsers,
      generatedAt: new Date().toISOString(),
    };
  }

  async listWritingReviewResults(
    skip = 0,
    take = 20,
    query?: string,
    detectedLanguageCode?: string,
  ) {
    const where: any = {};
    if (detectedLanguageCode?.trim()) {
      where.detectedLanguageCode = detectedLanguageCode.trim().toLowerCase();
    }
    if (query?.trim()) {
      const q = query.trim();
      where.user = {
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
        ],
      };
    }

    const [total, items] = await Promise.all([
      this.prisma.aiWritingReview.count({ where }),
      this.prisma.aiWritingReview.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      items: items.map((item) => ({
        id: item.id,
        userId: item.userId,
        userEmail: item.user.email,
        firstName: item.user.firstName,
        lastName: item.user.lastName,
        uiLanguageCode: item.uiLanguageCode,
        detectedLanguageCode: item.detectedLanguageCode,
        score: item.score,
        issueCount: item.issueCount,
        pointsAwarded: item.pointsAwarded,
        tokenCost: item.tokenCost,
        sourcePreview: item.sourceText.slice(0, 200),
        feedbackSummary: item.feedbackSummary,
        createdAt: item.createdAt,
      })),
    };
  }

  private parseModerationStatus(status: string): VocabularyModerationStatus {
    if (!Object.values(VocabularyModerationStatus).includes(status as VocabularyModerationStatus)) {
      throw new BadRequestException('Invalid moderation status');
    }
    return status as VocabularyModerationStatus;
  }

  private normalizeEmbeddingFilters(input: EmbeddingBackfillFilters) {
    const languageCode = input.languageCode?.trim().toLowerCase() || undefined;
    const level = input.level || undefined;
    const setId = input.setId?.trim() || undefined;

    if (level && !Object.values(CEFRLevel).includes(level)) {
      throw new BadRequestException(`Invalid level: ${String(level)}`);
    }
    if (setId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(setId)) {
      throw new BadRequestException('setId must be a valid UUID');
    }

    return { languageCode, level, setId };
  }

  private isResolvedModerationStatus(status: VocabularyModerationStatus) {
    return (
      status === VocabularyModerationStatus.APPROVED ||
      status === VocabularyModerationStatus.REJECTED
    );
  }

  private parseUserStatus(status: string): UserStatus {
    if (!Object.values(UserStatus).includes(status as UserStatus)) {
      throw new BadRequestException('Invalid user status');
    }
    return status as UserStatus;
  }

  private parseQuizMode(mode: string): QuizMode {
    if (!Object.values(QuizMode).includes(mode as QuizMode)) {
      throw new BadRequestException('Invalid quiz mode');
    }
    return mode as QuizMode;
  }

  private parseCefrLevel(level: string): CEFRLevel {
    if (!Object.values(CEFRLevel).includes(level as CEFRLevel)) {
      throw new BadRequestException('Invalid CEFR level');
    }
    return level as CEFRLevel;
  }

  private resolveUserAuthWhere(authMethod: string) {
    switch (authMethod) {
      case 'PASSWORD':
        return {
          passwordHash: { not: null },
          googleSubject: null,
        };
      case 'GOOGLE':
        return {
          passwordHash: null,
          googleSubject: { not: null },
        };
      case 'HYBRID':
        return {
          passwordHash: { not: null },
          googleSubject: { not: null },
        };
      default:
        throw new BadRequestException('Invalid auth method');
    }
  }

  private resolveUserAuthMethod(passwordHash?: string | null, googleSubject?: string | null) {
    if (passwordHash && googleSubject) return 'HYBRID';
    if (googleSubject) return 'GOOGLE';
    if (passwordHash) return 'PASSWORD';
    return 'UNKNOWN';
  }

  private normalizeOptionalName(value?: string | null) {
    const normalized = value?.trim();
    return normalized ? normalized : null;
  }

  private buildUserDisplayName(firstName?: string | null, lastName?: string | null) {
    const displayName = [firstName, lastName].filter(Boolean).join(' ').trim();
    return displayName ? displayName : null;
  }

  private async ensureAnotherAdminExists(userIdBeingUpdated: string) {
    const otherAdminCount = await this.prisma.user.count({
      where: {
        role: UserRole.ADMIN,
        id: { not: userIdBeingUpdated },
      },
    });

    if (!otherAdminCount) {
      throw new BadRequestException('At least one admin account must remain assigned.');
    }
  }

  private coerceBooleanFlag(value?: string) {
    return value === 'true' || value === '1';
  }
}
