import { Test, TestingModule } from '@nestjs/testing';
import { ProcessingJobService, AdmitJobInput } from './processing-job.service';
import { ServerLoadProtectionService } from '../common/queue/server-load-protection.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ServiceUnavailableException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import {
  MusicFreeJobStatus,
  MusicFreeSourceType,
  MusicFreePermissionScope,
} from '@prisma/client';

describe('Bounded Queue & Smart Load Protection', () => {
  let jobService: ProcessingJobService;
  let loadProtection: ServerLoadProtectionService;
  let prisma: any;

  const defaultJobInput: AdmitJobInput = {
    userId: 'user-test-1',
    sourceType: MusicFreeSourceType.CATALOG_ITEM,
    catalogItemId: 'catalog-item-1',
    sourceFingerprint: 'fingerprint-abc',
    cacheKey: 'cache-key-abc',
    permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
    sessionTokenHash: 'hash-abc',
    modelPreset: 'Kim_Vocal_2.onnx',
    modelVersion: 'v2.0',
    outputFormat: 'mp3',
    outputBitrate: '320k',
  };

  beforeEach(async () => {
    prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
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
        findFirst: jest.fn(),
        upsert: jest.fn().mockResolvedValue({}),
      },
      userQuota: {
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'quota-1',
          ...data,
        })),
        upsert: jest.fn(),
        update: jest.fn().mockImplementation(({ data }) => ({
          id: 'quota-1',
          ...data,
        })),
      },
      dailyPlatformMetric: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcessingJobService,
        ServerLoadProtectionService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    jobService = module.get<ProcessingJobService>(ProcessingJobService);
    loadProtection = module.get<ServerLoadProtectionService>(ServerLoadProtectionService);
  });

  describe('Intelligent Queue Admission Control (admitJobAtomic)', () => {
    it('should successfully admit a job when queue has available capacity', async () => {
      // 0 user active jobs, 1 waiting job (capacity 3)
      prisma.musicFreeJob.count
        .mockResolvedValueOnce(0) // user active jobs: 0
        .mockResolvedValueOnce(1); // waiting queue length: 1 (< 3 max)

      prisma.musicFreeJob.findFirst.mockResolvedValue(null); // no duplicate

      const mockCreatedJob = {
        id: 'job-123',
        status: MusicFreeJobStatus.QUEUED,
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        catalogItemId: 'catalog-item-1',
        sessionTokenHash: 'hash-abc',
        userId: 'user-test-1',
        createdAt: new Date(),
      };
      prisma.musicFreeJob.create.mockResolvedValue(mockCreatedJob);

      const result = await jobService.admitJobAtomic(defaultJobInput);

      expect(result.job.id).toBe('job-123');
      expect(result.job.status).toBe(MusicFreeJobStatus.QUEUED);
      expect(result.isDuplicate).toBe(false);
      expect(prisma.musicFreeJob.create).toHaveBeenCalled();
    });

    it('should reject with HTTP 503 (ServiceUnavailable) when queue capacity reaches maximum limit (3)', async () => {
      // User has 0 active jobs, but waiting queue length is 3 (FULL)
      prisma.musicFreeJob.count
        .mockResolvedValueOnce(0) // user active jobs: 0
        .mockResolvedValueOnce(3); // waiting queue length: 3

      prisma.musicFreeJob.findFirst.mockResolvedValue(null);

      let thrownError: any;
      try {
        await jobService.admitJobAtomic({
          ...defaultJobInput,
          userId: 'user-test-2',
          cacheKey: 'cache-key-2',
        });
      } catch (err: any) {
        thrownError = err;
      }

      expect(thrownError).toBeInstanceOf(HttpException);
      expect(thrownError.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    });

    it('should reject with HTTP 409 (ConflictException) when user already has an active or queued job', async () => {
      // User already has 1 active/queued job
      prisma.musicFreeJob.count.mockResolvedValueOnce(1); // user active jobs: 1

      await expect(
        jobService.admitJobAtomic({
          ...defaultJobInput,
          userId: 'user-with-active-job',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject with HTTP 429 when user daily quota is exhausted', async () => {
      prisma.musicFreeJob.count.mockResolvedValueOnce(0); // user active: 0

      // User quota: used 1800s out of 1800s limit
      prisma.userQuota.findUnique.mockResolvedValue({
        userId: 'user-exhausted',
        dailyDurationSecondsUsed: 1800,
        dailyDurationSecondsLimit: 1800,
        dailyResetAt: new Date(Date.now() + 3600000),
      });

      let thrownError: any;
      try {
        await jobService.admitJobAtomic({
          ...defaultJobInput,
          userId: 'user-exhausted',
        });
      } catch (err: any) {
        thrownError = err;
      }

      expect(thrownError).toBeInstanceOf(HttpException);
      expect(thrownError.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    });

    it('should reuse and return existing job without creating duplicate when identical job is already processing', async () => {
      prisma.musicFreeJob.count.mockResolvedValueOnce(0); // user active: 0

      const existingJob = {
        id: 'job-existing-1',
        status: MusicFreeJobStatus.PROCESSING,
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        catalogItemId: 'catalog-item-1',
        createdAt: new Date(),
      };
      prisma.musicFreeJob.findFirst.mockResolvedValue(existingJob);

      const result = await jobService.admitJobAtomic(defaultJobInput);

      expect(result.job.id).toBe('job-existing-1');
      expect(result.isDuplicate).toBe(true);
      expect(prisma.musicFreeJob.create).not.toHaveBeenCalled();
    });
  });

  describe('Server Load Protection State Machine', () => {
    it('should start in NORMAL state and allow new job admission and worker claims', () => {
      const state = loadProtection.getProtectionState();
      expect(state.state).toBe('NORMAL');
      expect(loadProtection.canAdmitJob().allowed).toBe(true);
      expect(loadProtection.canClaimJob().allowed).toBe(true);
    });

    it('should reject new jobs and worker claims when emergency stop is active', async () => {
      await loadProtection.setEmergencyStop(true);

      expect(loadProtection.canAdmitJob().allowed).toBe(false);
      expect(loadProtection.canClaimJob().allowed).toBe(false);
      expect(loadProtection.getProtectionState().isEmergencyStopped).toBe(true);
    });

    it('should reject worker claims while preserving state when manually paused by admin', async () => {
      await loadProtection.setManualPause(true, 'Scheduled server maintenance');

      expect(loadProtection.canClaimJob().allowed).toBe(false);
      expect(loadProtection.getProtectionState().isManuallyPaused).toBe(true);
    });

    it('should enter PROTECTED state when CPU or RAM exceeds critical thresholds', async () => {
      // Simulate critical metrics
      (loadProtection as any).latestMetrics = {
        cpuUsagePercentage: 92, // >= 90% CPU_PAUSE_PERCENT
        ramUsagePercentage: 70,
        diskAvailableMb: 50000,
        tempStorageUsageMb: 10,
        activeProcessingJobs: 1,
        waitingQueueLength: 1,
        concurrencyLimit: 1,
        queueCapacityLimit: 3,
        timestamp: new Date().toISOString(),
      };

      await (loadProtection as any).evaluateProtectionStateMachine();

      expect(loadProtection.getProtectionState().state).toBe('PROTECTED');
      expect(loadProtection.canAdmitJob().allowed).toBe(false);
      expect(loadProtection.canClaimJob().allowed).toBe(false);
    });

    it('should enter RECOVERING state when resources drop below recovery thresholds, and recover to NORMAL after stabilization hold', async () => {
      // Step 1: In PROTECTED state
      (loadProtection as any).currentState = 'PROTECTED';
      (loadProtection as any).pauseReason = 'AUTO_LOAD_PROTECTION: High CPU';

      // Step 2: Resources drop below recovery thresholds (CPU <= 70%, RAM <= 75%, Disk >= 5000MB)
      (loadProtection as any).latestMetrics = {
        cpuUsagePercentage: 40,
        ramUsagePercentage: 50,
        diskAvailableMb: 50000,
        tempStorageUsageMb: 10,
        activeProcessingJobs: 0,
        waitingQueueLength: 0,
        concurrencyLimit: 1,
        queueCapacityLimit: 3,
        timestamp: new Date().toISOString(),
      };

      await (loadProtection as any).evaluateProtectionStateMachine();
      expect(loadProtection.getProtectionState().state).toBe('RECOVERING');

      // Step 3: Fast forward past RECOVERY_HOLD_SECONDS
      (loadProtection as any).recoveryStartedAt = Date.now() - 40000; // 40s ago (hold is 30s)

      await (loadProtection as any).evaluateProtectionStateMachine();
      expect(loadProtection.getProtectionState().state).toBe('NORMAL');
      expect(loadProtection.canAdmitJob().allowed).toBe(true);
      expect(loadProtection.canClaimJob().allowed).toBe(true);
    });
  });
});
