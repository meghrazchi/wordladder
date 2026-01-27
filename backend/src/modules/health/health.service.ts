import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { HealthStatusDto } from './dto/health-status.dto';
import type { Cache } from 'cache-manager';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly prisma: PrismaService,
  ) {}

  async getStatus(): Promise<HealthStatusDto> {
    const cachedTimestamp = await this.cacheManager.get<string>('health:last');
    const timestamp = new Date().toISOString();
    await this.cacheManager.set('health:last', timestamp, 10_000);

    const dbConnected = await this.checkDatabase();

    return {
      status: dbConnected ? 'ok' : 'degraded',
      uptime: process.uptime(),
      timestamp,
      cache: {
        lastSeen: cachedTimestamp,
      },
      database: {
        connected: dbConnected,
      },
    };
  }

  private async checkDatabase() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      this.logger.warn('Database connectivity check failed', error as Error);
      return false;
    }
  }
}
