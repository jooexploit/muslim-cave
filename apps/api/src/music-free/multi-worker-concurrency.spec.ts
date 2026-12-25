import { Test, TestingModule } from '@nestjs/testing';
import { ProcessingJobService } from './processing-job.service';
import { ServerLoadProtectionService } from '../common/queue/server-load-protection.service';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUE_ADMISSION_CONFIG } from '../common/queue/queue-admission.config';
import { MusicFreeJobStatus } from '@prisma/client';

describe('Global Worker Concurrency & Distributed Semaphore', () => {
  let jobService: ProcessingJobService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb) => cb(prisma)),
      musicFreeJob: {
        count: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      systemStatus: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      userQuota: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      dailyPlatformMetric: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcessingJobService,
        {
          provide: ServerLoadProtectionService,
          useValue: {
            getProtectionState: jest.fn().mockReturnValue({
              metrics: { diskAvailableMb: 25000 },
            }),
            canClaimJob: jest.fn().mockReturnValue({ allowed: true }),
            canAdmitJob: jest.fn().mockReturnValue({ allowed: true }),
          },
        },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    jobService = module.get<ProcessingJobService>(ProcessingJobService);
  });

  it('should enforce global concurrency of 1: only 1 worker claims when 3 workers call simultaneously', async () => {
    // When worker 1 checks active processing jobs: count is 0. Worker 1 claims.
    // When worker 2 and worker 3 check active processing jobs: count is 1. They are rejected with null.
    prisma.musicFreeJob.count
      .mockResolvedValueOnce(0) // Worker 1 sees 0 active jobs
      .mockResolvedValueOnce(1) // Worker 2 sees 1 active job
      .mockResolvedValueOnce(1); // Worker 3 sees 1 active job

    const mockJobCandidate = {
      id: 'job-available-1',
      status: MusicFreeJobStatus.QUEUED,
      retryCount: 0,
      startedAt: null,
      progressPercent: 0,
    };
    prisma.$queryRaw.mockResolvedValueOnce([mockJobCandidate]);

    prisma.musicFreeJob.update.mockResolvedValueOnce({
      ...mockJobCandidate,
      status: MusicFreeJobStatus.PROCESSING,
      workerId: 'worker-instance-1',
    });

    // 3 separate worker processes/containers poll concurrently
    const [resultWorker1, resultWorker2, resultWorker3] = await Promise.all([
      jobService.claimNextJob('worker-instance-1'),
      jobService.claimNextJob('worker-instance-2'),
      jobService.claimNextJob('worker-instance-3'),
    ]);

    expect(resultWorker1).not.toBeNull();
    expect(resultWorker1?.workerId).toBe('worker-instance-1');
    expect(resultWorker1?.status).toBe(MusicFreeJobStatus.PROCESSING);

    // Worker 2 and Worker 3 must be blocked globally
    expect(resultWorker2).toBeNull();
    expect(resultWorker3).toBeNull();

    // Verify advisory transaction lock was called to serialize distributed workers
    expect(prisma.$executeRaw).toHaveBeenCalled();
  });

  it('should allow another worker to claim when the active job finishes', async () => {
    // Job completed -> activeProcessingCount drops to 0
    prisma.musicFreeJob.count.mockResolvedValueOnce(0);

    const mockNextJob = {
      id: 'job-available-2',
      status: MusicFreeJobStatus.QUEUED,
      retryCount: 0,
      startedAt: null,
      progressPercent: 0,
    };
    prisma.$queryRaw.mockResolvedValueOnce([mockNextJob]);
    prisma.musicFreeJob.update.mockResolvedValueOnce({
      ...mockNextJob,
      status: MusicFreeJobStatus.PROCESSING,
      workerId: 'worker-instance-2',
    });

    const claimed = await jobService.claimNextJob('worker-instance-2');
    expect(claimed).not.toBeNull();
    expect(claimed?.id).toBe('job-available-2');
    expect(claimed?.workerId).toBe('worker-instance-2');
  });

  it('should reclaim an expired lease if a worker crashes and increment retry count', async () => {
    // 0 active unexpired jobs because previous worker lease expired
    prisma.musicFreeJob.count.mockResolvedValueOnce(0);

    const crashedJobCandidate = {
      id: 'job-crashed-1',
      status: MusicFreeJobStatus.PROCESSING, // was left in PROCESSING by crashed worker
      retryCount: 0,
      startedAt: new Date(Date.now() - 3600000),
      progressPercent: 40,
    };
    prisma.$queryRaw.mockResolvedValueOnce([crashedJobCandidate]);

    prisma.musicFreeJob.update.mockImplementation(async ({ data }: any) => ({
      ...crashedJobCandidate,
      ...data,
    }));

    const reclaimed = await jobService.claimNextJob('worker-instance-recovered');
    expect(reclaimed).not.toBeNull();
    expect(reclaimed?.workerId).toBe('worker-instance-recovered');
    expect(reclaimed?.retryCount).toBe(1); // Increment retry count
    expect(reclaimed?.progressStage).toBe('Reclaimed from expired lease');
  });
});
