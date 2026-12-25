import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface CacheMetrics {
  hits: number;
  misses: number;
  hitRatioPercentage: number;
  keysCount: number;
  usedMemoryHuman: string;
  connectedClients: number;
  uptimeSeconds: number;
  isOnline: boolean;
}

export const CACHE_TTL = {
  CATEGORIES: 86400,    // 24 hours
  CREATORS: 43200,      // 12 hours
  SERIES: 43200,        // 12 hours
  BROWSE: 21600,        // 6 hours
  AUDIO_ITEMS: 7200,    // 2 hours
  RADIO_STATIONS: 3600, // 1 hour
} as const;

export const CACHE_PREFIX = {
  CATEGORY: 'mc:cat:',
  CREATOR: 'mc:creator:',
  SERIES: 'mc:series:',
  BROWSE: 'mc:browse:',
  AUDIO_ITEM: 'mc:item:',
  RADIO: 'mc:radio:',
} as const;

@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private client: Redis | null = null;
  private isOnline = false;

  // Single-Flight Stampede Mitigation Map
  private readonly inFlightPromises = new Map<string, Promise<any>>();

  // In-Memory Hit/Miss Counters
  private hits = 0;
  private misses = 0;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const redisHost = this.configService.get<string>('REDIS_HOST', 'localhost');
    const redisPort = Number(this.configService.get<number>('REDIS_PORT', 6379)) || 6379;
    const redisPassword = this.configService.get<string>('REDIS_PASSWORD');
    const redisDb = Number(this.configService.get<number>('REDIS_DB', 0)) || 0;

    try {
      this.client = new Redis({
        host: redisHost,
        port: redisPort,
        password: redisPassword || undefined,
        db: redisDb,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false, // Prevents hanging requests when Redis is offline
        connectTimeout: 3000,
        lazyConnect: true,
        retryStrategy: (times) => {
          if (times > 5) {
            return Math.min(times * 1000, 30000);
          }
          return 2000;
        },
      });

      this.client.on('connect', () => {
        this.isOnline = true;
        this.logger.log(`Connected to Redis at ${redisHost}:${redisPort} (DB ${redisDb})`);
      });

      this.client.on('ready', () => {
        this.isOnline = true;
      });

      this.client.on('error', (err) => {
        if (this.isOnline) {
          this.logger.warn(`Redis disconnected: ${err.message}. Gracefully falling back to DB.`);
        }
        this.isOnline = false;
      });

      this.client.on('close', () => {
        this.isOnline = false;
      });

      // Connect asynchronously without blocking bootstrap
      this.client.connect().catch((err) => {
        this.isOnline = false;
        this.logger.warn(`Redis unavailable at ${redisHost}:${redisPort} (${err.message}). Operating in DB fallback mode.`);
      });
    } catch (err: any) {
      this.logger.error(`Failed to initialize Redis client: ${err.message}`);
      this.isOnline = false;
    }
  }

  onModuleDestroy() {
    if (this.client) {
      try {
        this.client.disconnect();
      } catch {}
    }
  }

  /**
   * Cache-Aside with Single-Flight Stampede Mitigation & Jitter
   */
  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    if (!this.isOnline || !this.client) {
      this.misses++;
      return fetcher();
    }

    try {
      const cached = await this.client.get(key);
      if (cached !== null) {
        this.hits++;
        return JSON.parse(cached) as T;
      }
    } catch (err: any) {
      this.logger.debug(`Redis GET failed for "${key}": ${err.message}`);
    }

    // Cache Miss: Coalesce multiple concurrent requests for the same key
    let inFlight = this.inFlightPromises.get(key);
    if (!inFlight) {
      inFlight = (async () => {
        try {
          const freshData = await fetcher();
          if (this.isOnline && this.client && freshData !== undefined) {
            // Add ±10% TTL jitter to prevent stampedes across synchronized expiration
            const jitter = Math.floor(ttlSeconds * (0.9 + Math.random() * 0.2));
            await this.client.set(key, JSON.stringify(freshData), 'EX', jitter);
          }
          return freshData;
        } catch (error) {
          throw error;
        } finally {
          this.inFlightPromises.delete(key);
        }
      })();

      this.inFlightPromises.set(key, inFlight);
      this.misses++;
    }

    return inFlight as Promise<T>;
  }

  /**
   * Explicit Key Invalidation
   */
  async del(key: string): Promise<void> {
    if (!this.isOnline || !this.client) return;
    try {
      await this.client.del(key);
    } catch (err: any) {
      this.logger.warn(`Redis DEL error for "${key}": ${err.message}`);
    }
  }

  /**
   * Non-blocking Pattern Invalidation using SCAN (Never KEYS *)
   */
  async invalidatePattern(pattern: string): Promise<number> {
    if (!this.isOnline || !this.client) return 0;

    let cursor = '0';
    let totalPurged = 0;

    try {
      do {
        const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.unlink(...keys);
          totalPurged += keys.length;
        }
      } while (cursor !== '0');

      if (totalPurged > 0) {
        this.logger.log(`Invalidated ${totalPurged} keys matching pattern: "${pattern}"`);
      }
      return totalPurged;
    } catch (err: any) {
      this.logger.warn(`Redis SCAN invalidate failed for pattern "${pattern}": ${err.message}`);
      return 0;
    }
  }

  /**
   * Real-Time Cache Observability
   */
  async getMetrics(): Promise<CacheMetrics> {
    const totalRequests = this.hits + this.misses;
    const hitRatioPercentage = totalRequests > 0 ? Number(((this.hits / totalRequests) * 100).toFixed(2)) : 0;

    let keysCount = 0;
    let usedMemoryHuman = '0B';
    let connectedClients = 0;
    let uptimeSeconds = 0;

    if (this.isOnline && this.client) {
      try {
        const info = await this.client.info();
        keysCount = await this.client.dbsize();

        const memMatch = info.match(/used_memory_human:(.+)/);
        if (memMatch) usedMemoryHuman = memMatch[1].trim();

        const clientsMatch = info.match(/connected_clients:(\d+)/);
        if (clientsMatch) connectedClients = parseInt(clientsMatch[1], 10);

        const uptimeMatch = info.match(/uptime_in_seconds:(\d+)/);
        if (uptimeMatch) uptimeSeconds = parseInt(uptimeMatch[1], 10);
      } catch (err: any) {
        this.logger.warn(`Failed to collect Redis INFO: ${err.message}`);
      }
    }

    return {
      hits: this.hits,
      misses: this.misses,
      hitRatioPercentage,
      keysCount,
      usedMemoryHuman,
      connectedClients,
      uptimeSeconds,
      isOnline: this.isOnline,
    };
  }

  isCacheOnline(): boolean {
    return this.isOnline;
  }

  getClient(): Redis | null {
    return this.isOnline ? this.client : null;
  }
}
