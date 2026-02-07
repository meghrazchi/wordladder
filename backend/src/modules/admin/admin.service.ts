import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MailerService } from '../../common/mail/mailer.service';
import { UserRole, UserStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
  ) {}

  async stats() {
    const [userCount, activeUsers, vocabCount, reviewCount] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.vocabulary.count(),
      this.prisma.vocabularyProgress.count(),
    ]);
    return { userCount, activeUsers, vocabCount, reviewCount };
  }

  async listUsers(skip = 0, take = 20) {
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
        },
      }),
      this.prisma.user.count(),
    ]);
    return { total, items };
  }

  async updateUserStatus(id: string, status: UserStatus) {
    if (!Object.values(UserStatus).includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    return this.prisma.user.update({ where: { id }, data: { status } });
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

  async listVocabulary(skip = 0, take = 50, languageCode?: string) {
    const where = languageCode ? { languageCode } : undefined;
    const [items, total] = await Promise.all([
      this.prisma.vocabulary.findMany({
        where,
        orderBy: { rank: 'asc' },
        skip,
        take,
        select: {
          id: true,
          word: true,
          level: true,
          languageCode: true,
          rank: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.vocabulary.count({ where }),
    ]);
    return { total, items };
  }

  async upsertVocabulary(id: string | null, data: any) {
    const { word, level, languageCode, rank } = data;
    if (!word || !level || !languageCode || rank === undefined) {
      throw new BadRequestException('word, level, languageCode and rank are required');
    }
    if (id) {
      return this.prisma.vocabulary.update({
        where: { id },
        data,
      });
    }
    return this.prisma.vocabulary.create({ data });
  }

  async deleteVocabulary(id: string) {
    await this.prisma.vocabulary.delete({ where: { id } });
    return { message: 'Deleted' };
  }
}
