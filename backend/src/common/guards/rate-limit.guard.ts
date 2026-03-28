import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { createHash } from 'crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import {
  RATE_LIMIT_OPTIONS_KEY,
  type RateLimitOptions,
  SKIP_RATE_LIMIT_KEY,
} from '../decorators/rate-limit.decorator';
import { RateLimitService } from '../services/rate-limit.service';

type RequestWithRoute = FastifyRequest & {
  routeOptions?: {
    url?: string;
  };
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly enabled: boolean;
  private readonly defaultLimit: number;
  private readonly defaultWindowMs: number;

  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
    private readonly rateLimitService: RateLimitService,
  ) {
    this.enabled = this.readBoolean('RATE_LIMIT_ENABLED', true);
    this.defaultLimit = this.readNumber('RATE_LIMIT_GLOBAL_LIMIT', 300);
    this.defaultWindowMs = this.readNumber('RATE_LIMIT_GLOBAL_WINDOW_MS', 60_000);
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.enabled || context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithRoute>();
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    const path = this.getRoutePath(request);

    if (
      request.method === 'OPTIONS' ||
      path === '/health' ||
      path === '/docs' ||
      path.startsWith('/docs/')
    ) {
      return true;
    }

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return true;
    }

    const routeOptions =
      this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_OPTIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? {
        limit: this.defaultLimit,
        windowMs: this.defaultWindowMs,
      };

    const key = this.buildBucketKey(request, routeOptions, path);
    const result = this.rateLimitService.consume(key, routeOptions.limit, routeOptions.windowMs);

    reply.header('X-RateLimit-Limit', String(result.limit));
    reply.header('X-RateLimit-Remaining', String(result.remaining));
    reply.header('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

    if (!result.allowed) {
      reply.header('Retry-After', String(result.retryAfterSeconds));
      throw new HttpException(
        'Too many requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private buildBucketKey(
    request: RequestWithRoute,
    options: RateLimitOptions,
    path: string,
  ) {
    const prefix = options.keyPrefix?.trim() || `${request.method}:${path}`;
    return `${prefix}:${this.getActorKey(request)}`;
  }

  private getActorKey(request: RequestWithRoute) {
    const authHeader = request.headers.authorization?.trim();
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      const digest = createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
      return `token:${digest}`;
    }

    const forwardedFor = request.headers['x-forwarded-for'];
    const forwardedValue = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    const ip =
      forwardedValue?.split(',')[0]?.trim() ||
      request.headers['x-real-ip']?.toString().trim() ||
      request.ip ||
      request.socket?.remoteAddress ||
      'unknown';

    return `ip:${ip}`;
  }

  private getRoutePath(request: RequestWithRoute) {
    return request.routeOptions?.url || request.url.split('?')[0] || '/';
  }

  private readBoolean(name: string, fallback: boolean) {
    const raw = this.configService.get<string | boolean | undefined>(name);
    if (typeof raw === 'boolean') return raw;
    if (typeof raw !== 'string') return fallback;

    const normalized = raw.trim().toLowerCase();
    if (!normalized) return fallback;
    return !['0', 'false', 'no', 'off'].includes(normalized);
  }

  private readNumber(name: string, fallback: number) {
    const raw = this.configService.get<string | number | undefined>(name);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
}
