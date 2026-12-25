import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthService } from './health.service';
import { PrismaService } from '../prisma/prisma.service';

describe('HealthService', () => {
  let service: HealthService;
  let prismaService: jest.Mocked<Partial<PrismaService>>;
  let configService: jest.Mocked<Partial<ConfigService>>;

  beforeEach(async () => {
    prismaService = {
      ping: jest.fn(),
    };

    configService = {
      get: jest.fn().mockImplementation((key: string, defaultValue?: string) => {
        if (key === 'NODE_ENV') return 'test';
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prismaService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkHealth', () => {
    it('should return status "ok" and database "connected" when database is reachable', async () => {
      (prismaService.ping as jest.Mock).mockResolvedValue({
        connected: true,
        latencyMs: 5,
      });

      const result = await service.checkHealth();

      expect(result.status).toBe('ok');
      expect(result.database.status).toBe('connected');
      expect(result.database.latencyMs).toBe(5);
      expect(result.environment).toBe('test');
      expect(typeof result.uptime).toBe('number');
      expect(typeof result.timestamp).toBe('string');
      expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
    });

    it('should return status "degraded" and database "disconnected" when database is unreachable', async () => {
      (prismaService.ping as jest.Mock).mockResolvedValue({
        connected: false,
        error: 'Connection timeout',
      });

      const result = await service.checkHealth();

      expect(result.status).toBe('degraded');
      expect(result.database.status).toBe('disconnected');
      expect(result.database.latencyMs).toBeUndefined();
      expect(result.environment).toBe('test');
    });
  });
});
