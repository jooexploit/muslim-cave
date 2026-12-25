import { Test, TestingModule } from '@nestjs/testing';
import { AdminMusicFreeController } from './admin-music-free.controller';
import { AdminMusicFreeService } from './admin-music-free.service';
import { AdminAuthGuard } from '../admin/auth/admin-auth.guard';

describe('AdminMusicFreeController', () => {
  let controller: AdminMusicFreeController;
  let service: jest.Mocked<Partial<AdminMusicFreeService>>;

  const mockJob: any = {
    id: 'job-1',
    sourceType: 'CATALOG_ITEM',
    status: 'COMPLETED',
  };

  const mockStats: any = {
    queuedCount: 1,
    processingCount: 0,
    completedCount: 5,
    failedCount: 1,
    totalAssetsCount: 5,
    totalAssetSizeBytes: '10485760',
    activeWorkersCount: 1,
    avgProcessingSeconds: 22.5,
  };

  beforeEach(async () => {
    service = {
      getJobs: jest.fn().mockResolvedValue({
        items: [mockJob],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
      getJobDetails: jest.fn().mockResolvedValue(mockJob),
      getStats: jest.fn().mockResolvedValue(mockStats),
      retryJob: jest.fn().mockResolvedValue({ ...mockJob, status: 'QUEUED' }),
      deleteAsset: jest.fn().mockResolvedValue({ deleted: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminMusicFreeController],
      providers: [
        {
          provide: AdminMusicFreeService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(AdminAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AdminMusicFreeController>(AdminMusicFreeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should list jobs with pagination', async () => {
    const res = await controller.getJobs('1', '20');
    expect(service.getJobs).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      status: undefined,
      sourceType: undefined,
    });
    expect(res.success).toBe(true);
    expect(res.data!.items).toHaveLength(1);
  });

  it('should retrieve job statistics', async () => {
    const res = await controller.getStats();
    expect(service.getStats).toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data!.completedCount).toBe(5);
  });

  it('should retrieve individual job details', async () => {
    const res = await controller.getJobDetails('job-1');
    expect(service.getJobDetails).toHaveBeenCalledWith('job-1');
    expect(res.success).toBe(true);
    expect(res.data!.id).toBe('job-1');
  });

  it('should retry a failed job', async () => {
    const mockReq: any = {
      adminUser: { id: 'admin-1' },
      ip: '127.0.0.1',
      headers: {},
    };
    const res = await controller.retryJob('job-1', mockReq);
    expect(service.retryJob).toHaveBeenCalledWith('job-1', 'admin-1', '127.0.0.1');
    expect(res.success).toBe(true);
    expect(res.data!.status).toBe('QUEUED');
  });

  it('should delete a vocal asset', async () => {
    const mockReq: any = {
      adminUser: { id: 'admin-1' },
      ip: '127.0.0.1',
      headers: {},
    };
    const res = await controller.deleteAsset('asset-1', mockReq);
    expect(service.deleteAsset).toHaveBeenCalledWith('asset-1', 'admin-1', '127.0.0.1');
    expect(res.success).toBe(true);
    expect(res.data!.deleted).toBe(true);
  });
});
