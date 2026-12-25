import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  CanActivate,
  ExecutionContext,
  SetMetadata,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { RedisCacheService } from '../cache/redis-cache.service';

export interface RateLimitOptions {
  keyPrefix: string;
  limit: number;
  ttlSeconds: number;
  useUserIdIfPresent?: boolean;
  errorMessage?: string;
}

export const RATE_LIMIT_METADATA_KEY = 'custom_rate_limit_options';
export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_METADATA_KEY, options);

interface RateLimitRecord {
  timestamps: number[];
  blockedUntil?: number;
}

@Injectable()
export class RateLimiterService {
  private readonly logger = new Logger(RateLimiterService.name);
  private readonly records = new Map<string, RateLimitRecord>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    @Optional() private readonly redisCache?: RedisCacheService,
  ) {
    // Periodic sweep every 5 minutes to prevent memory leak
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Consumes one attempt against key.
   * Uses Redis sorted set for distributed rate limiting across multiple API instances
   * and application restarts, seamlessly falling back to in-memory sliding window when Redis is offline.
   */
  async consume(
    key: string,
    limit: number,
    ttlSeconds: number,
    customMessage?: string,
  ): Promise<{ remaining: number; retryAfterSeconds?: number }> {
    // 1. Try Redis distributed rate limiting if online
    const client = this.redisCache?.getClient();
    if (client) {
      try {
        const now = Date.now();
        const windowStart = now - ttlSeconds * 1000;
        const redisKey = `mc:rl:${key}`;
        const member = `${now}:${Math.random().toString(36).substring(2, 8)}`;

        const multi = client.multi();
        multi.zremrangebyscore(redisKey, 0, windowStart);
        multi.zadd(redisKey, now, member);
        multi.zcard(redisKey);
        multi.expire(redisKey, ttlSeconds);

        const results = await multi.exec();
        const count = (results?.[2]?.[1] as number) || 1;

        if (count > limit) {
          const retryAfterSeconds = ttlSeconds;
          this.logger.warn(`[Distributed Redis] Rate limit triggered for key "${key}" (${count}/${limit} req in ${ttlSeconds}s)`);
          throw new HttpException(
            {
              statusCode: HttpStatus.TOO_MANY_REQUESTS,
              message:
                customMessage ||
                `Too many requests. Rate limit of ${limit} requests per ${ttlSeconds}s exceeded. Please try again in ${retryAfterSeconds}s.`,
              retryAfter: retryAfterSeconds,
              timestamp: new Date().toISOString(),
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        return { remaining: Math.max(0, limit - count) };
      } catch (err) {
        if (err instanceof HttpException) throw err;
        this.logger.warn(`Redis rate limit error for "${key}": ${err instanceof Error ? err.message : String(err)}. Falling back to in-memory.`);
      }
    }

    // 2. In-memory sliding window fallback
    return this.consumeMemory(key, limit, ttlSeconds, customMessage);
  }

  /**
   * Synchronous / in-memory rate limiting fallback
   */
  private consumeMemory(
    key: string,
    limit: number,
    ttlSeconds: number,
    customMessage?: string,
  ): { remaining: number; retryAfterSeconds?: number } {
    const now = Date.now();
    const ttlMs = ttlSeconds * 1000;
    const windowStart = now - ttlMs;

    let record = this.records.get(key);
    if (!record) {
      record = { timestamps: [] };
      this.records.set(key, record);
    }

    // Check if actively blocked
    if (record.blockedUntil && record.blockedUntil > now) {
      const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message:
            customMessage ||
            `Too many requests. Please wait ${retryAfterSeconds} second(s) before trying again.`,
          retryAfter: retryAfterSeconds,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Filter timestamps within window
    record.timestamps = record.timestamps.filter((t) => t > windowStart);

    if (record.timestamps.length >= limit) {
      // Set cooldown block for the remainder of the window or at least 15s
      const oldest = record.timestamps[0];
      const expiry = oldest + ttlMs;
      record.blockedUntil = Math.max(now + 15000, expiry);
      const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);

      this.logger.warn(`Rate limit triggered for key "${key}" (limit: ${limit}/${ttlSeconds}s)`);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message:
            customMessage ||
            `Too many requests. Rate limit of ${limit} requests per ${ttlSeconds}s exceeded. Please try again in ${retryAfterSeconds}s.`,
          retryAfter: retryAfterSeconds,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Record this attempt
    record.timestamps.push(now);
    const remaining = Math.max(0, limit - record.timestamps.length);
    return { remaining };
  }

  /**
   * Cleans up expired records from memory.
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, record] of this.records.entries()) {
      record.timestamps = record.timestamps.filter((t) => t > now - 3600 * 1000);
      if (
        record.timestamps.length === 0 &&
        (!record.blockedUntil || record.blockedUntil <= now)
      ) {
        this.records.delete(key);
      }
    }
  }

  /**
   * Resets rate limit for a specific key (e.g. on successful login).
   */
  async reset(key: string): Promise<void> {
    this.records.delete(key);
    const client = this.redisCache?.getClient();
    if (client) {
      await client.del(`mc:rl:${key}`).catch(() => {});
    }
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(
      RATE_LIMIT_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const ip =
      request.ip ||
      (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      request.socket.remoteAddress ||
      'unknown_ip';

    const userId = (request as any).user?.id || (request as any).adminUser?.id;
    const identifier = options.useUserIdIfPresent && userId ? `user:${userId}` : `ip:${ip}`;
    const rateLimitKey = `${options.keyPrefix}:${identifier}`;

    try {
      const { remaining } = await this.rateLimiter.consume(
        rateLimitKey,
        options.limit,
        options.ttlSeconds,
        options.errorMessage,
      );

      if (response && !response.headersSent) {
        response.setHeader('X-RateLimit-Limit', options.limit);
        response.setHeader('X-RateLimit-Remaining', remaining);
      }

      return true;
    } catch (err) {
      if (err instanceof HttpException) {
        const resObj: any = err.getResponse();
        if (response && !response.headersSent && resObj?.retryAfter) {
          response.setHeader('Retry-After', String(resObj.retryAfter));
        }
      }
      throw err;
    }
  }
}
