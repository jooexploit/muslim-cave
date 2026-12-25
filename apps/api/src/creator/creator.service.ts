import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContentStatus, RightsStatus, TechnicalSourceStatus } from '@prisma/client';
import { Creator, CreatorDetails } from '@muslim-cave/types';
import {
  toPublicCreatorDto,
  toPublicAudioItemDto,
  toPublicSeriesDto,
} from '../audio-item/audio-item.dto';
import { RedisCacheService, CACHE_TTL } from '../common/cache/redis-cache.service';

@Injectable()
export class CreatorService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  /**
   * Retrieves all public creators with counts of published items and series.
   */
  async findAllPublic(): Promise<Creator[]> {
    const fetcher = async () => {
      const creators = await this.prisma.creator.findMany({
        include: {
          _count: {
            select: {
              items: {
                where: {
                  status: ContentStatus.PUBLISHED,
                  audioSourceId: { not: null },
                  audioSource: {
                    rightsStatus: RightsStatus.VERIFIED_PERMITTED,
                    technicalStatus: TechnicalSourceStatus.HEALTHY,
                    isStreamingPermitted: true,
                  },
                },
              },
              series: true,
            },
          },
        },
        orderBy: [
          { isFeatured: 'desc' },
          { displayOrder: 'asc' },
          { name: 'asc' },
        ],
      });

      return creators.map((creator) => {
        const dto = toPublicCreatorDto(creator);
        return {
          ...dto,
          itemsCount: creator._count.items,
          seriesCount: creator._count.series,
        };
      });
    };

    if (this.cache) {
      return this.cache.getOrSet('mc:creator:all', CACHE_TTL.CREATORS, fetcher);
    }
    return fetcher();
  }

  /**
   * Retrieves a single creator profile by slug including their published tracks and series.
   */
  async findBySlugPublic(slug: string): Promise<CreatorDetails> {
    const fetcher = async () => {
      const creator = await this.prisma.creator.findUnique({
        where: { slug },
        include: {
          series: {
            orderBy: { createdAt: 'desc' },
          },
          items: {
            where: {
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
            orderBy: [
              { surahNumber: 'asc' },
              { episodeNumber: 'asc' },
              { createdAt: 'desc' },
            ],
          },
        },
      });

      if (!creator) {
        throw new NotFoundException(`Creator with slug "${slug}" not found`);
      }

      const baseDto = toPublicCreatorDto(creator);
      const items = creator.items.map(toPublicAudioItemDto);
      const series = creator.series.map(toPublicSeriesDto);

      return {
        ...baseDto,
        items,
        series,
        itemsCount: items.length,
        seriesCount: series.length,
      };
    };

    if (this.cache) {
      return this.cache.getOrSet(`mc:creator:slug:${slug}`, CACHE_TTL.CREATORS, fetcher);
    }
    return fetcher();
  }
}
