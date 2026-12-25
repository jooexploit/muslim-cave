import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContentStatus, RightsStatus, TechnicalSourceStatus } from '@prisma/client';
import { AudioSeries, AudioSeriesDetails } from '@muslim-cave/types';
import {
  toPublicSeriesDto,
  toPublicCreatorDto,
  toPublicAudioItemDto,
} from '../audio-item/audio-item.dto';
import { RedisCacheService, CACHE_TTL } from '../common/cache/redis-cache.service';

@Injectable()
export class SeriesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  /**
   * Retrieves all public audio series with creator info and item count.
   */
  async findAllPublic(): Promise<AudioSeries[]> {
    const fetcher = async () => {
      const seriesList = await this.prisma.audioSeries.findMany({
        include: {
          creator: true,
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
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return seriesList.map((series) => {
        const dto = toPublicSeriesDto(series);
        return {
          ...dto,
          creator: series.creator ? toPublicCreatorDto(series.creator) : null,
          itemsCount: series._count.items,
        };
      });
    };

    if (this.cache) {
      return this.cache.getOrSet('mc:series:all', CACHE_TTL.SERIES, fetcher);
    }
    return fetcher();
  }

  /**
   * Retrieves an audio series by slug with its creator and ordered playlist tracks.
   * Tracks are strictly ordered by seasonNumber ASC, episodeNumber ASC.
   */
  async findBySlugPublic(slug: string): Promise<AudioSeriesDetails> {
    const fetcher = async () => {
      const series = await this.prisma.audioSeries.findUnique({
        where: { slug },
        include: {
          creator: true,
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
              { seasonNumber: 'asc' },
              { episodeNumber: 'asc' },
              { surahNumber: 'asc' },
              { createdAt: 'asc' },
            ],
          },
        },
      });

      if (!series) {
        throw new NotFoundException(`Series with slug "${slug}" not found`);
      }

      const baseDto = toPublicSeriesDto(series);
      const creatorDto = series.creator ? toPublicCreatorDto(series.creator) : null;
      const items = series.items.map(toPublicAudioItemDto);

      return {
        ...baseDto,
        creator: creatorDto,
        items,
        itemsCount: items.length,
      };
    };

    if (this.cache) {
      return this.cache.getOrSet(`mc:series:slug:${slug}`, CACHE_TTL.SERIES, fetcher);
    }
    return fetcher();
  }
}
