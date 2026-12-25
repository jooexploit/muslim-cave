import { Test, TestingModule } from '@nestjs/testing';
import { StorageCleanupService } from './storage-cleanup.service';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE } from './storage.interface';
import { QUEUE_ADMISSION_CONFIG } from '../common/queue/queue-admission.config';
import { MusicFreeJobStatus, MusicFreePermissionScope } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Storage Cleanup Safety & Active Job Protection', () => {
  let service: StorageCleanupService;
  let prisma: any;
  let storage: any;

  beforeEach(async () => {
    prisma = {
      musicFreeJob: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      musicFreeAsset: {
        findMany: jest.fn(),
        count: jest.fn(),
        delete: jest.fn(),
      },
    };

    storage = {
      getStats: jest.fn().mockResolvedValue({ exists: true, size: 1024 * 1024 }),
      delete: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageCleanupService,
        { provide: PrismaService, useValue: prisma },
        { provide: STORAGE_SERVICE, useValue: storage },
      ],
    }).compile();

    service = module.get<StorageCleanupService>(StorageCleanupService);
  });

  describe('Active Job & Working Directory Protection', () => {
    it('should NOT delete scratch directories belonging to an active job with valid lease', async () => {
      const parentDir = path.join(os.tmpdir(), 'muslim_cave_separation');
      const activeJobId = 'active-job-xyz';
      const activeJobDir = path.join(parentDir, `job_${activeJobId}_${Date.now() - 7200000}`); // 2h old

      if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });
      if (!fs.existsSync(activeJobDir)) fs.mkdirSync(activeJobDir, { recursive: true });

      // Set mtime to 2 hours ago so it falls within cleanup window
      const twoHoursAgoSeconds = (Date.now() - 7200000) / 1000;
      fs.utimesSync(activeJobDir, twoHoursAgoSeconds, twoHoursAgoSeconds);

      // Mock database indicating this job is actively processing under valid lease
      prisma.musicFreeJob.findFirst.mockResolvedValueOnce({
        id: activeJobId,
        status: MusicFreeJobStatus.PROCESSING,
      });

      const report = await (service as any).cleanupOrphanedTempDirs();

      // The active job directory must NOT be deleted
      expect(fs.existsSync(activeJobDir)).toBe(true);
      expect(report.dirsCleaned).toBe(0);

      // Cleanup test dir
      fs.rmSync(activeJobDir, { recursive: true, force: true });
    });

    it('should delete scratch directory if the job is finished or not active', async () => {
      const parentDir = path.join(os.tmpdir(), 'muslim_cave_separation');
      const finishedJobId = 'finished-job-xyz';
      const finishedJobDir = path.join(parentDir, `job_${finishedJobId}_${Date.now() - 7200000}`); // 2h old

      if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });
      if (!fs.existsSync(finishedJobDir)) fs.mkdirSync(finishedJobDir, { recursive: true });

      // Set mtime to 2 hours ago so it falls within cleanup window
      const twoHoursAgoSeconds = (Date.now() - 7200000) / 1000;
      fs.utimesSync(finishedJobDir, twoHoursAgoSeconds, twoHoursAgoSeconds);

      // Mock database indicating no active job with this ID
      prisma.musicFreeJob.findFirst.mockResolvedValueOnce(null);

      const report = await (service as any).cleanupOrphanedTempDirs();

      expect(fs.existsSync(finishedJobDir)).toBe(false);
      expect(report.dirsCleaned).toBe(1);
    });
  });

  describe('Raw Uploads Protection', () => {
    it('should NOT delete raw uploaded files if any job is currently QUEUED or PROCESSING with that file', async () => {
      prisma.musicFreeJob.findMany.mockResolvedValueOnce([
        { id: 'job-old-1', inputStorageKey: 'uploads/shared_source.mp3' },
      ]);

      // Active usage count is > 0 (e.g. another job is currently queued or processing with this file)
      prisma.musicFreeJob.count.mockResolvedValueOnce(1); // activeUsage: 1

      const report = await (service as any).cleanupExpiredRawUploads();

      expect(storage.delete).not.toHaveBeenCalled();
      expect(report.uploadsCleaned).toBe(0);
    });

    it('should NOT delete raw upload file if an asset is using that storage key', async () => {
      prisma.musicFreeJob.findMany.mockResolvedValueOnce([
        { id: 'job-old-2', inputStorageKey: 'uploads/asset_source.mp3' },
      ]);

      prisma.musicFreeJob.count.mockResolvedValueOnce(0); // activeUsage: 0
      prisma.musicFreeAsset.count.mockResolvedValueOnce(1); // assetUsage: 1 (referenced by asset)

      const report = await (service as any).cleanupExpiredRawUploads();

      expect(storage.delete).not.toHaveBeenCalled();
      expect(report.uploadsCleaned).toBe(0);
    });

    it('should delete raw upload file only when no active jobs and no assets reference it', async () => {
      prisma.musicFreeJob.findMany.mockResolvedValueOnce([
        { id: 'job-old-3', inputStorageKey: 'uploads/orphaned.mp3' },
      ]);

      prisma.musicFreeJob.count.mockResolvedValueOnce(0); // activeUsage: 0
      prisma.musicFreeAsset.count.mockResolvedValueOnce(0); // assetUsage: 0

      const report = await (service as any).cleanupExpiredRawUploads();

      expect(storage.delete).toHaveBeenCalledWith('uploads/orphaned.mp3');
      expect(prisma.musicFreeJob.update).toHaveBeenCalled();
      expect(report.uploadsCleaned).toBe(1);
    });
  });

  describe('Private User Asset Safety', () => {
    it('should NOT delete any user assets when ENABLE_EXPIRED_ASSET_DELETION is false', async () => {
      QUEUE_ADMISSION_CONFIG.ENABLE_EXPIRED_ASSET_DELETION = false;

      const report = await (service as any).cleanupExpiredPrivateAssets();

      expect(prisma.musicFreeAsset.findMany).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
      expect(report.assetsCleaned).toBe(0);
    });
  });
});
