import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MailerService } from '../../common/mail/mailer.service';
import { UserStatus } from '@prisma/client';

jest.mock('crypto', () => {
  const actual = jest.requireActual('crypto');
  return {
    ...actual,
    randomBytes: jest.fn(),
  };
});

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
    $transaction: jest.fn(async (actions: any[]) => {
      for (const action of actions) {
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

  const mockRandomBytes = randomBytes as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRandomBytes.mockImplementation((size: number) => Buffer.from('a'.repeat(size)));
  });

  it('throws BadRequest when registering an existing email', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue({ id: 'u1' });
    const service = new AuthService(prisma, jwtService, config, mailer);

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

    const service = new AuthService(prisma, jwtService, config, mailer);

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
    const service = new AuthService(prisma, jwtService, config, mailer);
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
    const service = new AuthService(prisma, jwtService, config, mailer);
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
    prisma.user.update = jest.fn().mockResolvedValue(undefined);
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
});
