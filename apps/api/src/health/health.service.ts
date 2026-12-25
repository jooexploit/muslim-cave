import { Injectable, Optional, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthStatus } from '@muslim-cave/types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../common/cache/redis-cache.service';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly cache?: RedisCacheService,
    @Optional() @Inject(STORAGE_SERVICE) private readonly storage?: StorageService,
  ) {}

  async checkHealth(): Promise<HealthStatus> {
    const dbPing = await this.prisma.ping();
    const isDbConnected = dbPing.connected;

    const storageDriver = this.configService.get<string>('STORAGE_DRIVER', 'local');
    const isRedisOnline = this.cache?.isCacheOnline() ?? false;
    let redisMetrics;
    if (this.cache && isRedisOnline) {
      try {
        redisMetrics = await this.cache.getMetrics();
      } catch {}
    }

    return {
      status: isDbConnected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: this.configService.get<string>('NODE_ENV') || process.env.NODE_ENV || 'development',
      database: {
        status: isDbConnected ? 'connected' : 'disconnected',
        ...(isDbConnected && typeof dbPing.latencyMs === 'number' ? { latencyMs: dbPing.latencyMs } : {}),
      },
      redis: {
        status: isRedisOnline ? 'connected' : 'disconnected',
        ...(redisMetrics ? {
          hitRatioPercentage: redisMetrics.hitRatioPercentage,
          usedMemoryHuman: redisMetrics.usedMemoryHuman,
        } : {}),
      },
      storage: {
        driver: storageDriver,
        status: 'ok',
      },
    };
  }
}
