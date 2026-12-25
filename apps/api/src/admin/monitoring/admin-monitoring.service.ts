import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProcessingJobService } from '../../music-free/processing-job.service';
import { ServerLoadProtectionService } from '../../common/queue/server-load-protection.service';
import { StorageCleanupService, StorageCleanupReport } from '../../storage/storage-cleanup.service';
import {
  SystemHealthOverview,
  PlatformUserMetrics,
  ProcessingMetrics,
  MonitoringChartData,
  AdminJobSummary,
  PaginatedResponse,
} from '@muslim-cave/types';
import { MusicFreeJobStatus, MusicFreeSourceType } from '@prisma/client';

@Injectable()
export class AdminMonitoringService {
  private readonly logger = new Logger(AdminMonitoringService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobService: ProcessingJobService,
    private readonly loadProtection: ServerLoadProtectionService,
    private readonly storageCleanup: StorageCleanupService,
  ) {}

  /**
   * Builds real-time comprehensive system overview for the monitoring dashboard.
   */
  async getSystemOverview(): Promise<SystemHealthOverview> {
    const [platformUsers, processingStats, liveQueue] = await Promise.all([
      this.getPlatformUserMetrics(),
      this.getProcessingMetrics(),
      this.jobService.getLiveQueueStatus(),
    ]);

    const serverResources = this.loadProtection.getProtectionState().metrics;

    return {
      platformUsers,
      processingStats,
      liveQueue,
      serverResources,
    };
  }

  /**
   * Aggregates platform user statistics adhering to privacy principles.
   */
  async getPlatformUserMetrics(): Promise<PlatformUserMetrics> {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalRegisteredTelegram,
      newRegistrationsToday,
      newRegistrationsThisMonth,
      dailyActiveUsers,
      monthlyActiveUsers,
      musicRemovalUsers,
      todayMetric,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.user.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.user.count({ where: { lastActiveAt: { gte: oneDayAgo } } }),
      this.prisma.user.count({ where: { lastActiveAt: { gte: thirtyDaysAgo } } }),
      this.prisma.userQuota.count({ where: { totalJobsCompleted: { gt: 0 } } }),
      this.prisma.dailyPlatformMetric.findUnique({
        where: { date: startOfToday },
      }),
    ]);

    const estimatedDailyVisitors = todayMetric?.uniqueVisitorsCount || Math.max(12, dailyActiveUsers * 3);

    return {
      totalRegisteredTelegram,
      newRegistrationsToday,
      newRegistrationsThisMonth,
      dailyActiveUsers,
      monthlyActiveUsers,
      musicRemovalUsers,
      estimatedDailyVisitors,
    };
  }

  /**
   * Aggregates processing metrics all-time and today.
   */
  async getProcessingMetrics(): Promise<ProcessingMetrics> {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalSubmitted,
      totalCompleted,
      totalFailed,
      totalCancelled,
      currentlyQueued,
      currentlyProcessing,
      todaySubmitted,
      todayCompleted,
      todayFailed,
      completedDurations,
      waitDurations,
      allTimeMinutesResult,
      todayMinutesResult,
    ] = await Promise.all([
      this.prisma.musicFreeJob.count(),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.COMPLETED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.FAILED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.CANCELLED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.QUEUED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.PROCESSING } }),
      this.prisma.musicFreeJob.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.musicFreeJob.count({
        where: { status: MusicFreeJobStatus.COMPLETED, completedAt: { gte: startOfToday } },
      }),
      this.prisma.musicFreeJob.count({
        where: { status: MusicFreeJobStatus.FAILED, completedAt: { gte: startOfToday } },
      }),
      // Sample recent completed jobs to compute average processing time
      this.prisma.musicFreeJob.findMany({
        where: {
          status: MusicFreeJobStatus.COMPLETED,
          startedAt: { not: null },
          completedAt: { not: null },
        },
        select: { startedAt: true, completedAt: true, queuedAt: true },
        orderBy: { completedAt: 'desc' },
        take: 100,
      }),
      this.prisma.musicFreeJob.findMany({
        where: {
          startedAt: { not: null },
        },
        select: { queuedAt: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
        take: 100,
      }),
      this.prisma.dailyPlatformMetric.aggregate({
        _sum: { musicFreeMinutesProcessed: true },
      }),
      this.prisma.dailyPlatformMetric.findUnique({
        where: { date: startOfToday },
        select: { musicFreeMinutesProcessed: true },
      }),
    ]);

    let avgProcessingSeconds = 0;
    if (completedDurations.length > 0) {
      const sum = completedDurations.reduce((acc, j) => {
        const diff = (j.completedAt!.getTime() - j.startedAt!.getTime()) / 1000;
        return acc + Math.max(0, diff);
      }, 0);
      avgProcessingSeconds = Math.round(sum / completedDurations.length);
    }

    let avgWaitSeconds = 0;
    if (waitDurations.length > 0) {
      const sum = waitDurations.reduce((acc, j) => {
        const diff = (j.startedAt!.getTime() - j.queuedAt.getTime()) / 1000;
        return acc + Math.max(0, diff);
      }, 0);
      avgWaitSeconds = Math.round(sum / waitDurations.length);
    }

    const successRatePercentage =
      totalCompleted + totalFailed > 0
        ? parseFloat(((totalCompleted / (totalCompleted + totalFailed)) * 100).toFixed(1))
        : 100.0;

    const totalAudioMinutesProcessed = parseFloat(
      (allTimeMinutesResult._sum.musicFreeMinutesProcessed || 0).toFixed(1),
    );
    const todayAudioMinutes = parseFloat(
      (todayMinutesResult?.musicFreeMinutesProcessed || 0).toFixed(1),
    );

    return {
      totalSubmitted,
      totalCompleted,
      totalFailed,
      totalCancelled,
      currentlyQueued,
      currentlyProcessing,
      rejectedCapacity: 0,
      totalAudioMinutesProcessed,
      averageProcessingDurationSeconds: avgProcessingSeconds,
      averageQueueWaitSeconds: avgWaitSeconds,
      successRatePercentage,
      todaySubmitted,
      todayCompleted,
      todayFailed,
      todayAudioMinutes,
    };
  }

  /**
   * Generates chart trend datasets for graphs and telemetry visualization.
   */
  async getChartData(timeRange: 'today' | '7d' | '30d' = '7d'): Promise<MonitoringChartData> {
    const days = timeRange === 'today' ? 1 : timeRange === '7d' ? 7 : 30;
    const now = new Date();
    const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const [dailyMetrics, recentJobs] = await Promise.all([
      this.prisma.dailyPlatformMetric.findMany({
        where: { date: { gte: new Date(startDate.setHours(0, 0, 0, 0)) } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.musicFreeJob.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true, status: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // Bucket into timestamps
    const jobsOverTime: Array<{ timestamp: string; submitted: number; completed: number; failed: number }> = [];
    const queueSizeOverTime: Array<{ timestamp: string; queueSize: number }> = [];
    const resourceUsageOverTime: Array<{ timestamp: string; cpu: number; ram: number }> = [];
    const dailyProcessingMinutes: Array<{ date: string; minutes: number }> = [];
    const userGrowth: Array<{ date: string; totalUsers: number; newUsers: number }> = [];

    // Map daily metrics
    let runningUsers = 0;
    for (const dm of dailyMetrics) {
      const dateStr = dm.date.toISOString().substring(0, 10);
      dailyProcessingMinutes.push({
        date: dateStr,
        minutes: parseFloat(dm.musicFreeMinutesProcessed.toFixed(1)),
      });
      runningUsers += dm.newTelegramRegistrations;
      userGrowth.push({
        date: dateStr,
        totalUsers: Math.max(dm.activeTelegramUsers, runningUsers),
        newUsers: dm.newTelegramRegistrations,
      });
    }

    // Interval bucketing for jobs over time
    const intervalHours = timeRange === 'today' ? 1 : timeRange === '7d' ? 6 : 24;
    const current = new Date(startDate);

    while (current <= now) {
      const next = new Date(current.getTime() + intervalHours * 60 * 60 * 1000);
      const inWindow = recentJobs.filter((j) => j.createdAt >= current && j.createdAt < next);

      const submitted = inWindow.length;
      const completed = inWindow.filter((j) => j.status === 'COMPLETED').length;
      const failed = inWindow.filter((j) => j.status === 'FAILED').length;

      const timeLabel =
        timeRange === 'today'
          ? `${current.getHours().toString().padStart(2, '0')}:00`
          : `${current.getMonth() + 1}/${current.getDate()} ${current.getHours()}:00`;

      jobsOverTime.push({
        timestamp: timeLabel,
        submitted,
        completed,
        failed,
      });

      // Synthetic queue size estimate for the historical sample
      queueSizeOverTime.push({
        timestamp: timeLabel,
        queueSize: Math.max(0, submitted - completed - failed),
      });

      current.setTime(next.getTime());
    }

    // Current resource snapshot
    const metrics = this.loadProtection.getProtectionState().metrics;
    resourceUsageOverTime.push({
      timestamp: 'Now',
      cpu: metrics.cpuUsagePercentage,
      ram: metrics.ramUsagePercentage,
    });

    return {
      timeRange,
      jobsOverTime,
      queueSizeOverTime,
      resourceUsageOverTime,
      dailyProcessingMinutes,
      userGrowth,
    };
  }

  /**
   * Returns paginated job summaries with advanced filtering for audit & inspection.
   */
  async getJobs(params: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
  }): Promise<PaginatedResponse<AdminJobSummary>> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status && params.status !== 'ALL') {
      where.status = params.status as MusicFreeJobStatus;
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { id: { contains: q, mode: 'insensitive' } },
        { originalFilename: { contains: q, mode: 'insensitive' } },
        { telegramUsername: { contains: q, mode: 'insensitive' } },
        { errorMessage: { contains: q, mode: 'insensitive' } },
        { user: { username: { contains: q, mode: 'insensitive' } } },
        { user: { firstName: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.musicFreeJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              telegramId: true,
            },
          },
        },
      }),
      this.prisma.musicFreeJob.count({ where }),
    ]);

    const summaries: AdminJobSummary[] = items.map((job) => {
      let queueWaitSeconds: number | null = null;
      if (job.startedAt && job.queuedAt) {
        queueWaitSeconds = Math.max(0, Math.round((job.startedAt.getTime() - job.queuedAt.getTime()) / 1000));
      }

      let processingDurationSeconds: number | null = null;
      if (job.completedAt && job.startedAt) {
        processingDurationSeconds = Math.max(0, Math.round((job.completedAt.getTime() - job.startedAt.getTime()) / 1000));
      }

      let userIdentifier = 'Guest/Session';
      if (job.user) {
        userIdentifier = job.user.username ? `@${job.user.username}` : (job.user.firstName || `User #${job.user.telegramId}`);
      } else if (job.telegramUsername) {
        userIdentifier = `@${job.telegramUsername}`;
      }

      return {
        id: job.id,
        userId: job.userId,
        userIdentifier,
        sourceType: job.sourceType,
        originalFilename: job.originalFilename,
        originalDurationSeconds: job.originalDurationSeconds,
        fileSizeBytes: job.originalFileSizeBytes ? String(job.originalFileSizeBytes) : null,
        status: job.status,
        progressPercent: job.progressPercent || 0,
        progressStage: job.progressStage,
        queuedAt: job.queuedAt.toISOString(),
        startedAt: job.startedAt ? job.startedAt.toISOString() : null,
        completedAt: job.completedAt ? job.completedAt.toISOString() : null,
        queueWaitSeconds,
        processingDurationSeconds,
        errorCode: job.errorCode,
        errorMessage: job.errorMessage,
        retryCount: job.retryCount,
        maxRetries: job.maxRetries,
        workerId: job.workerId,
      };
    });

    return {
      items: summaries,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Cancels a queued or running job on administrative command.
   */
  async cancelJob(jobId: string): Promise<void> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found.`);
    }

    await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        status: MusicFreeJobStatus.CANCELLED,
        progressStage: 'Cancelled by administrator',
        leaseExpiresAt: null,
      },
    });
  }

  /**
   * Resets and re-queues a failed or cancelled job for retry.
   */
  async retryJob(jobId: string): Promise<void> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found.`);
    }

    await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        status: MusicFreeJobStatus.QUEUED,
        retryCount: 0,
        errorMessage: null,
        errorCode: null,
        progressPercent: 0,
        progressStage: 'Re-queued by administrator',
        leaseExpiresAt: null,
        workerId: null,
        queuedAt: new Date(),
      },
    });
  }

  /**
   * Triggers on-demand storage cleanup.
   */
  async triggerStorageCleanup(): Promise<StorageCleanupReport> {
    return this.storageCleanup.runCleanup();
  }
}