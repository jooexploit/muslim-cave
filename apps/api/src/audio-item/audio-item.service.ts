import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
} from '@prisma/client';
import {
  GetAudioItemsQuery,
  PaginatedResponse,
  PublicAudioItem,
} from '@muslim-cave/types';
import { toPublicAudioItemDto } from './audio-item.dto';

@Injectable()
export class AudioItemService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieves paginated public audio items.
   * Strictly enforces public playback criteria:
   * - status = PUBLISHED
   * - audioSource exists (audioSourceId != null)
   * - audioSource.rightsStatus = VERIFIED_PERMITTED
   * - audioSource.technicalStatus = HEALTHY
   * - audioSource.isStreamingPermitted = true
   */
  async findAllPublic(
    query: GetAudioItemsQuery,
  ): Promise<PaginatedResponse<PublicAudioItem>> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const whereClause: any = {
      status: ContentStatus.PUBLISHED,
      audioSourceId: { not: null },
      audioSource: {
        rightsStatus: RightsStatus.VERIFIED_PERMITTED,
        technicalStatus: TechnicalSourceStatus.HEALTHY,
        isStreamingPermitted: true,
      },
      ...(query.categoryId
        ? {
            OR: [
              { categoryId: query.categoryId },
              { category: { slug: query.categoryId } },
            ],
          }
        : {}),
      ...(query.creatorId ? { creatorId: query.creatorId } : {}),
      ...(query.seriesId ? { seriesId: query.seriesId } : {}),
      ...(query.surahNumber ? { surahNumber: Number(query.surahNumber) } : {}),
    };

    const searchTerm = (query.search || query.q)?.trim();
    if (searchTerm) {
      const searchOr = [
        { title: { contains: searchTerm, mode: 'insensitive' as const } },
        { titleAr: { contains: searchTerm, mode: 'insensitive' as const } },
        { creator: { name: { contains: searchTerm, mode: 'insensitive' as const } } },
        { creator: { nameAr: { contains: searchTerm, mode: 'insensitive' as const } } },
      ];

      if (whereClause.OR) {
        whereClause.AND = [
          { OR: whereClause.OR },
          { OR: searchOr },
        ];
        delete whereClause.OR;
      } else {
        whereClause.OR = searchOr;
      }
    }

    const [total, items] = await Promise.all([
      this.prisma.audioItem.count({ where: whereClause }),
      this.prisma.audioItem.findMany({
        where: whereClause,
        include: {
          creator: true,
          series: true,
          audioSource: true,
        },
        skip,
        take: limit,
        orderBy: [
          { surahNumber: 'asc' },
          { episodeNumber: 'asc' },
          { createdAt: 'desc' },
        ],
      }),
    ]);

    const mappedItems = items.map(toPublicAudioItemDto);

    return {
      items: mappedItems,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Retrieves a single public audio item by slug.
   * Enforces the same strict public playback criteria.
   */
  async findBySlugPublic(slug: string): Promise<PublicAudioItem> {
    const item = await this.prisma.audioItem.findFirst({
      where: {
        slug,
        status: ContentStatus.PUBLISHED,
        audioSourceId: { not: null },
        audioSource: {
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          technicalStatus: TechnicalSourceStatus.HEALTHY,
          isStreamingPermitted: true,
        },
      },
      include: {
        creator: true,
        series: true,
        audioSource: true,
      },
    });

    if (!item) {
      throw new NotFoundException(
        `Audio item with slug "${slug}" not found or not published.`,
      );
    }

    return toPublicAudioItemDto(item);
  }
}
