import { Test, TestingModule } from '@nestjs/testing';
import { HealthStatus } from '@muslim-cave/types';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let healthService: jest.Mocked<Partial<HealthService>>;

  const mockHealthStatus: HealthStatus = {
    status: 'ok',
    timestamp: '2026-11-14T12:00:00.000Z',
    uptime: 123.45,
    environment: 'test',
    database: {
      status: 'connected',
      latencyMs: 3,
    },
  };

  beforeEach(async () => {
    healthService = {
      checkHealth: jest.fn().mockResolvedValue(mockHealthStatus),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: healthService,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getHealth', () => {
    it('should return health status from health service', async () => {
      const result = await controller.getHealth();

      expect(healthService.checkHealth).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockHealthStatus);
    });
  });
});
