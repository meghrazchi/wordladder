import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MailerService } from '../../common/mail/mailer.service';
import { ReviewOutcome, StudyStatus, UserStatus } from '@prisma/client';

const verifyIdTokenMock = jest.fn();

jest.mock('crypto', () => {
  const actual = jest.requireActual('crypto');
  return {
    ...actual,
    randomBytes: jest.fn(),
  };
});

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({
    verifyIdToken: verifyIdTokenMock,
  })),
}));

describe('AuthService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    emailVerification: {
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    vocabularyProgress: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(async (input: any) => {
      if (typeof input === 'function') {
        return input(prisma);
      }
      for (const action of input) {
        await action;
      }
    }),
  } as unknown as PrismaService;

  const jwtService = {
    signAsync: jest.fn(),
  } as unknown as JwtService;

  const config = {
    get: jest.fn((key: string) => {
      const map: Record<string, string> = {
        APP_ORIGIN: 'https://app.test',
        GOOGLE_CLIENT_ID: 'google-client-id',
        JWT_SECRET: 'test-secret',
        JWT_EXPIRES_IN: '1h',
        JWT_REFRESH_EXPIRES_IN: '7d',
      };
      return map[key];
    }),
  } as unknown as ConfigService;

  const mailer = {
    sendMail: jest.fn(),
  } as unknown as MailerService;
  const rewards = {
    getWalletByUserId: jest.fn().mockResolvedValue(undefined),
  };

  const mockRandomBytes = randomBytes as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRandomBytes.mockImplementation((size: number) => Buffer.from('a'.repeat(size)));
  });

  it('throws BadRequest when registering an existing email', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue({ id: 'u1' });
    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);

    await expect(
      service.register({
        email: 'user@test.com',
        password: 'Password123',
        firstName: 'Test',
        lastName: 'User',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('registers a new user and sends verification email', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(null);
    prisma.user.create = jest.fn().mockResolvedValue({
      id: 'u2',
      email: 'new@test.com',
      firstName: 'New',
      lastName: 'User',
    });
    prisma.emailVerification.create = jest.fn().mockResolvedValue({ id: 'v1' });
    mailer.sendMail = jest.fn().mockResolvedValue(undefined);

    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);

    const result = await service.register({
      email: 'new@test.com',
      password: 'Password123',
      firstName: 'New',
      lastName: 'User',
    });

    expect(result.message).toMatch(/Registered/i);
    expect(prisma.user.create).toHaveBeenCalled();
    expect(prisma.emailVerification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'u2', token: expect.any(String) }),
      }),
    );
    expect(mailer.sendMail).toHaveBeenCalledWith(
      'new@test.com',
      expect.stringMatching(/Verify/),
      expect.stringContaining('/verify?token='),
    );
  });

  it('rejects login with an invalid password', async () => {
    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);
    const passwordHash = (service as any).hashPassword('Correct123');

    prisma.user.findUnique = jest.fn().mockResolvedValue({
      id: 'u3',
      email: 'user@test.com',
      passwordHash,
      status: UserStatus.ACTIVE,
    });

    await expect(
      service.login({ email: 'user@test.com', password: 'bad' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('logs in with valid credentials and returns tokens', async () => {
    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);
    // use service hashing helper to create a valid stored hash
    const passwordHash = (service as any).hashPassword('Pass1234');

    prisma.user.findUnique = jest.fn().mockResolvedValue({
      id: 'u4',
      email: 'user@test.com',
      passwordHash,
      status: UserStatus.ACTIVE,
      role: 'USER',
      firstName: 'Test',
      lastName: 'User',
      name: 'Test User',
    });
    prisma.user.update = jest.fn().mockResolvedValue({
      id: 'u4',
      email: 'user@test.com',
      passwordHash,
      status: UserStatus.ACTIVE,
      role: 'USER',
      firstName: 'Test',
      lastName: 'User',
      name: 'Test User',
      convertedFromGuestId: null,
    });
    prisma.refreshToken.create = jest.fn().mockResolvedValue({ id: 'rt1' });
    jwtService.signAsync = jest.fn().mockResolvedValue('access-token');

    const result = await service.login({ email: 'user@test.com', password: 'Pass1234' });

    expect(jwtService.signAsync).toHaveBeenCalled();
    expect(prisma.refreshToken.create).toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        accessToken: 'access-token',
        refreshToken: expect.any(String),
      }),
    );
  });

  it('transfers guest progress into an existing account on login', async () => {
    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);
    const passwordHash = (service as any).hashPassword('Pass1234');

    prisma.user.findUnique = jest.fn().mockResolvedValue({
      id: 'u7',
      email: 'carry@test.com',
      passwordHash,
      status: UserStatus.ACTIVE,
      role: 'USER',
      firstName: 'Carry',
      lastName: 'Over',
      name: 'Carry Over',
      convertedFromGuestId: null,
    });
    prisma.user.update = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'u7',
        email: 'carry@test.com',
        passwordHash,
        status: UserStatus.ACTIVE,
        role: 'USER',
        firstName: 'Carry',
        lastName: 'Over',
        name: 'Carry Over',
        convertedFromGuestId: null,
      })
      .mockResolvedValueOnce({
        id: 'u7',
        convertedFromGuestId: 'g-guest-1',
        convertedAt: new Date('2026-01-04T12:00:00.000Z'),
      });
    prisma.vocabularyProgress.findMany = jest.fn().mockResolvedValue([
      {
        id: 'gp-1',
        vocabularyId: 'v-1',
        guestId: 'g-guest-1',
        status: StudyStatus.DUE,
        lastSeenAt: new Date('2026-01-04T10:00:00.000Z'),
        nextReviewAt: new Date('2026-01-04T11:00:00.000Z'),
        reviewOutcome: ReviewOutcome.RETRY,
        visits: 3,
        updatedAt: new Date('2026-01-04T10:00:00.000Z'),
      },
    ]);
    prisma.vocabularyProgress.findUnique = jest.fn().mockResolvedValue(null);
    prisma.vocabularyProgress.create = jest.fn().mockResolvedValue({ id: 'created-progress' });
    prisma.vocabularyProgress.deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.refreshToken.create = jest.fn().mockResolvedValue({ id: 'rt-login-convert' });
    jwtService.signAsync = jest.fn().mockResolvedValue('carry-access-token');

    const result = await service.login({
      email: 'carry@test.com',
      password: 'Pass1234',
      guestId: 'g-guest-1',
    });

    expect(prisma.vocabularyProgress.findMany).toHaveBeenCalledWith({
      where: { guestId: 'g-guest-1' },
    });
    expect(prisma.vocabularyProgress.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vocabularyId: 'v-1',
          userId: 'u7',
          visits: 3,
        }),
      }),
    );
    expect(prisma.vocabularyProgress.deleteMany).toHaveBeenCalledWith({
      where: { guestId: 'g-guest-1' },
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u7' },
        data: expect.objectContaining({
          convertedFromGuestId: 'g-guest-1',
        }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        accessToken: 'carry-access-token',
        refreshToken: expect.any(String),
      }),
    );
  });

  it('creates a user from Google login and returns tokens', async () => {
    prisma.user.findUnique = jest.fn(({ where }: any) => {
      if (where.googleSubject) return Promise.resolve(null);
      if (where.email) return Promise.resolve(null);
      return Promise.resolve(null);
    });
    prisma.user.create = jest.fn().mockResolvedValue({
      id: 'u5',
      email: 'google@test.com',
      googleSubject: 'google-subject-1',
      status: UserStatus.ACTIVE,
      role: 'USER',
      firstName: 'Google',
      lastName: 'User',
      name: 'Google User',
    });
    prisma.refreshToken.create = jest.fn().mockResolvedValue({ id: 'rt2' });
    jwtService.signAsync = jest.fn().mockResolvedValue('google-access-token');
    verifyIdTokenMock.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-subject-1',
        email: 'google@test.com',
        email_verified: true,
        given_name: 'Google',
        family_name: 'User',
        name: 'Google User',
      }),
    });

    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);
    const result = await service.loginWithGoogle({ idToken: 'google-id-token' });

    expect(verifyIdTokenMock).toHaveBeenCalledWith({
      idToken: 'google-id-token',
      audience: 'google-client-id',
    });
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'google@test.com',
          googleSubject: 'google-subject-1',
          status: UserStatus.ACTIVE,
        }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        accessToken: 'google-access-token',
        refreshToken: expect.any(String),
      }),
    );
  });

  it('links Google login to an existing pending email account', async () => {
    prisma.user.findUnique = jest.fn(({ where }: any) => {
      if (where.googleSubject) return Promise.resolve(null);
      if (where.email === 'existing@test.com') {
        return Promise.resolve({
          id: 'u6',
          email: 'existing@test.com',
          googleSubject: null,
          status: UserStatus.PENDING_VERIFICATION,
          role: 'USER',
          firstName: null,
          lastName: null,
          name: null,
          registeredAt: new Date('2026-01-01T00:00:00.000Z'),
        });
      }
      return Promise.resolve(null);
    });
    prisma.user.update = jest.fn().mockResolvedValue({
      id: 'u6',
      email: 'existing@test.com',
      googleSubject: 'google-subject-2',
      status: UserStatus.ACTIVE,
      role: 'USER',
      firstName: 'Existing',
      lastName: 'User',
      name: 'Existing User',
    });
    prisma.refreshToken.create = jest.fn().mockResolvedValue({ id: 'rt3' });
    jwtService.signAsync = jest.fn().mockResolvedValue('linked-access-token');
    verifyIdTokenMock.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-subject-2',
        email: 'existing@test.com',
        email_verified: true,
        given_name: 'Existing',
        family_name: 'User',
        name: 'Existing User',
      }),
    });

    const service = new AuthService(prisma, jwtService, config, mailer, rewards as any);
    const result = await service.loginWithGoogle({ idToken: 'google-id-token-2' });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u6' },
        data: expect.objectContaining({
          googleSubject: 'google-subject-2',
          status: UserStatus.ACTIVE,
        }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        accessToken: 'linked-access-token',
        refreshToken: expect.any(String),
      }),
    );
  });
});
