import { ConfigService } from '@nestjs/config';
import { RedisCacheService, CACHE_TTL } from './redis-cache.service';

describe('RedisCacheService', () => {
  let service: RedisCacheService;
  let configService: ConfigService;

  beforeEach(() => {
    configService = new ConfigService({
      REDIS_HOST: 'localhost',
      REDIS_PORT: 6379,
    });
    service = new RedisCacheService(configService);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should gracefully execute fetcher on cache miss or when Redis is offline', async () => {
    const fetcher = jest.fn().mockResolvedValue({ id: '123', name: 'Test' });
    const result = await service.getOrSet('test:key:1', CACHE_TTL.CATEGORIES, fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ id: '123', name: 'Test' });
  });

  it('should provide metrics structure', async () => {
    const metrics = await service.getMetrics();
    expect(metrics).toHaveProperty('hits');
    expect(metrics).toHaveProperty('misses');
    expect(metrics).toHaveProperty('hitRatioPercentage');
    expect(metrics).toHaveProperty('isOnline');
  });
});
