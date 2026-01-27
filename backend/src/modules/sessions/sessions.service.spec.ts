import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Test } from '@nestjs/testing';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { SessionsService } from './sessions.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('SessionsService', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  const cache = {
    set: jest.fn(),
  } as unknown as Cache;

  const prisma = {
    session: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a session and caches it', async () => {
    const session = { id: 's1', note: 'hello', userId: 'u1' };
    prisma.session.create = jest.fn().mockResolvedValue(session);

    const module = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    const service = module.get(SessionsService);
    const result = await service.create({ note: 'hello', userId: 'u1' });

    expect(result).toEqual(session);
    expect(cache.set).toHaveBeenCalledWith('session:s1', session, 60_000);
  });

  it('throws ServiceUnavailableException when create fails', async () => {
    prisma.session.create = jest.fn().mockRejectedValue(new Error('db down'));

    const module = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    const service = module.get(SessionsService);

    await expect(service.create({ note: 'x', userId: 'u1' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('returns recent sessions from prisma', async () => {
    const sessions = [{ id: '1' }, { id: '2' }];
    prisma.session.findMany = jest.fn().mockResolvedValue(sessions);

    const module = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    const service = module.get(SessionsService);
    const result = await service.findRecent();

    expect(result).toEqual(sessions);
    expect(prisma.session.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  });

  it('returns an empty array when prisma throws in findRecent', async () => {
    prisma.session.findMany = jest.fn().mockRejectedValue(new Error('timeout'));

    const module = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    const service = module.get(SessionsService);
    const result = await service.findRecent();

    expect(result).toEqual([]);
  });
});
