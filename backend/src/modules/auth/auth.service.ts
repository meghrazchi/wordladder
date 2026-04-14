import { Injectable, UnauthorizedException, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { GoogleLoginDto, LoginDto } from './dto/login.dto';
import { VerifyEmailDto, RefreshTokenDto } from './dto/verify.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/forgot.dto';
import { randomBytes } from 'crypto';
import { ReviewOutcome, StudyStatus, User, UserStatus, VocabularyProgress } from '@prisma/client';
import { MailerService } from '../../common/mail/mailer.service';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { hashPassword, verifyPassword } from '../../common/auth/password.util';
import { DEFAULT_BASE_AI_TOKENS, RewardsService } from '../rewards/rewards.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailer: MailerService,
    private readonly rewardsService: RewardsService,
  ) {}

  private hashPassword(plain: string): string {
    return hashPassword(plain);
  }

  private buildJwtPayload(user: Pick<User, 'id' | 'email' | 'role' | 'firstName' | 'lastName' | 'name'>) {
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
    };
  }

  private async createTokenPair(user: Pick<User, 'id' | 'email' | 'role' | 'firstName' | 'lastName' | 'name'>) {
    const accessToken = await this.signAccessToken(this.buildJwtPayload(user));
    const refreshToken = await this.createRefreshToken(user.id);
    return { accessToken, refreshToken };
  }

  private getGoogleClientId() {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID')?.trim();
    if (!clientId) {
      throw new InternalServerErrorException('Google sign-in is not configured');
    }
    return clientId;
  }

  private getGooglePayloadName(payload: TokenPayload) {
    return (
      payload.name?.trim() ||
      [payload.given_name?.trim(), payload.family_name?.trim()].filter(Boolean).join(' ').trim() ||
      payload.email?.split('@')[0] ||
      'User'
    );
  }

  private isGuestId(value?: string | null): value is string {
    return Boolean(value?.startsWith('g-'));
  }

  private latestDate(first?: Date | null, second?: Date | null) {
    if (!first) return second ?? null;
    if (!second) return first;
    return first > second ? first : second;
  }

  private earliestDate(first?: Date | null, second?: Date | null) {
    if (!first) return second ?? null;
    if (!second) return first;
    return first < second ? first : second;
  }

  private mergeStudyStatus(first: StudyStatus, second: StudyStatus) {
    const priority: Record<StudyStatus, number> = {
      DUE: 5,
      IN_REVIEW: 4,
      NOT_STARTED: 3,
      PAUSED: 2,
      MASTERED: 1,
    };

    return priority[second] > priority[first] ? second : first;
  }

  private mergeReviewOutcome(
    existing: VocabularyProgress,
    incoming: VocabularyProgress,
  ): ReviewOutcome | null {
    const existingUpdatedAt = existing.updatedAt?.getTime() ?? 0;
    const incomingUpdatedAt = incoming.updatedAt?.getTime() ?? 0;

    if (incomingUpdatedAt >= existingUpdatedAt) {
      return incoming.reviewOutcome ?? existing.reviewOutcome ?? null;
    }

    return existing.reviewOutcome ?? incoming.reviewOutcome ?? null;
  }

  private async attachGuestProgress(user: Pick<User, 'id' | 'convertedFromGuestId'>, guestId?: string) {
    if (!this.isGuestId(guestId)) {
      return;
    }

    const guestProgressRows = await this.prisma.vocabularyProgress.findMany({
      where: { guestId },
    });

    if (!guestProgressRows.length && user.convertedFromGuestId) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      for (const guestProgress of guestProgressRows) {
        const existing = await tx.vocabularyProgress.findUnique({
          where: {
            vocabularyId_userId: {
              vocabularyId: guestProgress.vocabularyId,
              userId: user.id,
            },
          },
        });

        if (existing) {
          await tx.vocabularyProgress.update({
            where: { id: existing.id },
            data: {
              status: this.mergeStudyStatus(existing.status, guestProgress.status),
              lastSeenAt: this.latestDate(existing.lastSeenAt, guestProgress.lastSeenAt),
              nextReviewAt: this.earliestDate(existing.nextReviewAt, guestProgress.nextReviewAt),
              reviewOutcome: this.mergeReviewOutcome(existing, guestProgress),
              visits: existing.visits + guestProgress.visits,
            },
          });
          continue;
        }

        await tx.vocabularyProgress.create({
          data: {
            vocabularyId: guestProgress.vocabularyId,
            userId: user.id,
            status: guestProgress.status,
            lastSeenAt: guestProgress.lastSeenAt,
            nextReviewAt: guestProgress.nextReviewAt,
            reviewOutcome: guestProgress.reviewOutcome,
            visits: guestProgress.visits,
          },
        });
      }

      if (guestProgressRows.length) {
        await tx.vocabularyProgress.deleteMany({ where: { guestId } });
      }

      if (!user.convertedFromGuestId) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            convertedFromGuestId: guestId,
            convertedAt: new Date(),
          },
        });
      }
    });
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (user) {
      const token = randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await (this.prisma as any).passwordReset.create({
        data: {
          userId: user.id,
          token,
          expiresAt,
        },
      });
      const appOrigin = this.configService.get<string>('APP_ORIGIN') ?? 'http://localhost:5173';
      const resetLink = `${appOrigin}/reset?token=${token}`;
      await this.mailer.sendMail(
        user.email,
        'Reset your Wort Ladder password',
        `<p>Hi ${user.firstName ?? 'there'},</p><p>Click the link below to reset your password. This link expires in 1 hour.</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you did not request this, you can ignore this email.</p>`,
      );
    }
    return { message: 'If the email exists, a reset link was sent.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const record = await (this.prisma as any).passwordReset.findUnique({ where: { token: dto.token } });
    if (!record) throw new BadRequestException('Invalid token');
    if (record.usedAt) throw new BadRequestException('Token already used');
    if (record.expiresAt < new Date()) throw new BadRequestException('Token expired');

    const hash = this.hashPassword(dto.password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash: hash } }),
      (this.prisma as any).passwordReset.update({
        where: { token: dto.token },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Password updated. You can now log in.' };
  }

  private verifyPassword(plain: string, stored: string): boolean {
    return verifyPassword(plain, stored);
  }

  async register(registerDto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: registerDto.email } });
    if (existing) {
      throw new BadRequestException('Email already registered');
    }

    const passwordHash = this.hashPassword(registerDto.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: registerDto.email,
          firstName: registerDto.firstName,
          lastName: registerDto.lastName,
          name: `${registerDto.firstName} ${registerDto.lastName}`.trim(),
          passwordHash,
          status: UserStatus.PENDING_VERIFICATION,
          role: registerDto.role ?? 'USER',
          settings: registerDto.level
            ? {
                create: {
                  preferredLevel: registerDto.level,
                },
              }
            : undefined,
          rewardWallet: {
            create: {
              aiTokens: DEFAULT_BASE_AI_TOKENS,
            },
          },
        },
      });

      const token = randomBytes(24).toString('hex');
      await this.prisma.emailVerification.create({
        data: {
          userId: user.id,
          token,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      const appOrigin = this.configService.get<string>('APP_ORIGIN') ?? 'http://localhost:5173';
      const verifyLink = `${appOrigin}/verify?token=${token}`;
      await this.mailer.sendMail(
        user.email,
        'Verify your Wort Ladder account',
        `<p>Hi ${user.firstName ?? 'there'},</p><p>Please verify your email by clicking the link below:</p><p><a href="${verifyLink}">${verifyLink}</a></p><p>If you did not request this, please ignore.</p>`,
      );
      this.logger.log(`Registration: verification email queued to ${user.email}`);

      await this.attachGuestProgress(user, registerDto.guestId);

      return { message: 'Registered. Check your email to verify.' };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new BadRequestException('Email already registered');
      }
      this.logger.error(
        `Registration failed for ${registerDto.email}: ${error?.message ?? 'unknown error'}`,
      );
      throw new InternalServerErrorException(error?.message ?? 'Could not complete registration');
    }
  }

  async verify(dto: VerifyEmailDto) {
    const record = await this.prisma.emailVerification.findUnique({
      where: { token: dto.token },
      include: { user: true },
    });
    if (!record) throw new BadRequestException('Invalid token');
    if (record.expiresAt < new Date()) throw new BadRequestException('Token expired');

    const user = record.user;
    if (!user) throw new BadRequestException('Invalid token');

    const alreadyUsed = !!record.usedAt;

    if (!alreadyUsed) {
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: record.userId },
          data: { status: UserStatus.ACTIVE, registeredAt: new Date() },
        }),
        this.prisma.emailVerification.update({
          where: { token: dto.token },
          data: { usedAt: new Date() },
        }),
      ]);
    }

    const authenticatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), status: UserStatus.ACTIVE },
    });

    await this.attachGuestProgress(authenticatedUser, dto.guestId);
    await this.rewardsService.getWalletByUserId(authenticatedUser.id);

    const { accessToken, refreshToken } = await this.createTokenPair(authenticatedUser);

    return {
      message: alreadyUsed ? 'Email already verified. Logged in.' : 'Email verified. You are now logged in.',
      accessToken,
      refreshToken,
      userId: authenticatedUser.id,
      firstName: authenticatedUser.firstName,
      lastName: authenticatedUser.lastName,
      name: authenticatedUser.name,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!this.verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.status === UserStatus.DISABLED) {
      throw new UnauthorizedException('Account disabled');
    }
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new UnauthorizedException('Please verify your email first');
    }

    const authenticatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.attachGuestProgress(authenticatedUser, dto.guestId);
    await this.rewardsService.getWalletByUserId(authenticatedUser.id);

    return this.createTokenPair(authenticatedUser);
  }

  async loginWithGoogle(dto: GoogleLoginDto) {
    const googleClientId = this.getGoogleClientId();

    let payload: TokenPayload | undefined;

    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }

    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException('Google account email is not verified');
    }

    const email = payload.email.toLowerCase();
    const firstName = payload.given_name?.trim() || null;
    const lastName = payload.family_name?.trim() || null;
    const displayName = this.getGooglePayloadName(payload);
    const lastLoginAt = new Date();

    const existingByGoogle = await this.prisma.user.findUnique({
      where: { googleSubject: payload.sub },
    });
    const existingByEmail = existingByGoogle
      ? null
      : await this.prisma.user.findUnique({
          where: { email },
        });

    let user = existingByGoogle ?? existingByEmail;

    if (user?.status === UserStatus.DISABLED) {
      throw new UnauthorizedException('Account disabled');
    }

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          googleSubject: payload.sub,
          firstName,
          lastName,
          name: displayName,
          status: UserStatus.ACTIVE,
          registeredAt: lastLoginAt,
          lastLoginAt,
          rewardWallet: {
            create: {
              aiTokens: DEFAULT_BASE_AI_TOKENS,
            },
          },
        },
      });
    } else {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleSubject: user.googleSubject ?? payload.sub,
          status: user.status === UserStatus.PENDING_VERIFICATION ? UserStatus.ACTIVE : user.status,
          registeredAt: user.status === UserStatus.PENDING_VERIFICATION ? lastLoginAt : user.registeredAt,
          firstName: user.firstName ?? firstName,
          lastName: user.lastName ?? lastName,
          name: user.name ?? displayName,
          lastLoginAt,
        },
      });
    }

    await this.attachGuestProgress(user, dto.guestId);
    await this.rewardsService.getWalletByUserId(user.id);

    return this.createTokenPair(user);
  }

  async refresh(dto: RefreshTokenDto) {
    const incoming = dto.refreshToken;
    if (!incoming) throw new UnauthorizedException('Missing refresh token');

    const tokens = await this.prisma.refreshToken.findMany({
      where: {
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    const match = tokens.find((token) => this.verifyPassword(incoming, token.tokenHash));
    if (!match) throw new UnauthorizedException('Invalid refresh token');
    const user = match.user;
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account not active');
    }

    await this.prisma.refreshToken.update({
      where: { id: match.id },
      data: { revokedAt: new Date() },
    });

    return this.createTokenPair(user);
  }

  private async createRefreshToken(userId: string) {
    const token = randomBytes(32).toString('hex');
    const tokenHash = this.hashPassword(token);
    const expiresIn =
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ??
      this.configService.get<string>('JWT_EXPIRES_IN_REFRESH') ??
      '7d';
    const expiresAt = new Date(Date.now() + this.parseDuration(expiresIn));
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });
    return token;
  }

  private parseDuration(value: string): number {
    if (value.endsWith('d')) {
      return Number(value.replace('d', '')) * 24 * 60 * 60 * 1000;
    }
    if (value.endsWith('h')) {
      return Number(value.replace('h', '')) * 60 * 60 * 1000;
    }
    if (value.endsWith('m')) {
      return Number(value.replace('m', '')) * 60 * 1000;
    }
    return Number(value) * 1000;
  }

  private async signAccessToken(payload: {
    sub: string;
    email: string;
    role: string;
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
  }) {
    const options: JwtSignOptions = {
      secret: this.configService.get<string>('JWT_SECRET') ?? 'dev-secret',
      expiresIn: (this.configService.get<string>('JWT_EXPIRES_IN') as JwtSignOptions['expiresIn']) ?? '1h',
    };
    return this.jwtService.signAsync(payload, options);
  }
}
