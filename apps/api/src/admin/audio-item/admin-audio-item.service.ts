import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminAuditService } from '../audit/admin-audit.service';
import { RedisCacheService } from '../../common/cache/redis-cache.service';
import {
  AdminAudioItem,
  CreateAudioItemDto,
  UpdateAudioItemDto,
  PaginatedResponse,
  ContentStatus,
} from '@muslim-cave/types';

export interface AdminAudioFilter {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  creatorId?: string;
  seriesId?: string;
  status?: ContentStatus;
}

@Injectable()
export class AdminAudioItemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async findAll(filter: AdminAudioFilter = {}): Promise<PaginatedResponse<AdminAudioItem>> {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(100, Math.max(1, filter.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.categoryId) {
      where.categoryId = filter.categoryId;
    }

    if (filter.creatorId) {
      where.creatorId = filter.creatorId;
    }

    if (filter.seriesId) {
      where.seriesId = filter.seriesId;
    }

    if (filter.search?.trim()) {
      where.OR = [
        { title: { contains: filter.search.trim(), mode: 'insensitive' } },
        { titleAr: { contains: filter.search.trim(), mode: 'insensitive' } },
        { slug: { contains: filter.search.trim(), mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.audioItem.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          category: true,
          creator: true,
          series: true,
          audioSource: true,
        },
      }),
      this.prisma.audioItem.count({ where }),
    ]);

    return {
      items: items.map((item) => this.mapToAdminDto(item)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findById(id: string): Promise<AdminAudioItem> {
    const item = await this.prisma.audioItem.findUnique({
      where: { id },
      include: {
        category: true,
        creator: true,
        series: true,
        audioSource: true,
      },
    });

    if (!item) {
      throw new NotFoundException(`Audio item not found with id ${id}`);
    }

    return this.mapToAdminDto(item);
  }

  async create(dto: CreateAudioItemDto, adminUserId?: string): Promise<AdminAudioItem> {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Title is required');
    }
    if (!dto.categoryId) {
      throw new BadRequestException('CategoryId is required');
    }

    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException(`Category not found with id ${dto.categoryId}`);
    }

    if (dto.creatorId) {
      const creator = await this.prisma.creator.findUnique({
        where: { id: dto.creatorId },
      });
      if (!creator) {
        throw new BadRequestException(`Creator not found with id ${dto.creatorId}`);
      }
    }

    if (dto.seriesId) {
      const series = await this.prisma.audioSeries.findUnique({
        where: { id: dto.seriesId },
      });
      if (!series) {
        throw new BadRequestException(`Series not found with id ${dto.seriesId}`);
      }
      if (!dto.episodeNumber || dto.episodeNumber < 1) {
        throw new BadRequestException('episodeNumber >= 1 is required when seriesId is provided');
      }
    }

    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') +
        '-' +
        Date.now().toString(36);

    // Create item and optional audioSource in transaction
    const item = await this.prisma.$transaction(async (tx) => {
      let sourceId: string | undefined = undefined;

      const hasDirectUpload =
        dto.sourceType === 'DIRECT_UPLOAD' && Boolean(dto.storageKey?.trim());
      const hasExternalUrl =
        dto.sourceType === 'EXTERNAL_URL' && Boolean(dto.externalUrl?.trim());

      if (hasDirectUpload || hasExternalUrl) {
        const source = await tx.audioSource.create({
          data: {
            sourceType: dto.sourceType!,
            storageProvider: hasDirectUpload
              ? dto.storageProvider || 'LOCAL_DISK'
              : null,
            storageKey: hasDirectUpload ? dto.storageKey!.trim() : null,
            externalUrl: hasExternalUrl ? dto.externalUrl!.trim() : null,
            providerName: dto.providerName || 'Self-Hosted',
            attributionText: dto.attributionText || null,
            licenseType: dto.licenseType || null,
            licenseProofUrl: dto.licenseProofUrl || null,
            isStreamingPermitted: dto.isStreamingPermitted ?? false,
            isDownloadPermitted: dto.isDownloadPermitted ?? false,
            rightsStatus: dto.rightsStatus || 'UNVERIFIED',
            technicalStatus: dto.technicalStatus || 'UNCHECKED',
          },
        });
        sourceId = source.id;
      }

      return tx.audioItem.create({
        data: {
          title: dto.title.trim(),
          titleAr: dto.titleAr?.trim() || null,
          slug,
          description: dto.description?.trim() || null,
          descriptionAr: dto.descriptionAr?.trim() || null,
          coverImageUrl: dto.coverImageUrl?.trim() || null,
          status: dto.status || 'DRAFT',
          categoryId: dto.categoryId,
          creatorId: dto.creatorId || null,
          seriesId: dto.seriesId || null,
          episodeNumber: dto.episodeNumber || null,
          seasonNumber: dto.seasonNumber || 1,
          surahNumber: dto.surahNumber || null,
          rewayah: dto.rewayah?.trim() || null,
          recitationStyle: dto.recitationStyle?.trim() || null,
          audioSourceId: sourceId || null,
        },
        include: {
          category: true,
          creator: true,
          series: true,
          audioSource: true,
        },
      });
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: item.id,
      details: { title: item.title, slug: item.slug, status: item.status },
    });

    await this.invalidateAudioCache();

    return this.mapToAdminDto(item);
  }

  async update(
    id: string,
    dto: UpdateAudioItemDto,
    adminUserId?: string,
  ): Promise<AdminAudioItem> {
    const existing = await this.prisma.audioItem.findUnique({
      where: { id },
      include: { audioSource: true },
    });

    if (!existing) {
      throw new NotFoundException(`Audio item not found with id ${id}`);
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const conflict = await this.prisma.audioItem.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already taken`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Update or create audio source if source fields are present
      if (dto.sourceType || dto.externalUrl || dto.storageKey || dto.isStreamingPermitted !== undefined || dto.rightsStatus || dto.technicalStatus) {
        if (existing.audioSourceId) {
          await tx.audioSource.update({
            where: { id: existing.audioSourceId },
            data: {
              sourceType: dto.sourceType,
              storageProvider: dto.storageProvider !== undefined ? dto.storageProvider || null : undefined,
              storageKey: dto.storageKey !== undefined ? dto.storageKey || null : undefined,
              externalUrl: dto.externalUrl !== undefined ? dto.externalUrl || null : undefined,
              providerName: dto.providerName,
              attributionText: dto.attributionText !== undefined ? dto.attributionText || null : undefined,
              licenseType: dto.licenseType !== undefined ? dto.licenseType || null : undefined,
              licenseProofUrl: dto.licenseProofUrl !== undefined ? dto.licenseProofUrl || null : undefined,
              isStreamingPermitted: dto.isStreamingPermitted,
              isDownloadPermitted: dto.isDownloadPermitted,
              rightsStatus: dto.rightsStatus,
              technicalStatus: dto.technicalStatus,
            },
          });
        } else if (dto.sourceType) {
          const hasDirect =
            dto.sourceType === 'DIRECT_UPLOAD' && Boolean(dto.storageKey?.trim());
          const hasExt =
            dto.sourceType === 'EXTERNAL_URL' && Boolean(dto.externalUrl?.trim());
          if (hasDirect || hasExt) {
            const newSource = await tx.audioSource.create({
              data: {
                sourceType: dto.sourceType,
                storageProvider: hasDirect
                  ? dto.storageProvider || 'LOCAL_DISK'
                  : null,
                storageKey: hasDirect ? dto.storageKey!.trim() : null,
                externalUrl: hasExt ? dto.externalUrl!.trim() : null,
                providerName: dto.providerName || 'Self-Hosted',
                attributionText: dto.attributionText || null,
                licenseType: dto.licenseType || null,
                licenseProofUrl: dto.licenseProofUrl || null,
                isStreamingPermitted: dto.isStreamingPermitted ?? false,
                isDownloadPermitted: dto.isDownloadPermitted ?? false,
                rightsStatus: dto.rightsStatus || 'UNVERIFIED',
                technicalStatus: dto.technicalStatus || 'UNCHECKED',
              },
            });
            existing.audioSourceId = newSource.id;
          }
        }
      }

      return tx.audioItem.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          titleAr: dto.titleAr !== undefined ? dto.titleAr?.trim() || null : undefined,
          slug: dto.slug?.trim(),
          description: dto.description !== undefined ? dto.description?.trim() || null : undefined,
          descriptionAr: dto.descriptionAr !== undefined ? dto.descriptionAr?.trim() || null : undefined,
          coverImageUrl: dto.coverImageUrl !== undefined ? dto.coverImageUrl?.trim() || null : undefined,
          status: dto.status,
          categoryId: dto.categoryId,
          creatorId: dto.creatorId !== undefined ? dto.creatorId || null : undefined,
          seriesId: dto.seriesId !== undefined ? dto.seriesId || null : undefined,
          episodeNumber: dto.episodeNumber !== undefined ? dto.episodeNumber : undefined,
          seasonNumber: dto.seasonNumber,
          surahNumber: dto.surahNumber !== undefined ? dto.surahNumber : undefined,
          rewayah: dto.rewayah !== undefined ? dto.rewayah?.trim() || null : undefined,
          recitationStyle: dto.recitationStyle !== undefined ? dto.recitationStyle?.trim() || null : undefined,
          audioSourceId: existing.audioSourceId,
        },
        include: {
          category: true,
          creator: true,
          series: true,
          audioSource: true,
        },
      });
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: updated.id,
      details: { ...dto },
    });

    await this.invalidateAudioCache();

    return this.mapToAdminDto(updated);
  }

  async publish(id: string, adminUserId?: string): Promise<AdminAudioItem> {
    const item = await this.prisma.audioItem.findUnique({
      where: { id },
      include: { audioSource: true },
    });

    if (!item) {
      throw new NotFoundException(`Audio item not found with id ${id}`);
    }

    if (!item.audioSource) {
      throw new BadRequestException('Cannot publish audio item without an attached audio source.');
    }

    if (
      item.audioSource.rightsStatus !== 'VERIFIED_PERMITTED' ||
      item.audioSource.technicalStatus !== 'HEALTHY' ||
      !item.audioSource.isStreamingPermitted
    ) {
      throw new BadRequestException(
        `Cannot publish audio item: Audio source must be verified permitted, technically healthy, and streaming permitted. ` +
        `Current: rightsStatus=${item.audioSource.rightsStatus}, technicalStatus=${item.audioSource.technicalStatus}, isStreamingPermitted=${item.audioSource.isStreamingPermitted}`,
      );
    }

    const updated = await this.prisma.audioItem.update({
      where: { id },
      data: {
        status: 'PUBLISHED',
        publishedAt: item.publishedAt || new Date(),
      },
      include: {
        category: true,
        creator: true,
        series: true,
        audioSource: true,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'PUBLISH_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: id,
      details: { title: updated.title, publishedAt: updated.publishedAt },
    });

    await this.invalidateAudioCache();

    return this.mapToAdminDto(updated);
  }

  async unpublish(id: string, adminUserId?: string): Promise<AdminAudioItem> {
    const item = await this.prisma.audioItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException(`Audio item not found with id ${id}`);

    const updated = await this.prisma.audioItem.update({
      where: { id },
      data: { status: 'DRAFT' },
      include: {
        category: true,
        creator: true,
        series: true,
        audioSource: true,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UNPUBLISH_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: id,
    });

    await this.invalidateAudioCache();

    return this.mapToAdminDto(updated);
  }

  async archive(id: string, adminUserId?: string): Promise<AdminAudioItem> {
    const item = await this.prisma.audioItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException(`Audio item not found with id ${id}`);

    const updated = await this.prisma.audioItem.update({
      where: { id },
      data: { status: 'ARCHIVED' },
      include: {
        category: true,
        creator: true,
        series: true,
        audioSource: true,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'ARCHIVE_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: id,
    });

    await this.invalidateAudioCache();

    return this.mapToAdminDto(updated);
  }

  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const item = await this.prisma.audioItem.findUnique({
      where: { id },
    });

    if (!item) {
      throw new NotFoundException(`Audio item not found with id ${id}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.audioItem.delete({ where: { id } });
      if (item.audioSourceId) {
        await tx.audioSource.delete({ where: { id: item.audioSourceId } });
      }
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_AUDIO_ITEM',
      entityType: 'AudioItem',
      entityId: id,
      details: { title: item.title, slug: item.slug },
    });

    await this.invalidateAudioCache();

    return { deleted: true };
  }

  private async invalidateAudioCache(): Promise<void> {
    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:item:*'),
        this.cache.invalidatePattern('mc:series:*'),
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:cat:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }
  }

  private mapToAdminDto(item: any): AdminAudioItem {
    return {
      id: item.id,
      slug: item.slug,
      title: item.title,
      titleAr: item.titleAr,
      description: item.description,
      descriptionAr: item.descriptionAr,
      coverImageUrl: item.coverImageUrl,
      status: item.status,
      categoryId: item.categoryId,
      category: item.category
        ? {
            id: item.category.id,
            slug: item.category.slug,
            name: item.category.name,
            nameAr: item.category.nameAr,
            description: item.category.description,
            descriptionAr: item.category.descriptionAr,
            icon: item.category.icon,
            displayOrder: item.category.displayOrder,
            isVisible: item.category.isVisible,
            isActive: item.category.isActive,
            isArchived: item.category.isArchived,
            layoutType: item.category.layoutType,
            parentId: item.category.parentId,
            createdAt: item.category.createdAt.toISOString(),
            updatedAt: item.category.updatedAt.toISOString(),
          }
        : null,
      creatorId: item.creatorId,
      creator: item.creator
        ? {
            id: item.creator.id,
            slug: item.creator.slug,
            name: item.creator.name,
            nameAr: item.creator.nameAr,
            bio: item.creator.bio,
            bioAr: item.creator.bioAr,
            avatarUrl: item.creator.avatarUrl,
            roles: item.creator.roles,
            createdAt: item.creator.createdAt.toISOString(),
            updatedAt: item.creator.updatedAt.toISOString(),
          }
        : null,
      seriesId: item.seriesId,
      series: item.series
        ? {
            id: item.series.id,
            slug: item.series.slug,
            title: item.series.title,
            titleAr: item.series.titleAr,
            description: item.series.description,
            descriptionAr: item.series.descriptionAr,
            coverImageUrl: item.series.coverImageUrl,
            type: item.series.type,
            creatorId: item.series.creatorId,
            createdAt: item.series.createdAt.toISOString(),
            updatedAt: item.series.updatedAt.toISOString(),
          }
        : null,
      episodeNumber: item.episodeNumber,
      seasonNumber: item.seasonNumber,
      surahNumber: item.surahNumber,
      rewayah: item.rewayah,
      recitationStyle: item.recitationStyle,
      audioSourceId: item.audioSourceId,
      audioSource: item.audioSource
        ? {
            id: item.audioSource.id,
            sourceType: item.audioSource.sourceType,
            storageProvider: item.audioSource.storageProvider,
            storageKey: item.audioSource.storageKey,
            externalUrl: item.audioSource.externalUrl,
            downloadUrl: item.audioSource.downloadUrl,
            format: item.audioSource.format,
            durationSeconds: item.audioSource.durationSeconds,
            bitrateKbps: item.audioSource.bitrateKbps,
            fileSizeBytes: item.audioSource.fileSizeBytes
              ? item.audioSource.fileSizeBytes.toString()
              : null,
            acceptsRanges: item.audioSource.acceptsRanges,
            providerName: item.audioSource.providerName,
            attributionText: item.audioSource.attributionText,
            licenseType: item.audioSource.licenseType,
            licenseProofUrl: item.audioSource.licenseProofUrl,
            isStreamingPermitted: item.audioSource.isStreamingPermitted,
            isDownloadPermitted: item.audioSource.isDownloadPermitted,
            rightsStatus: item.audioSource.rightsStatus,
            rightsVerifiedAt: item.audioSource.rightsVerifiedAt
              ? item.audioSource.rightsVerifiedAt.toISOString()
              : null,
            rightsVerifiedBy: item.audioSource.rightsVerifiedBy,
            takedownReason: item.audioSource.takedownReason,
            technicalStatus: item.audioSource.technicalStatus,
            lastTechnicalCheckAt: item.audioSource.lastTechnicalCheckAt
              ? item.audioSource.lastTechnicalCheckAt.toISOString()
              : null,
            technicalNotes: item.audioSource.technicalNotes,
            createdAt: item.audioSource.createdAt.toISOString(),
            updatedAt: item.audioSource.updatedAt.toISOString(),
          }
        : null,
      publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }
}
