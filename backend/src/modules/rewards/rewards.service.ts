import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  Prisma,
  ReviewOutcome,
  RewardTransactionSource,
  RewardTransactionType,
  UserRewardWallet,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_BASE_AI_TOKENS = 30;
export const REVIEW_PASS_POINTS = 2;
export const REVIEW_RETRY_POINTS = 1;
export const QUIZ_COMPLETION_BASE_POINTS = 5;
export const QUIZ_CORRECT_ANSWER_POINTS = 1;
export const WRITING_REVIEW_BASE_POINTS = 3;
export const POINTS_PER_BONUS_CYCLE = 100;
export const BONUS_TOKENS_PER_CYCLE = 5;

type DbClient = PrismaService | Prisma.TransactionClient;

type WalletView = {
  userId: string;
  activityPoints: number;
  aiTokens: number;
  pointsPerBonusCycle: number;
  bonusTokensPerCycle: number;
  pointsToNextBonus: number;
  nextBonusAtPoints: number;
  lifetimePoints: number;
  lifetimeBonusTokens: number;
  lifetimeAdminGrantedTokens: number;
  lifetimeSpentTokens: number;
};

@Injectable()
export class RewardsService {
  constructor(private readonly prisma: PrismaService) {}

  async getWallet(userIdRaw: string): Promise<WalletView> {
    const userId = await this.resolveUserId(userIdRaw);
    const wallet = await this.ensureWallet(userId);
    return this.toWalletView(wallet);
  }

  async getHistory(userIdRaw: string, limit = 20) {
    const userId = await this.resolveUserId(userIdRaw);
    const take = Math.min(100, Math.max(1, limit));
    const history = await this.prisma.userRewardTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        type: true,
        source: true,
        pointsDelta: true,
        tokensDelta: true,
        note: true,
        createdAt: true,
      },
    });

    return {
      items: history.map((entry) => ({
        ...entry,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async spendTokens(
    userIdRaw: string,
    tokens: number,
    featureKey?: string,
    note?: string,
  ): Promise<WalletView> {
    const userId = await this.resolveUserId(userIdRaw);
    if (!Number.isInteger(tokens) || tokens <= 0) {
      throw new BadRequestException('tokens must be a positive integer');
    }

    const wallet = await this.prisma.$transaction(async (tx) => {
      const existing = await this.ensureWallet(userId, tx);
      if (existing.aiTokens < tokens) {
        throw new BadRequestException(
          `Not enough AI tokens. Available ${existing.aiTokens}, requested ${tokens}.`,
        );
      }

      const updated = await tx.userRewardWallet.update({
        where: { userId },
        data: {
          aiTokens: { decrement: tokens },
          lifetimeSpentTokens: { increment: tokens },
        },
      });

      await tx.userRewardTransaction.create({
        data: {
          userId,
          type: RewardTransactionType.TOKENS_SPENT,
          source: RewardTransactionSource.AI_FEATURE,
          tokensDelta: -tokens,
          note: note?.trim() || featureKey?.trim() || 'AI feature usage',
          metadata: featureKey ? ({ featureKey } as Prisma.InputJsonValue) : undefined,
        },
      });

      return updated;
    });

    return this.toWalletView(wallet);
  }

  async grantTokensByAdmin(userIdRaw: string, tokens: number, reason?: string): Promise<WalletView> {
    const userId = await this.resolveUserId(userIdRaw);

    if (!Number.isInteger(tokens) || tokens <= 0) {
      throw new BadRequestException('tokens must be a positive integer');
    }

    const wallet = await this.prisma.$transaction(async (tx) => {
      await this.ensureWallet(userId, tx);

      const updated = await tx.userRewardWallet.update({
        where: { userId },
        data: {
          aiTokens: { increment: tokens },
          lifetimeAdminGrantedTokens: { increment: tokens },
        },
      });

      await tx.userRewardTransaction.create({
        data: {
          userId,
          type: RewardTransactionType.TOKENS_GRANTED,
          source: RewardTransactionSource.ADMIN_GRANT,
          tokensDelta: tokens,
          note: reason?.trim() || 'Granted by admin',
        },
      });

      return updated;
    });

    return this.toWalletView(wallet);
  }

  async recordReviewActivity(userId: string | undefined, outcome: ReviewOutcome) {
    if (!userId) return null;

    if (outcome === ReviewOutcome.PASS) {
      return this.applyPoints(userId, REVIEW_PASS_POINTS, RewardTransactionSource.REVIEW_PASS);
    }

    if (outcome === ReviewOutcome.RETRY) {
      return this.applyPoints(userId, REVIEW_RETRY_POINTS, RewardTransactionSource.REVIEW_RETRY);
    }

    return this.getWalletByUserId(userId);
  }

  async recordQuizCompletion(userId: string, correctCount: number, questionCount: number) {
    const boundedCorrect = Math.max(0, Math.min(correctCount, questionCount));
    const pointsAwarded =
      QUIZ_COMPLETION_BASE_POINTS + boundedCorrect * QUIZ_CORRECT_ANSWER_POINTS;

    return this.applyPoints(userId, pointsAwarded, RewardTransactionSource.QUIZ_COMPLETED, {
      note: `Quiz completed: ${boundedCorrect}/${questionCount}`,
      metadata: {
        correctCount: boundedCorrect,
        questionCount,
      },
    });
  }

  async recordWritingReviewActivity(userId: string, score: number, issueCount: number) {
    const boundedScore = Math.max(0, Math.min(100, Math.round(score)));
    const safeIssueCount = Math.max(0, Math.round(issueCount));

    const qualityBonus =
      boundedScore >= 90 ? 4 : boundedScore >= 75 ? 3 : boundedScore >= 60 ? 2 : 1;
    const cleanBonus = safeIssueCount === 0 ? 2 : 0;
    const pointsAwarded = WRITING_REVIEW_BASE_POINTS + qualityBonus + cleanBonus;

    const wallet = await this.applyPoints(
      userId,
      pointsAwarded,
      RewardTransactionSource.WRITING_REVIEW,
      {
        note: `Writing review completed: score ${boundedScore}/100`,
        metadata: {
          score: boundedScore,
          issueCount: safeIssueCount,
          basePoints: WRITING_REVIEW_BASE_POINTS,
          qualityBonus,
          cleanBonus,
        },
      },
    );

    return {
      wallet,
      pointsAwarded,
    };
  }

  async getWalletByUserId(userId: string): Promise<WalletView> {
    const wallet = await this.ensureWallet(userId);
    return this.toWalletView(wallet);
  }

  private async applyPoints(
    userId: string,
    pointsDelta: number,
    source: RewardTransactionSource,
    options?: {
      note?: string;
      metadata?: Record<string, number | string | boolean>;
    },
  ): Promise<WalletView> {
    if (!Number.isInteger(pointsDelta) || pointsDelta <= 0) {
      throw new BadRequestException('pointsDelta must be a positive integer');
    }

    const wallet = await this.prisma.$transaction(async (tx) => {
      const existing = await this.ensureWallet(userId, tx);
      const beforePoints = existing.activityPoints;
      const afterPoints = beforePoints + pointsDelta;

      const previousCycle = Math.floor(beforePoints / POINTS_PER_BONUS_CYCLE);
      const nextCycle = Math.floor(afterPoints / POINTS_PER_BONUS_CYCLE);
      const bonusCycles = Math.max(0, nextCycle - previousCycle);
      const bonusTokens = bonusCycles * BONUS_TOKENS_PER_CYCLE;

      const updated = await tx.userRewardWallet.update({
        where: { userId },
        data: {
          activityPoints: { increment: pointsDelta },
          lifetimePoints: { increment: pointsDelta },
          ...(bonusTokens
            ? {
                aiTokens: { increment: bonusTokens },
                lifetimeBonusTokens: { increment: bonusTokens },
              }
            : {}),
        },
      });

      await tx.userRewardTransaction.create({
        data: {
          userId,
          type: RewardTransactionType.POINTS_EARNED,
          source,
          pointsDelta,
          note: options?.note,
          metadata: options?.metadata
            ? (options.metadata as Prisma.InputJsonValue)
            : undefined,
        },
      });

      if (bonusTokens > 0) {
        await tx.userRewardTransaction.create({
          data: {
            userId,
            type: RewardTransactionType.TOKENS_GRANTED,
            source: RewardTransactionSource.ACTIVITY_MILESTONE,
            tokensDelta: bonusTokens,
            note: `Activity milestone reached at ${nextCycle * POINTS_PER_BONUS_CYCLE} points`,
            metadata: {
              pointsPerBonusCycle: POINTS_PER_BONUS_CYCLE,
              bonusTokensPerCycle: BONUS_TOKENS_PER_CYCLE,
              bonusCycles,
            } as Prisma.InputJsonValue,
          },
        });
      }

      return updated;
    });

    return this.toWalletView(wallet);
  }

  private async ensureWallet(userId: string, db: DbClient = this.prisma) {
    return db.userRewardWallet.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
        aiTokens: DEFAULT_BASE_AI_TOKENS,
      },
    });
  }

  private toWalletView(wallet: UserRewardWallet): WalletView {
    const completedCycles = Math.floor(wallet.activityPoints / POINTS_PER_BONUS_CYCLE);
    const nextBonusAtPoints = (completedCycles + 1) * POINTS_PER_BONUS_CYCLE;

    return {
      userId: wallet.userId,
      activityPoints: wallet.activityPoints,
      aiTokens: wallet.aiTokens,
      pointsPerBonusCycle: POINTS_PER_BONUS_CYCLE,
      bonusTokensPerCycle: BONUS_TOKENS_PER_CYCLE,
      pointsToNextBonus: Math.max(0, nextBonusAtPoints - wallet.activityPoints),
      nextBonusAtPoints,
      lifetimePoints: wallet.lifetimePoints,
      lifetimeBonusTokens: wallet.lifetimeBonusTokens,
      lifetimeAdminGrantedTokens: wallet.lifetimeAdminGrantedTokens,
      lifetimeSpentTokens: wallet.lifetimeSpentTokens,
    };
  }

  private async resolveUserId(userIdRaw: string): Promise<string> {
    if (!userIdRaw || userIdRaw.startsWith('g-')) {
      throw new UnauthorizedException('AI features are available only for authenticated users');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userIdRaw },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user.id;
  }
}
