import { Injectable } from '@nestjs/common';

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

@Injectable()
export class RateLimitService {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private requestCount = 0;

  consume(key: string, limit: number, windowMs: number): RateLimitResult {
    const now = Date.now();
    this.requestCount += 1;

    if (this.requestCount % 200 === 0) {
      this.cleanupExpiredBuckets(now);
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const freshBucket = {
        count: 1,
        resetAt: now + windowMs,
      };
      this.buckets.set(key, freshBucket);

      return {
        allowed: true,
        limit,
        remaining: Math.max(limit - freshBucket.count, 0),
        resetAt: freshBucket.resetAt,
        retryAfterSeconds: 0,
      };
    }

    existing.count += 1;

    return {
      allowed: existing.count <= limit,
      limit,
      remaining: Math.max(limit - existing.count, 0),
      resetAt: existing.resetAt,
      retryAfterSeconds: Math.max(Math.ceil((existing.resetAt - now) / 1000), 1),
    };
  }

  private cleanupExpiredBuckets(now: number) {
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }
}
