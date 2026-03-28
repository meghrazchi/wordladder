import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService } from '../services/rate-limit.service';

describe('RateLimitGuard', () => {
  const makeContext = (path: string, method = 'POST') => {
    const reply = {
      header: jest.fn(),
    };
    const request = {
      method,
      url: path,
      headers: {},
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    };

    const context = {
      getType: () => 'http',
      getHandler: () => 'handler',
      getClass: () => 'class',
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => reply,
      }),
    } as unknown as ExecutionContext;

    return { context, reply };
  };

  const reflector = {
    getAllAndOverride: jest.fn(),
  } as unknown as Reflector;

  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        RATE_LIMIT_ENABLED: 'true',
        RATE_LIMIT_GLOBAL_LIMIT: '2',
        RATE_LIMIT_GLOBAL_WINDOW_MS: '60000',
      };
      return values[key];
    }),
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips health checks', () => {
    const guard = new RateLimitGuard(reflector, config, new RateLimitService());
    const { context, reply } = makeContext('/health', 'GET');

    expect(guard.canActivate(context)).toBe(true);
    expect(reply.header).not.toHaveBeenCalled();
  });

  it('blocks requests after the configured limit', () => {
    reflector.getAllAndOverride = jest.fn().mockReturnValue(undefined);
    const guard = new RateLimitGuard(reflector, config, new RateLimitService());
    const { context, reply } = makeContext('/api/auth/login');

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    try {
      guard.canActivate(context);
      fail('expected a rate limit exception');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(reply.header).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });
});
