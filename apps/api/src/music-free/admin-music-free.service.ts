import { Injectable, Logger, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';
import { AdminAuditService } from '../admin/audit/admin-audit.service';
import { MusicFreeService } from './music-free.service';
import {
  MusicFreeJobStatus,
  MusicFreeSourceType,
} from '@prisma/client';
import {
  MusicFreeAsset as SharedMusicFreeAsset,
  MusicFreeJob as SharedMusicFreeJob,
  PaginatedResponse,
} from '@muslim-cave/types';

export interface AdminMusicFreeStats {
  queuedCount: number;
  processingCount: number;
  completedCount: number;
  failedCount: number;
  totalAssetsCount: number;
  totalAssetSizeBytes: string;
  activeWorkersCount: number;
  avgProcessingSeconds: number;
}

export interface AdminMusicFreeInviteCode {
  id: string;
  codePrefix: string;
  label: string | null;
  isActive: boolean;
  redeemedAt: Date | null;
  redeemedByUserId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class AdminMusicFreeService {
  private readonly logger = new Logger(AdminMusicFreeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    private readonly musicFreeService: MusicFreeService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  private normalizeCode(code: string) {
    return code.trim().toUpperCase().replace(/\s+/g, '');
  }

  private hashCode(code: string) {
    return crypto.createHash('sha256').update(this.normalizeCode(code)).digest('hex');
  }

  private serializeInvite(invite: any): AdminMusicFreeInviteCode {
    return {
      id: invite.id,
      codePrefix: invite.codePrefix,
      label: invite.label,
      isActive: invite.isActive,
      redeemedAt: invite.redeemedAt,
      redeemedByUserId: invite.redeemedByUserId,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    };
  }

  async getInviteCodes(): Promise<AdminMusicFreeInviteCode[]> {
    const invites = await this.prisma.musicFreeInviteCode.findMany({ orderBy: { createdAt: 'desc' } });
    return invites.map((invite) => this.serializeInvite(invite));
  }

  async createInviteCode(
    dto: { code?: string; label?: string; expiresAt?: string | null },
    adminUserId?: string,
    ipAddress?: string,
  ): Promise<AdminMusicFreeInviteCode & { code: string }> {
    const rawCode = dto.code?.trim() || `MC-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(4).toString('hex')}`;
    const code = this.normalizeCode(rawCode);
    if (code.length < 6 || code.length > 64) throw new BadRequestException('Invite code must be 6-64 characters.');
    const invite = await this.prisma.musicFreeInviteCode.create({
      data: {
        codeHash: this.hashCode(code),
        codePrefix: code.slice(0, 12),
        label: dto.label?.trim() || null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdByAdminId: adminUserId || null,
      },
    });
    await this.auditService.log({ adminUserId, action: 'CREATE_MUSIC_FREE_INVITE', entityType: 'MusicFreeInviteCode', entityId: invite.id, details: { codePrefix: invite.codePrefix }, ipAddress });
    return { ...this.serializeInvite(invite), code };
  }

  async updateInviteCode(id: string, dto: { label?: string; isActive?: boolean; expiresAt?: string | null }, adminUserId?: string, ipAddress?: string) {
    const existing = await this.prisma.musicFreeInviteCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Invite code "${id}" not found.`);
    const invite = await this.prisma.musicFreeInviteCode.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.expiresAt !== undefined ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null } : {}),
      },
    });
    await this.auditService.log({ adminUserId, action: 'UPDATE_MUSIC_FREE_INVITE', entityType: 'MusicFreeInviteCode', entityId: id, details: dto, ipAddress });
    return this.serializeInvite(invite);
  }

  async deleteInviteCode(id: string, adminUserId?: string, ipAddress?: string) {
    const existing = await this.prisma.musicFreeInviteCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Invite code "${id}" not found.`);
    await this.prisma.musicFreeInviteCode.delete({ where: { id } });
    await this.auditService.log({ adminUserId, action: 'DELETE_MUSIC_FREE_INVITE', entityType: 'MusicFreeInviteCode', entityId: id, details: { codePrefix: existing.codePrefix }, ipAddress });
    return { deleted: true };
  }

  async getJobs(params: {
    page?: number;
    limit?: number;
    status?: MusicFreeJobStatus;
    sourceType?: MusicFreeSourceType;
  }): Promise<PaginatedResponse<SharedMusicFreeJob>> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.sourceType) where.sourceType = params.sourceType;

    const [jobs, total] = await Promise.all([
      this.prisma.musicFreeJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { queuedAt: 'desc' },
        include: { resultAsset: true },
      }),
      this.prisma.musicFreeJob.count({ where }),
    ]);

    return {
      items: jobs.map((j) => this.musicFreeService.serializeJob(j)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getJobDetails(jobId: string): Promise<SharedMusicFreeJob> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
      include: { resultAsset: true },
    });

    if (!job) {
      throw new NotFoundException(`Separation job "${jobId}" not found.`);
    }

    return this.musicFreeService.serializeJob(job);
  }

  async getStats(): Promise<AdminMusicFreeStats> {
    const oneMinuteAgo = new Date(Date.now() - 60000);

    const [
      queuedCount,
      processingCount,
      completedCount,
      failedCount,
      totalAssetsCount,
      assetsAggregate,
      activeWorkers,
      completedJobs,
    ] = await Promise.all([
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.QUEUED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.PROCESSING } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.COMPLETED } }),
      this.prisma.musicFreeJob.count({ where: { status: MusicFreeJobStatus.FAILED } }),
      this.prisma.musicFreeAsset.count(),
      this.prisma.musicFreeAsset.aggregate({ _sum: { fileSizeBytes: true } }),
      this.prisma.musicFreeJob.findMany({
        where: {
          status: MusicFreeJobStatus.PROCESSING,
          heartbeatAt: { gt: oneMinuteAgo },
        },
        select: { workerId: true },
        distinct: ['workerId'],
      }),
      this.prisma.musicFreeJob.findMany({
        where: {
          status: MusicFreeJobStatus.COMPLETED,
          startedAt: { not: null },
          completedAt: { not: null },
        },
        select: { startedAt: true, completedAt: true },
        take: 50,
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    let avgProcessingSeconds = 0;
    if (completedJobs.length > 0) {
      const totalSeconds = completedJobs.reduce((acc, j) => {
        const diff = (j.completedAt!.getTime() - j.startedAt!.getTime()) / 1000;
        return acc + Math.max(0, diff);
      }, 0);
      avgProcessingSeconds = Math.round((totalSeconds / completedJobs.length) * 10) / 10;
    }

    const totalBytes = assetsAggregate._sum.fileSizeBytes || BigInt(0);

    return {
      queuedCount,
      processingCount,
      completedCount,
      failedCount,
      totalAssetsCount,
      totalAssetSizeBytes: totalBytes.toString(),
      activeWorkersCount: activeWorkers.length,
      avgProcessingSeconds,
    };
  }

  async retryJob(jobId: string, adminUserId?: string, ipAddress?: string): Promise<SharedMusicFreeJob> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
      include: { resultAsset: true },
    });

    if (!job) {
      throw new NotFoundException(`Separation job "${jobId}" not found.`);
    }

    if (job.status !== MusicFreeJobStatus.FAILED && job.status !== MusicFreeJobStatus.CANCELLED) {
      throw new BadRequestException(`Cannot retry job in status "${job.status}". Only FAILED or CANCELLED jobs can be retried.`);
    }

    const updatedJob = await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        status: MusicFreeJobStatus.QUEUED,
        progressStage: 'Requeued by administrator',
        progressPercent: 0,
        retryCount: 0,
        errorCode: null,
        errorMessage: null,
        workerId: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
        startedAt: null,
        completedAt: null,
        queuedAt: new Date(),
      },
      include: { resultAsset: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'RETRY_SEPARATION_JOB',
      entityType: 'MusicFreeJob',
      entityId: jobId,
      details: {
        previousStatus: job.status,
        previousError: job.errorMessage,
        sourceType: job.sourceType,
      },
      ipAddress,
    });

    this.logger.log(`[Admin] Job ${jobId} requeued for separation by admin ${adminUserId || 'system'}`);
    return this.musicFreeService.serializeJob(updatedJob);
  }

  async deleteAsset(assetId: string, adminUserId?: string, ipAddress?: string): Promise<{ deleted: boolean }> {
    const asset = await this.prisma.musicFreeAsset.findUnique({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException(`Vocals asset "${assetId}" not found.`);
    }

    // Delete underlying audio file from storage
    if (asset.storageKey) {
      await this.storage.delete(asset.storageKey);
    }

    // Delete record from database
    await this.prisma.musicFreeAsset.delete({
      where: { id: assetId },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_VOCAL_ASSET',
      entityType: 'MusicFreeAsset',
      entityId: assetId,
      details: {
        cacheKey: asset.cacheKey,
        storageKey: asset.storageKey,
        sourceTitle: asset.sourceTitle,
        fileSizeBytes: asset.fileSizeBytes.toString(),
      },
      ipAddress,
    });

    this.logger.log(`[Admin] Asset ${assetId} deleted by admin ${adminUserId || 'system'}`);
    return { deleted: true };
  }
}
