import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Test } from '@nestjs/testing';
import { Cache } from 'cache-manager';
import { PrismaService } from '../../prisma/prisma.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  it('returns health payload even when db is unavailable', async () => {
    const cache: Cache = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    } as unknown as Cache;

    const module = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn().mockRejectedValue(new Error('offline')),
          },
        },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    const service = module.get(HealthService);
    const status = await service.getStatus();

    expect(status.status).toBe('degraded');
    expect(status.cache.lastSeen).toBeNull();
  });
});
