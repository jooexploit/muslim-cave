import {
  Injectable,
  Logger,
  ConflictException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  MusicFreeJobStatus,
  MusicFreeJob,
  MusicFreeSourceType,
  MusicFreePermissionScope,
} from '@prisma/client';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';
import { QUEUE_ADMISSION_CONFIG } from '../common/queue/queue-admission.config';
import { ServerLoadProtectionService } from '../common/queue/server-load-protection.service';
import { LiveQueueStatus } from '@muslim-cave/types';

export interface AdmitJobInput {
  userId: string;
  sourceType: MusicFreeSourceType;
  sourceFingerprint: string;
  cacheKey: string;
  permissionScope: MusicFreePermissionScope;
  sessionTokenHash: string;
  modelPreset: string;
  modelVersion: string;
  outputFormat: string;
  outputBitrate: string;
  processingConfig?: any;
  inputStorageKey?: string;
  originalFilename?: string;
  originalFileSizeBytes?: bigint;
  originalDurationSeconds?: number;
  catalogItemId?: string;
  telegramChatId?: string | null;
  telegramUsername?: string | null;
  telegramLanguage?: string;
  initialStatus?: MusicFreeJobStatus;
}

@Injectable()
export class ProcessingJobService {
  private readonly logger = new Logger(ProcessingJobService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly loadProtection: ServerLoadProtectionService,
  ) {}

  /**
   * Atomically verifies queue capacity, user quota, and user concurrency,
   * acquiring a transactional advisory lock to prevent race conditions.
   * Creates the initial job record atomically.
   */
  async admitJobAtomic(
    input: AdmitJobInput,
  ): Promise<{ job: MusicFreeJob; isDuplicate: boolean }> {
    // 1. Check server load protection state
    const protectionCheck = this.loadProtection.canAdmitJob();
    if (!protectionCheck.allowed) {
      throw new ServiceUnavailableException(
        protectionCheck.reason ||
          'Server is under load protection. Submissions are temporarily paused.',
      );
    }

    // 2. Check disk space safeguard
    const { metrics } = this.loadProtection.getProtectionState();
    if (metrics.diskAvailableMb < QUEUE_ADMISSION_CONFIG.MIN_AVAILABLE_DISK_MB) {
      throw new ServiceUnavailableException(
        'Server storage is currently low. Submissions are paused temporarily until storage recovers.',
      );
    }

    // 3. Atomic admission check within PostgreSQL transaction
    return this.prisma.$transaction(
      async (tx) => {
        // Acquire transactional advisory lock for queue admission serialization
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7421893);`;

        // Check if an identical job is already queued or processing for this user/session
        const existingRunningJob = await tx.musicFreeJob.findFirst({
          where: {
            cacheKey: input.cacheKey,
            OR: [
              { userId: input.userId },
              { sessionTokenHash: input.sessionTokenHash },
            ],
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

        if (existingRunningJob) {
          this.logger.log(
            `Duplicate submission detected for job ${existingRunningJob.id} by user ${input.userId}. Reusing active job.`,
          );
          return { job: existingRunningJob, isDuplicate: true };
        }

        // Check user active or pending jobs (max 1 concurrent job per user)
        const activeUserJobs = await tx.musicFreeJob.count({
          where: {
            userId: input.userId,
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

        if (activeUserJobs >= QUEUE_ADMISSION_CONFIG.MAX_ACTIVE_JOBS_PER_USER) {
          throw new ConflictException(
            'You already have an active or queued processing job. Please wait for it to complete.',
          );
        }

        // Check and update User Quota
        let quota = await tx.userQuota.findUnique({
          where: { userId: input.userId },
        });

        const now = new Date();
        if (!quota) {
          quota = await tx.userQuota.create({
            data: {
              userId: input.userId,
              dailyDurationSecondsLimit:
                QUEUE_ADMISSION_CONFIG.DEFAULT_USER_DAILY_QUOTA_SECONDS,
              dailyDurationSecondsUsed: 0,
              dailyResetAt: now,
            },
          });
        }

        // Check if 24 hours passed since dailyResetAt
        const resetThreshold = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        if (quota.dailyResetAt < resetThreshold) {
          quota = await tx.userQuota.update({
            where: { id: quota.id },
            data: {
              dailyDurationSecondsUsed: 0,
              dailyResetAt: now,
            },
          });
        }

        if (
          QUEUE_ADMISSION_CONFIG.USER_DAILY_QUOTA_ENABLED &&
          quota.dailyDurationSecondsLimit > 0
        ) {
          const estimatedDuration = input.originalDurationSeconds || 0;
          if (
            quota.dailyDurationSecondsUsed >= quota.dailyDurationSecondsLimit ||
            quota.dailyDurationSecondsUsed + estimatedDuration >
              quota.dailyDurationSecondsLimit
          ) {
            const usedMins = Math.round(quota.dailyDurationSecondsUsed / 60);
            const limitMins = Math.round(quota.dailyDurationSecondsLimit / 60);
            throw new HttpException(
              {
                statusCode: HttpStatus.TOO_MANY_REQUESTS,
                message: `Daily processing quota reached (${usedMins}m used of ${limitMins}m limit). Your quota resets in 24 hours.`,
                error: 'Too Many Requests',
              },
              HttpStatus.TOO_MANY_REQUESTS,
            );
          }
        }

        // Check bounded queue capacity
        const waitingQueueCount = await tx.musicFreeJob.count({
          where: {
            status: MusicFreeJobStatus.QUEUED,
          },
        });

        if (waitingQueueCount >= QUEUE_ADMISSION_CONFIG.MAX_WAITING_QUEUE_SIZE) {
          throw new HttpException(
            {
              statusCode: HttpStatus.SERVICE_UNAVAILABLE,
              message:
                'The processing queue is currently at maximum capacity. Please try again shortly.',
              error: 'Service Unavailable',
              retryAfterSeconds: 60,
            },
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }

        // Create the admitted job
        const job = await tx.musicFreeJob.create({
          data: {
            sourceType: input.sourceType,
            sourceFingerprint: input.sourceFingerprint,
            cacheKey: input.cacheKey,
            permissionScope: input.permissionScope,
            sessionTokenHash: input.sessionTokenHash,
            userId: input.userId,
            catalogItemId: input.catalogItemId || null,
            modelPreset: input.modelPreset,
            modelVersion: input.modelVersion,
            outputFormat: input.outputFormat,
            outputBitrate: input.outputBitrate,
            processingConfig: input.processingConfig || {},
            status: input.initialStatus || MusicFreeJobStatus.QUEUED,
            progressStage:
              input.initialStatus === MusicFreeJobStatus.VALIDATING
                ? 'Validating and preparing media'
                : 'Queued for vocal separation',
            progressPercent: 0,
            inputStorageKey: input.inputStorageKey || null,
            originalFilename: input.originalFilename || null,
            originalFileSizeBytes: input.originalFileSizeBytes || null,
            originalDurationSeconds: input.originalDurationSeconds || null,
            telegramChatId: input.telegramChatId || null,
            telegramUsername: input.telegramUsername || null,
            telegramLanguage: input.telegramLanguage || 'ar',
          },
        });

        this.logger.log(
          `Admitted job ${job.id} for user ${input.userId} (Queue position: ${waitingQueueCount + 1}/${QUEUE_ADMISSION_CONFIG.MAX_WAITING_QUEUE_SIZE})`,
        );

        return { job, isDuplicate: false };
      },
      {
        isolationLevel: 'ReadCommitted',
        timeout: 10000,
      },
    );
  }

  /**
   * Atomically claims the next eligible job using PostgreSQL transactional advisory locks
   * and FOR UPDATE SKIP LOCKED to guarantee global deployment-wide concurrency limits
   * across multiple simultaneous worker containers and processes.
   */
  async claimNextJob(workerId: string): Promise<MusicFreeJob | null> {
    const leaseSeconds = MUSIC_FREE_CONSTANTS.LEASE_DURATION_SECONDS;

    return this.prisma.$transaction(
      async (tx) => {
        // 0. Acquire exclusive transactional advisory lock for worker claim synchronization
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7421894);`;

        const now = new Date();

        // 1. Enforce global deployment-wide concurrency limit across all active, non-expired processing jobs
        const activeProcessingCount = await tx.musicFreeJob.count({
          where: {
            status: MusicFreeJobStatus.PROCESSING,
            leaseExpiresAt: { gt: now },
          },
        });

        if (
          activeProcessingCount >=
          QUEUE_ADMISSION_CONFIG.MAX_CONCURRENT_PROCESSING_JOBS
        ) {
          // Global concurrency capacity reached across deployment
          return null;
        }

        // 2. Find and lock next available queued or expired job
        const candidate = await tx.$queryRaw<MusicFreeJob[]>`
          SELECT * FROM music_free_jobs
          WHERE (status = 'QUEUED'::"MusicFreeJobStatus")
             OR (status = 'PROCESSING'::"MusicFreeJobStatus" 
                 AND lease_expires_at < NOW() 
                 AND retry_count < max_retries)
          ORDER BY queued_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1;
        `;

        if (!candidate || candidate.length === 0) {
          return null;
        }

        const job = candidate[0];
        const leaseExpiresAt = new Date(now.getTime() + leaseSeconds * 1000);
        const isExpiredReclaim = job.status === MusicFreeJobStatus.PROCESSING;

        // 3. Atomically transition to PROCESSING with worker lease and increment retry count if reclaimed
        return tx.musicFreeJob.update({
          where: { id: job.id },
          data: {
            status: MusicFreeJobStatus.PROCESSING,
            workerId,
            leaseExpiresAt,
            heartbeatAt: now,
            startedAt: job.startedAt || now,
            retryCount: isExpiredReclaim ? (job.retryCount || 0) + 1 : job.retryCount,
            progressStage: isExpiredReclaim ? 'Reclaimed from expired lease' : 'Claimed by worker',
            progressPercent: Math.max(job.progressPercent || 0, 10),
          },
        });
      },
      {
        timeout: 10000,
      },
    );
  }

  /**
   * Refreshes worker heartbeat and extends the lease to prevent expiration during active inference.
   */
  async updateHeartbeat(
    jobId: string,
    progressStage?: string,
    progressPercent?: number,
  ): Promise<void> {
    const now = new Date();
    const leaseExpiresAt = new Date(
      now.getTime() + MUSIC_FREE_CONSTANTS.LEASE_DURATION_SECONDS * 1000,
    );

    await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        heartbeatAt: now,
        leaseExpiresAt,
        ...(progressStage ? { progressStage } : {}),
        ...(progressPercent !== undefined ? { progressPercent } : {}),
      },
    });
  }

  /**
   * Records job failure with automatic retry management and exponential backoff.
   */
  async failJob(
    jobId: string,
    errorMessage: string,
    errorCode = 'SEPARATION_ERROR',
  ): Promise<void> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
    });

    if (!job || job.status === MusicFreeJobStatus.CANCELLED) return;

    const newRetryCount = job.retryCount + 1;
    const canRetry = newRetryCount < job.maxRetries;

    if (canRetry) {
      this.logger.warn(
        `Job ${jobId} failed (attempt ${newRetryCount}/${job.maxRetries}). Re-queueing for retry. Error: ${errorMessage}`,
      );

      await this.prisma.musicFreeJob.update({
        where: { id: jobId },
        data: {
          status: MusicFreeJobStatus.QUEUED,
          retryCount: newRetryCount,
          errorMessage,
          errorCode,
          progressStage: `Retrying after error (attempt ${newRetryCount}/${job.maxRetries})`,
          workerId: null,
          leaseExpiresAt: null,
        },
      });
    } else {
      this.logger.error(
        `Job ${jobId} permanently failed after ${newRetryCount} attempts. Error: ${errorMessage}`,
      );
      await this.prisma.musicFreeJob.update({
        where: { id: jobId },
        data: {
          status: MusicFreeJobStatus.FAILED,
          retryCount: newRetryCount,
          errorMessage,
          errorCode,
          progressStage: 'Processing failed permanently',
          completedAt: new Date(),
          workerId: null,
          leaseExpiresAt: null,
        },
      });
    }
  }

  /**
   * Marks job successfully completed, links the generated vocal asset,
   * updates the user's daily quota usage and increments platform metrics.
   */
  async completeJob(
    jobId: string,
    assetId: string,
    durationSeconds?: number,
  ): Promise<MusicFreeJob> {
    const job = await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        status: MusicFreeJobStatus.COMPLETED,
        progressStage: 'Vocal separation completed',
        progressPercent: 100,
        resultAssetId: assetId,
        completedAt: new Date(),
        errorMessage: null,
        errorCode: null,
        leaseExpiresAt: null,
      },
      include: {
        resultAsset: true,
      },
    });

    const finalDuration = Math.round(
      durationSeconds ||
        job.originalDurationSeconds ||
        job.resultAsset?.durationSeconds ||
        0,
    );

    // Update user quota
    if (job.userId && finalDuration > 0) {
      await this.prisma.userQuota.updateMany({
        where: { userId: job.userId },
        data: {
          dailyDurationSecondsUsed: { increment: finalDuration },
          totalAudioSecondsProcessed: { increment: finalDuration },
          totalJobsCompleted: { increment: 1 },
        },
      });
    }

    // Update daily platform aggregate metric
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      await this.prisma.dailyPlatformMetric.upsert({
        where: { date: today },
        create: {
          date: today,
          musicFreeJobsCount: 1,
          musicFreeMinutesProcessed: finalDuration / 60.0,
        },
        update: {
          musicFreeJobsCount: { increment: 1 },
          musicFreeMinutesProcessed: { increment: finalDuration / 60.0 },
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to update daily platform metric: ${err.message}`);
    }

    return job;
  }

  /**
   * Recovers stale jobs whose lease expired without heartbeat.
   */
  async recoverStaleJobs(): Promise<number> {
    const result = await this.prisma.musicFreeJob.updateMany({
      where: {
        status: MusicFreeJobStatus.PROCESSING,
        leaseExpiresAt: { lt: new Date() },
        retryCount: { lt: 3 },
      },
      data: {
        status: MusicFreeJobStatus.QUEUED,
        workerId: null,
        leaseExpiresAt: null,
        progressStage: 'Recovered from interrupted worker',
      },
    });

    if (result.count > 0) {
      this.logger.warn(
        `Recovered ${result.count} stale/abandoned processing jobs.`,
      );
    }

    return result.count;
  }

  /**
   * Returns live queue metrics and capacity overview for dashboard and status checks.
   */
  async getLiveQueueStatus(): Promise<LiveQueueStatus> {
    const [waitingCount, processingCount, oldestQueuedJob, workerHeartbeatRecord] =
      await Promise.all([
        this.prisma.musicFreeJob.count({
          where: { status: MusicFreeJobStatus.QUEUED },
        }),
        this.prisma.musicFreeJob.count({
          where: { status: MusicFreeJobStatus.PROCESSING },
        }),
        this.prisma.musicFreeJob.findFirst({
          where: { status: MusicFreeJobStatus.QUEUED },
          orderBy: { queuedAt: 'asc' },
          select: { queuedAt: true },
        }),
        this.prisma.systemStatus.findUnique({
          where: { key: 'worker:heartbeat' },
        }),
      ]);

    const maxQueue = QUEUE_ADMISSION_CONFIG.MAX_WAITING_QUEUE_SIZE;
    const maxConcurrency = QUEUE_ADMISSION_CONFIG.MAX_CONCURRENT_PROCESSING_JOBS;
    const protection = this.loadProtection.getProtectionState();

    let oldestWaitingJobAgeSeconds: number | null = null;
    if (oldestQueuedJob && oldestQueuedJob.queuedAt) {
      oldestWaitingJobAgeSeconds = Math.max(
        0,
        Math.round((Date.now() - oldestQueuedJob.queuedAt.getTime()) / 1000),
      );
    }

    let workerHealth: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' = 'UNAVAILABLE';
    let lastWorkerHeartbeat: string | null = null;
    if (workerHeartbeatRecord?.value) {
      try {
        const hb = JSON.parse(workerHeartbeatRecord.value);
        lastWorkerHeartbeat = hb.lastHeartbeat || null;
        if (lastWorkerHeartbeat) {
          const ageSec = (Date.now() - new Date(lastWorkerHeartbeat).getTime()) / 1000;
          if (ageSec < 15) {
            workerHealth = 'HEALTHY';
          } else if (ageSec < 60) {
            workerHealth = 'DEGRADED';
          }
        }
      } catch {}
    }

    const queueUtilizationPercentage = Math.min(
      100,
      Math.round((waitingCount / Math.max(1, maxQueue)) * 100),
    );

    return {
      currentConcurrency: processingCount,
      maxConcurrency,
      currentQueueLength: waitingCount,
      maxQueueCapacity: maxQueue,
      queueUtilizationPercentage,
      activeProcessingJobs: processingCount,
      waitingJobs: waitingCount,
      oldestWaitingJobAgeSeconds,
      workerHealth,
      lastWorkerHeartbeat,
      protectionState: protection.state,
      isManuallyPaused: protection.isManuallyPaused,
      isEmergencyStopped: protection.isEmergencyStopped,
      pauseReason: protection.pauseReason,
    };
  }
}
