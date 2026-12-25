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
  AudioSeries,
  CreateSeriesDto,
  UpdateSeriesDto,
  PaginatedResponse,
} from '@muslim-cave/types';

export interface EpisodeReorderItem {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
}

@Injectable()
export class AdminSeriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async findAll(
    page = 1,
    limit = 20,
    search?: string,
  ): Promise<PaginatedResponse<AudioSeries>> {
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search?.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: 'insensitive' } },
        { titleAr: { contains: search.trim(), mode: 'insensitive' } },
        { slug: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.audioSeries.findMany({
        where,
        skip,
        take: limit,
        orderBy: { title: 'asc' },
        include: {
          creator: true,
          _count: { select: { items: true } },
        },
      }),
      this.prisma.audioSeries.count({ where }),
    ]);

    return {
      items: items.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        titleAr: s.titleAr,
        description: s.description,
        descriptionAr: s.descriptionAr,
        coverImageUrl: s.coverImageUrl,
        type: s.type,
        creatorId: s.creatorId,
        creator: s.creator
          ? {
              id: s.creator.id,
              slug: s.creator.slug,
              name: s.creator.name,
              nameAr: s.creator.nameAr,
              bio: s.creator.bio,
              bioAr: s.creator.bioAr,
              avatarUrl: s.creator.avatarUrl,
              roles: s.creator.roles,
              createdAt: s.creator.createdAt.toISOString(),
              updatedAt: s.creator.updatedAt.toISOString(),
            }
          : null,
        itemsCount: s._count.items,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findById(id: string): Promise<any> {
    const series = await this.prisma.audioSeries.findUnique({
      where: { id },
      include: {
        creator: true,
        items: {
          orderBy: [
            { seasonNumber: 'asc' },
            { episodeNumber: 'asc' },
            { surahNumber: 'asc' },
          ],
          include: {
            audioSource: true,
          },
        },
        _count: { select: { items: true } },
      },
    });

    if (!series) {
      throw new NotFoundException(`Audio series not found with id ${id}`);
    }

    return {
      id: series.id,
      slug: series.slug,
      title: series.title,
      titleAr: series.titleAr,
      description: series.description,
      descriptionAr: series.descriptionAr,
      coverImageUrl: series.coverImageUrl,
      type: series.type,
      creatorId: series.creatorId,
      creator: series.creator
        ? {
            id: series.creator.id,
            slug: series.creator.slug,
            name: series.creator.name,
            nameAr: series.creator.nameAr,
            bio: series.creator.bio,
            bioAr: series.creator.bioAr,
            avatarUrl: series.creator.avatarUrl,
            roles: series.creator.roles,
            createdAt: series.creator.createdAt.toISOString(),
            updatedAt: series.creator.updatedAt.toISOString(),
          }
        : null,
      items: series.items.map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        titleAr: item.titleAr,
        status: item.status,
        seasonNumber: item.seasonNumber,
        episodeNumber: item.episodeNumber,
        surahNumber: item.surahNumber,
        durationSeconds: item.audioSource?.durationSeconds,
        audioSource: item.audioSource
          ? {
              id: item.audioSource.id,
              technicalStatus: item.audioSource.technicalStatus,
              rightsStatus: item.audioSource.rightsStatus,
              isStreamingPermitted: item.audioSource.isStreamingPermitted,
              durationSeconds: item.audioSource.durationSeconds,
            }
          : null,
      })),
      itemsCount: series._count.items,
      createdAt: series.createdAt.toISOString(),
      updatedAt: series.updatedAt.toISOString(),
    };
  }

  async create(dto: CreateSeriesDto, adminUserId?: string): Promise<AudioSeries> {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Series title is required');
    }

    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const existing = await this.prisma.audioSeries.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Audio series with slug "${slug}" already exists`);
    }

    // Verify creator exists if provided
    if (dto.creatorId) {
      const creator = await this.prisma.creator.findUnique({
        where: { id: dto.creatorId },
      });
      if (!creator) {
        throw new BadRequestException(`Creator not found with id ${dto.creatorId}`);
      }
    }

    const series = await this.prisma.audioSeries.create({
      data: {
        title: dto.title.trim(),
        titleAr: dto.titleAr?.trim() || null,
        slug,
        description: dto.description?.trim() || null,
        descriptionAr: dto.descriptionAr?.trim() || null,
        coverImageUrl: dto.coverImageUrl?.trim() || null,
        type: dto.type || 'LECTURE_SERIES',
        creatorId: dto.creatorId || null,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_SERIES',
      entityType: 'AudioSeries',
      entityId: series.id,
      details: { title: series.title, slug: series.slug, type: series.type },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:series:*'),
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(series.id);
  }

  async update(
    id: string,
    dto: UpdateSeriesDto,
    adminUserId?: string,
  ): Promise<AudioSeries> {
    const existing = await this.prisma.audioSeries.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Audio series not found with id ${id}`);
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const conflict = await this.prisma.audioSeries.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already taken`);
      }
    }

    if (dto.creatorId) {
      const creator = await this.prisma.creator.findUnique({
        where: { id: dto.creatorId },
      });
      if (!creator) {
        throw new BadRequestException(`Creator not found with id ${dto.creatorId}`);
      }
    }

    const updated = await this.prisma.audioSeries.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        titleAr: dto.titleAr !== undefined ? dto.titleAr?.trim() || null : undefined,
        slug: dto.slug?.trim(),
        description:
          dto.description !== undefined ? dto.description?.trim() || null : undefined,
        descriptionAr:
          dto.descriptionAr !== undefined
            ? dto.descriptionAr?.trim() || null
            : undefined,
        coverImageUrl:
          dto.coverImageUrl !== undefined
            ? dto.coverImageUrl?.trim() || null
            : undefined,
        type: dto.type,
        creatorId: dto.creatorId !== undefined ? dto.creatorId || null : undefined,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_SERIES',
      entityType: 'AudioSeries',
      entityId: updated.id,
      details: { ...dto },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:series:*'),
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(updated.id);
  }

  async reorderEpisodes(
    seriesId: string,
    episodes: EpisodeReorderItem[],
    adminUserId?: string,
  ): Promise<{ reordered: number }> {
    const series = await this.prisma.audioSeries.findUnique({
      where: { id: seriesId },
    });

    if (!series) {
      throw new NotFoundException(`Audio series not found with id ${seriesId}`);
    }

    // Use a two-phase transaction to safely update episode numbers without triggering
    // PostgreSQL composite unique constraint collision (@@unique([seriesId, seasonNumber, episodeNumber])).
    // Phase 1 shifts items to safe temporary numbers (>= 1000000 to respect CHECK constraint episodeNumber >= 1).
    // Phase 2 assigns target sequential episode and season numbers.
    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < episodes.length; i++) {
        await tx.audioItem.update({
          where: { id: episodes[i].id },
          data: {
            episodeNumber: 1000000 + i,
          },
        });
      }

      for (const ep of episodes) {
        await tx.audioItem.update({
          where: { id: ep.id },
          data: {
            seasonNumber: ep.seasonNumber,
            episodeNumber: ep.episodeNumber,
          },
        });
      }
    });

    await this.auditService.log({
      adminUserId,
      action: 'REORDER_EPISODES',
      entityType: 'AudioSeries',
      entityId: seriesId,
      details: { count: episodes.length },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:series:*'),
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return { reordered: episodes.length };
  }

  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.audioSeries.findUnique({
      where: { id },
      include: {
        _count: { select: { items: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Audio series not found with id ${id}`);
    }

    if (existing._count.items > 0) {
      throw new BadRequestException(
        `Cannot delete audio series "${existing.title}" because it has ${existing._count.items} episode(s). Reassign or delete the episodes first.`,
      );
    }

    await this.prisma.audioSeries.delete({
      where: { id },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_SERIES',
      entityType: 'AudioSeries',
      entityId: id,
      details: { title: existing.title, slug: existing.slug },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:series:*'),
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return { deleted: true };
  }
}
