import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole, UserStatus } from '@prisma/client';
import { MailerService } from '../../common/mail/mailer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    refreshToken: {
      deleteMany: jest.fn(),
    },
    session: {
      deleteMany: jest.fn(),
    },
    passwordReset: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(async (input: any) => {
      if (typeof input === 'function') {
        return input(prisma);
      }
      return input;
    }),
  } as unknown as PrismaService;

  const mailer = {
    sendMail: jest.fn(),
  } as unknown as MailerService;

  const config = {
    get: jest.fn(),
  } as unknown as ConfigService;

  const rewards = {
    grantTokensByAdmin: jest.fn(),
  };
  const vocabularyEmbeddings = {
    syncVocabularyEmbedding: jest.fn(),
    backfillMissingEmbeddings: jest.fn(),
  };

  const baseUser = {
    id: 'u1',
    email: 'user@test.com',
    name: 'Test User',
    firstName: 'Test',
    lastName: 'User',
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    registeredAt: new Date('2026-01-01T00:00:00.000Z'),
    lastLoginAt: new Date('2026-01-02T00:00:00.000Z'),
    convertedFromGuestId: null,
    convertedAt: null,
    passwordHash: 'hash',
    googleSubject: null,
    _count: {
      progresses: 3,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.passwordReset.deleteMany = jest.fn().mockResolvedValue({ count: 0 });
  });

  it('updates user fields without treating omitted password as a password change', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);
    prisma.user.update = jest.fn().mockResolvedValue({
      ...baseUser,
      firstName: 'Updated',
      lastName: 'Name',
      name: 'Updated Name',
    });

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    const result = await service.updateUser('u1', {
      firstName: 'Updated',
      lastName: 'Name',
      role: UserRole.USER,
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({
          passwordHash: expect.anything(),
        }),
      }),
    );
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    expect(result.name).toBe('Updated Name');
  });

  it('revokes tokens and sessions when admin sets a new password', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);
    prisma.user.update = jest.fn().mockResolvedValue(baseUser);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await service.updateUser('u1', {
      role: UserRole.USER,
      password: 'Password123',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          passwordHash: expect.any(String),
        }),
      }),
    );
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(prisma.passwordReset.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
  });

  it('rejects a blank password when it is explicitly provided', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await expect(
      service.updateUser('u1', {
        role: UserRole.USER,
        password: '',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an empty first name', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await expect(
      service.updateUser('u1', {
        firstName: '',
        role: UserRole.USER,
      }),
    ).rejects.toThrow('First name and last name are required');
  });

  it('rejects an empty last name', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await expect(
      service.updateUser('u1', {
        lastName: '   ',
        role: UserRole.USER,
      }),
    ).rejects.toThrow('First name and last name are required');
  });

  it('rejects unchanged user updates', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(baseUser);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await expect(
      service.updateUser('u1', {
        firstName: 'Test',
        lastName: 'User',
        role: UserRole.USER,
      }),
    ).rejects.toThrow('No changes to save');

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('throws when the target user does not exist', async () => {
    prisma.user.findUnique = jest.fn().mockResolvedValue(null);

    const service = new AdminService(
      prisma,
      mailer,
      config,
      rewards as any,
      vocabularyEmbeddings as any,
    );

    await expect(service.updateUser('missing', { role: UserRole.USER })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
