import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { SessionDto } from './dto/session.dto';

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async create(dto: CreateSessionDto): Promise<SessionDto> {
    try {
      const session = await this.prisma.session.create({
        data: {
          note: dto.note,
          userId: dto.userId,
        },
      });
      await this.cacheManager.set(`session:${session.id}`, session, 60_000);
      return session;
    } catch (error) {
      this.logger.error('Failed to create session', error as Error);
      throw new ServiceUnavailableException(
        'Database unavailable. Ensure Postgres is running.',
      );
    }
  }

  async findRecent(): Promise<SessionDto[]> {
    try {
      return await this.prisma.session.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
    } catch (error) {
      this.logger.warn('Failed to fetch sessions', error as Error);
      return [];
    }
  }
}
