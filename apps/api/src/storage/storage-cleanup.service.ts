import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  Inject,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from './storage.interface';
import { QUEUE_ADMISSION_CONFIG } from '../common/queue/queue-admission.config';
import { MusicFreeJobStatus, MusicFreePermissionScope } from '@prisma/client';

export interface StorageCleanupReport {
  timestamp: string;
  orphanedDirsCleaned: number;
  rawUploadsCleaned: number;
  expiredAssetsCleaned: number;
  spaceFreedMb: number;
}

@Injectable()
export class StorageCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageCleanupService.name);
  private cleanupTimer: NodeJS.Timeout | null = null;
  private isCleaning = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  onModuleInit() {
    // Run cleanup 2 minutes after startup, then every 60 minutes
    const initialDelayMs = 2 * 60 * 1000;
    const intervalMs = 60 * 60 * 1000;

    this.cleanupTimer = setTimeout(() => {
      this.runCleanup().catch((err) =>
        this.logger.error(`Initial storage cleanup error: ${err.message}`),
      );
      this.cleanupTimer = setInterval(() => {
        this.runCleanup().catch((err) =>
          this.logger.error(`Scheduled storage cleanup error: ${err.message}`),
        );
      }, intervalMs);
    }, initialDelayMs);
  }

  onModuleDestroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Executes complete storage cleanup run and returns aggregated results.
   */
  async runCleanup(): Promise<StorageCleanupReport> {
    if (this.isCleaning) {
      this.logger.warn('Storage cleanup is already in progress. Skipping concurrent run.');
      return {
        timestamp: new Date().toISOString(),
        orphanedDirsCleaned: 0,
        rawUploadsCleaned: 0,
        expiredAssetsCleaned: 0,
        spaceFreedMb: 0,
      };
    }

    this.isCleaning = true;
    this.logger.log('Starting automated storage & temporary file cleanup sweep...');

    let orphanedDirsCleaned = 0;
    let rawUploadsCleaned = 0;
    let expiredAssetsCleaned = 0;
    let bytesFreed = 0;

    try {
      // 1. Clean up orphaned temp directories from past crashed or interrupted workers
      const tempDirReport = await this.cleanupOrphanedTempDirs();
      orphanedDirsCleaned = tempDirReport.dirsCleaned;
      bytesFreed += tempDirReport.bytesFreed;

      // 2. Clean up expired raw user uploads (older than RAW_UPLOAD_RETENTION_HOURS)
      const uploadReport = await this.cleanupExpiredRawUploads();
      rawUploadsCleaned = uploadReport.uploadsCleaned;
      bytesFreed += uploadReport.bytesFreed;

      // 3. Clean up expired private vocal assets (older than ASSET_RETENTION_DAYS)
      const assetReport = await this.cleanupExpiredPrivateAssets();
      expiredAssetsCleaned = assetReport.assetsCleaned;
      bytesFreed += assetReport.bytesFreed;

      const spaceFreedMb = parseFloat((bytesFreed / (1024 * 1024)).toFixed(2));
      this.logger.log(
        `Storage cleanup completed: freed ${spaceFreedMb} MB (orphaned dirs: ${orphanedDirsCleaned}, raw uploads: ${rawUploadsCleaned}, assets: ${expiredAssetsCleaned})`,
      );

      return {
        timestamp: new Date().toISOString(),
        orphanedDirsCleaned,
        rawUploadsCleaned,
        expiredAssetsCleaned,
        spaceFreedMb,
      };
    } catch (err: any) {
      this.logger.error(`Error during storage cleanup run: ${err.message}`, err.stack);
      throw err;
    } finally {
      this.isCleaning = false;
    }
  }

  /**
   * Scans and purges abandoned working directories in the OS temp directory,
   * strictly verifying that the associated job is not active or under an active worker lease.
   */
  private async cleanupOrphanedTempDirs(): Promise<{ dirsCleaned: number; bytesFreed: number }> {
    const parentTempDir = path.join(os.tmpdir(), 'muslim_cave_separation');
    if (!fs.existsSync(parentTempDir)) {
      return { dirsCleaned: 0, bytesFreed: 0 };
    }

    let dirsCleaned = 0;
    let bytesFreed = 0;
    const oneHourAgo = Date.now() - 60 * 60 * 1000;

    try {
      const entries = await fs.promises.readdir(parentTempDir);
      for (const entry of entries) {
        const fullPath = path.join(parentTempDir, entry);
        try {
          const stat = await fs.promises.stat(fullPath);
          if (stat.isDirectory() && stat.mtimeMs < oneHourAgo) {
            // Verify associated job is not actively running or holding an active lease
            const match = entry.match(/^job_([a-zA-Z0-9_-]+)/);
            if (match) {
              const jobId = match[1];
              const activeJob = await this.prisma.musicFreeJob.findFirst({
                where: {
                  id: jobId,
                  status: {
                    in: [
                      MusicFreeJobStatus.PROCESSING,
                      MusicFreeJobStatus.QUEUED,
                      MusicFreeJobStatus.VALIDATING,
                      MusicFreeJobStatus.VALIDATING_OUTPUT,
                    ],
                  },
                  leaseExpiresAt: { gt: new Date() },
                },
                select: { id: true },
              });

              if (activeJob) {
                // Job is actively processing or leased — strictly preserve its working directory
                continue;
              }
            }

            // Calculate size before deleting
            const dirSize = await this.calculateDirectorySize(fullPath);
            await fs.promises.rm(fullPath, { recursive: true, force: true });
            dirsCleaned++;
            bytesFreed += dirSize;
          }
        } catch {}
      }
    } catch (err: any) {
      this.logger.warn(`Failed scanning temp directory ${parentTempDir}: ${err.message}`);
    }

    return { dirsCleaned, bytesFreed };
  }

  /**
   * Removes raw uploaded source audio files after the retention window has expired,
   * confirming that no active jobs or completed assets reference the file.
   */
  private async cleanupExpiredRawUploads(): Promise<{ uploadsCleaned: number; bytesFreed: number }> {
    const retentionHours = QUEUE_ADMISSION_CONFIG.RAW_UPLOAD_RETENTION_HOURS;
    const thresholdDate = new Date(Date.now() - retentionHours * 60 * 60 * 1000);

    let uploadsCleaned = 0;
    let bytesFreed = 0;

    try {
      // Find jobs completed or failed older than retention window that still reference an input file
      const eligibleJobs = await this.prisma.musicFreeJob.findMany({
        where: {
          inputStorageKey: { not: null },
          createdAt: { lt: thresholdDate },
          status: {
            in: [
              MusicFreeJobStatus.COMPLETED,
              MusicFreeJobStatus.FAILED,
              MusicFreeJobStatus.CANCELLED,
            ],
          },
        },
        select: { id: true, inputStorageKey: true },
        take: 100,
      });

      for (const job of eligibleJobs) {
        if (!job.inputStorageKey) continue;

        // Ensure no active or queued job is currently referencing the same inputStorageKey
        const activeUsage = await this.prisma.musicFreeJob.count({
          where: {
            inputStorageKey: job.inputStorageKey,
            status: {
              in: [
                MusicFreeJobStatus.QUEUED,
                MusicFreeJobStatus.PROCESSING,
                MusicFreeJobStatus.VALIDATING,
                MusicFreeJobStatus.VALIDATING_OUTPUT,
              ],
            },
          },
        });

        // Ensure no finished asset is using this exact storage key
        const assetUsage = await this.prisma.musicFreeAsset.count({
          where: {
            storageKey: job.inputStorageKey,
          },
        });

        if (activeUsage === 0 && assetUsage === 0) {
          try {
            const stats = await this.storage.getStats(job.inputStorageKey);
            if (stats.exists) {
              bytesFreed += stats.size;
              await this.storage.delete(job.inputStorageKey);
            }

            await this.prisma.musicFreeJob.update({
              where: { id: job.id },
              data: { inputStorageKey: null },
            });

            uploadsCleaned++;
          } catch (delErr: any) {
            this.logger.warn(
              `Failed deleting raw upload file ${job.inputStorageKey}: ${delErr.message}`,
            );
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed during expired raw upload cleanup: ${err.message}`);
    }

    return { uploadsCleaned, bytesFreed };
  }

  /**
   * Removes private session vocal assets that have not been accessed within the cache retention policy.
   * NOTE: Default is disabled (ENABLE_EXPIRED_ASSET_DELETION=false) pending product-owner policy approval.
   */
  private async cleanupExpiredPrivateAssets(): Promise<{ assetsCleaned: number; bytesFreed: number }> {
    if (!QUEUE_ADMISSION_CONFIG.ENABLE_EXPIRED_ASSET_DELETION) {
      this.logger.log(
        'Private asset auto-deletion is disabled pending product-owner approval. Retaining all user assets.',
      );
      return { assetsCleaned: 0, bytesFreed: 0 };
    }

    const retentionDays = QUEUE_ADMISSION_CONFIG.ASSET_RETENTION_DAYS;
    const thresholdDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    let assetsCleaned = 0;
    let bytesFreed = 0;

    try {
      const expiredAssets = await this.prisma.musicFreeAsset.findMany({
        where: {
          permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
          lastAccessedAt: { lt: thresholdDate },
        },
        select: { id: true, storageKey: true },
        take: 50,
      });

      for (const asset of expiredAssets) {
        try {
          const stats = await this.storage.getStats(asset.storageKey);
          if (stats.exists) {
            bytesFreed += stats.size;
            await this.storage.delete(asset.storageKey);
          }

          await this.prisma.musicFreeAsset.delete({
            where: { id: asset.id },
          });

          assetsCleaned++;
        } catch (delErr: any) {
          this.logger.warn(
            `Failed deleting expired asset ${asset.id} (${asset.storageKey}): ${delErr.message}`,
          );
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed during expired asset cleanup: ${err.message}`);
    }

    return { assetsCleaned, bytesFreed };
  }

  private async calculateDirectorySize(dirPath: string): Promise<number> {
    let total = 0;
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          total += await this.calculateDirectorySize(full);
        } else if (entry.isFile()) {
          const st = await fs.promises.stat(full).catch(() => null);
          if (st) total += st.size;
        }
      }
    } catch {}
    return total;
  }
}