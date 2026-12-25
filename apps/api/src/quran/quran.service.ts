import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContentStatus, RightsStatus, TechnicalSourceStatus } from '@prisma/client';
import {
  CanonicalSurah,
  CANONICAL_SURAHS,
  QuranReciterCard,
  PublicAudioItem,
  PaginatedResponse,
} from '@muslim-cave/types';
import {
  toPublicAudioItemDto,
  toPublicCreatorDto,
  toPublicSeriesDto,
} from '../audio-item/audio-item.dto';
import {
  normalizeSearchQuery,
  normalizeArabicText,
  SURAHS_BY_NUMBER,
} from './quran.constants';

export interface GetRecitersQuery {
  page?: number;
  limit?: number;
  search?: string;
  riwayah?: string;
  hasCompleteMushaf?: boolean;
}

@Injectable()
export class QuranService {
  private readonly logger = new Logger(QuranService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieves all 114 canonical Surahs.
   */
  getCanonicalSurahs(): CanonicalSurah[] {
    return CANONICAL_SURAHS;
  }

  /**
   * Retrieves paginated reciters with rich mushaf metadata and bilingual search.
   */
  async getReciters(query: GetRecitersQuery = {}): Promise<PaginatedResponse<QuranReciterCard>> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 24));
    const skip = (page - 1) * limit;

    const searchTerm = query.search?.trim();
    const normalizedTerm = searchTerm ? normalizeSearchQuery(searchTerm) : '';

    // Fetch reciters who have at least one Quran mushaf
    const whereClause: any = {
      quranMushafs: {
        some: {
          isEnabled: true,
          isPublished: true,
          ...(query.riwayah ? { rewayah: { contains: query.riwayah, mode: 'insensitive' } } : {}),
          ...(query.hasCompleteMushaf ? { isComplete: true } : {}),
        },
      },
    };

    if (normalizedTerm) {
      whereClause.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { nameAr: { contains: searchTerm } },
        { searchAliases: { has: searchTerm } },
      ];
    }

    const [total, creators] = await Promise.all([
      this.prisma.creator.count({ where: whereClause }),
      this.prisma.creator.findMany({
        where: whereClause,
        include: {
          quranMushafs: {
            where: { isEnabled: true, isPublished: true },
            select: {
              id: true,
              name: true,
              nameAr: true,
              rewayah: true,
              recitationStyle: true,
              isComplete: true,
              availableSurahCount: true,
            },
          },
        },
        skip,
        take: limit,
        orderBy: [{ isFeatured: 'desc' }, { displayOrder: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const items: QuranReciterCard[] = creators.map((c) => {
      const mushafs = c.quranMushafs || [];
      const completeMushafsCount = mushafs.filter((m) => m.isComplete).length;
      const totalAvailableSurahs = mushafs.reduce((sum, m) => sum + m.availableSurahCount, 0);

      const riwayatSet = new Set<string>();
      const stylesSet = new Set<string>();

      for (const m of mushafs) {
        if (m.rewayah) riwayatSet.add(m.rewayah);
        if (m.recitationStyle) stylesSet.add(m.recitationStyle);
      }

      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        nameAr: c.nameAr,
        avatarUrl: c.avatarUrl,
        mushafsCount: mushafs.length,
        completeMushafsCount,
        totalAvailableSurahs,
        riwayat: Array.from(riwayatSet),
        styles: Array.from(stylesSet),
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Retrieves single reciter profile with their Mushafs and available Surah tracks.
   */
  async getReciterBySlug(slug: string) {
    const creator = await this.prisma.creator.findUnique({
      where: { slug },
      include: {
        quranMushafs: {
          where: { isEnabled: true, isPublished: true },
          include: {
            series: true,
            audioItems: {
              where: {
                status: ContentStatus.PUBLISHED,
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
              orderBy: { surahNumber: 'asc' },
            },
          },
          orderBy: [{ isComplete: 'desc' }, { surahTotal: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!creator) {
      throw new NotFoundException(`Reciter with slug "${slug}" not found.`);
    }

    return {
      id: creator.id,
      slug: creator.slug,
      name: creator.name,
      nameAr: creator.nameAr,
      bio: creator.bio,
      bioAr: creator.bioAr,
      avatarUrl: creator.avatarUrl,
      roles: creator.roles,
      mushafs: creator.quranMushafs.map((m) => ({
        id: m.id,
        providerKey: m.providerKey,
        externalMushafId: m.externalMushafId,
        name: m.name,
        nameAr: m.nameAr,
        rewayah: m.rewayah,
        recitationStyle: m.recitationStyle,
        serverUrl: m.serverUrl,
        surahTotal: m.surahTotal,
        availableSurahCount: m.availableSurahCount,
        isComplete: m.isComplete,
        series: m.series ? toPublicSeriesDto(m.series) : null,
        tracks: m.audioItems.map(toPublicAudioItemDto),
      })),
    };
  }

  /**
   * Retrieves a specific Mushaf edition with its canonical Surah tracks in sequential order.
   */
  async getMushafById(idOrSlug: string) {
    const mushaf = await this.prisma.quranMushaf.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { series: { slug: idOrSlug } }],
        isEnabled: true,
        isPublished: true,
      },
      include: {
        creator: true,
        series: true,
        audioItems: {
          where: {
            status: ContentStatus.PUBLISHED,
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
          orderBy: { surahNumber: 'asc' },
        },
      },
    });

    if (!mushaf) {
      throw new NotFoundException(`Mushaf "${idOrSlug}" not found or unavailable.`);
    }

    return {
      id: mushaf.id,
      providerKey: mushaf.providerKey,
      externalMushafId: mushaf.externalMushafId,
      name: mushaf.name,
      nameAr: mushaf.nameAr,
      rewayah: mushaf.rewayah,
      recitationStyle: mushaf.recitationStyle,
      serverUrl: mushaf.serverUrl,
      surahTotal: mushaf.surahTotal,
      availableSurahCount: mushaf.availableSurahCount,
      isComplete: mushaf.isComplete,
      creator: mushaf.creator ? toPublicCreatorDto(mushaf.creator) : null,
      series: mushaf.series ? toPublicSeriesDto(mushaf.series) : null,
      tracks: mushaf.audioItems.map(toPublicAudioItemDto),
    };
  }

  /**
   * Retrieves all recordings of a specific Surah (1-114) across all available reciters.
   */
  async getSurahRecordings(
    surahNumber: number,
    query: { page?: number; limit?: number } = {},
  ): Promise<{
    surah: CanonicalSurah;
    total: number;
    items: PublicAudioItem[];
  }> {
    const canonical = SURAHS_BY_NUMBER.get(surahNumber);
    if (!canonical) {
      throw new NotFoundException(`Surah number ${surahNumber} is invalid (must be 1-114).`);
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));
    const skip = (page - 1) * limit;

    const whereClause = {
      surahNumber,
      status: ContentStatus.PUBLISHED,
      audioSource: {
        rightsStatus: RightsStatus.VERIFIED_PERMITTED,
        technicalStatus: TechnicalSourceStatus.HEALTHY,
        isStreamingPermitted: true,
      },
      mushaf: {
        isEnabled: true,
        isPublished: true,
      },
    };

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
        orderBy: [{ creator: { name: 'asc' } }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      surah: canonical,
      total,
      items: items.map(toPublicAudioItemDto),
    };
  }

  /**
   * Unified bilingual Quran Search across reciters, mushafs, and canonical surahs.
   */
  async searchQuran(rawQuery: string) {
    const q = rawQuery.trim();
    if (!q) {
      return { reciters: [], surahs: [], tracks: [] };
    }

    const normQ = normalizeSearchQuery(q);
    const normAr = normalizeArabicText(q);

    // 1. Search Canonical Surahs
    const matchedSurahs = CANONICAL_SURAHS.filter((s) => {
      const matchNum = String(s.number) === q;
      const matchEn = s.name.toLowerCase().includes(normQ) || s.englishTranslation.toLowerCase().includes(normQ);
      const matchAr = normalizeArabicText(s.nameAr).includes(normAr);
      return matchNum || matchEn || matchAr;
    }).slice(0, 10);

    // 2. Search Reciters
    const recitersResult = await this.getReciters({ search: q, limit: 12 });

    // 3. Search Tracks
    const whereTrackClause: any = {
      status: ContentStatus.PUBLISHED,
      audioSource: {
        rightsStatus: RightsStatus.VERIFIED_PERMITTED,
        technicalStatus: TechnicalSourceStatus.HEALTHY,
        isStreamingPermitted: true,
      },
      mushaf: {
        isEnabled: true,
        isPublished: true,
      },
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { titleAr: { contains: q } },
        { creator: { name: { contains: q, mode: 'insensitive' } } },
        { creator: { nameAr: { contains: q } } },
      ],
    };

    // If query is a surah number, also search directly by surahNumber
    const surahNum = parseInt(q, 10);
    if (!isNaN(surahNum) && surahNum >= 1 && surahNum <= 114) {
      whereTrackClause.OR.push({ surahNumber: surahNum });
    }

    const tracks = await this.prisma.audioItem.findMany({
      where: whereTrackClause,
      include: {
        creator: true,
        series: true,
        audioSource: true,
      },
      take: 25,
      orderBy: [{ surahNumber: 'asc' }, { createdAt: 'desc' }],
    });

    return {
      surahs: matchedSurahs,
      reciters: recitersResult.items,
      tracks: tracks.map(toPublicAudioItemDto),
    };
  }

  /**
   * Retrieves list of configured Quran providers with status, permission and sync info.
   */
  async getProviders() {
    return this.prisma.quranProvider.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Admin kill-switch to enable or disable a provider immediately.
   */
  async toggleProvider(key: string, isEnabled: boolean) {
    const provider = await this.prisma.quranProvider.update({
      where: { key },
      data: { isEnabled },
    });

    // Update visibility of all mushafs under this provider
    await this.prisma.quranMushaf.updateMany({
      where: { providerKey: key },
      data: { isEnabled, isPublished: isEnabled },
    });

    this.logger.log(`Provider "${key}" is now ${isEnabled ? 'ENABLED' : 'DISABLED'}`);
    return provider;
  }

  /**
   * Generates a safe cleanup preview of test/experimental uploads.
   */
  async getCleanupPreview() {
    // 1. Identify test items (non-canonical or created during testing)
    const experimentalItems = await this.prisma.audioItem.findMany({
      where: {
        OR: [
          { slug: { contains: 'test' } },
          { title: { contains: 'test', mode: 'insensitive' } },
          { status: ContentStatus.DRAFT },
          { audioSourceId: null },
          { audioSource: { storageKey: { contains: 'upload-' } } },
        ],
      },
      include: {
        audioSource: true,
        creator: true,
      },
    });

    // 2. Identify storage files
    const localUploadSources = await this.prisma.audioSource.findMany({
      where: {
        sourceType: 'DIRECT_UPLOAD',
        storageKey: { contains: 'upload-' },
      },
    });

    return {
      summary: {
        totalExperimentalItems: experimentalItems.length,
        totalLocalUploadFiles: localUploadSources.length,
      },
      experimentalItems: experimentalItems.map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        titleAr: item.titleAr,
        status: item.status,
        creatorName: item.creator?.name,
        sourceType: item.audioSource?.sourceType,
        storageKey: item.audioSource?.storageKey,
        createdAt: item.createdAt,
      })),
      localUploadFiles: localUploadSources.map((s) => ({
        id: s.id,
        storageKey: s.storageKey,
        providerName: s.providerName,
        createdAt: s.createdAt,
      })),
    };
  }

  /**
   * Safely archives experimental tracks by explicit IDs or all detected preview items without data loss.
   */
  async archiveTestItems(itemIds?: string[]) {
    let targetIds = itemIds;
    if (!targetIds || targetIds.length === 0) {
      const preview = await this.getCleanupPreview();
      targetIds = preview.experimentalItems.map((i) => i.id);
    }

    if (!targetIds || targetIds.length === 0) {
      return { archivedCount: 0 };
    }

    const result = await this.prisma.audioItem.updateMany({
      where: { id: { in: targetIds } },
      data: { status: ContentStatus.ARCHIVED },
    });

    this.logger.log(`Safely archived ${result.count} experimental audio items.`);
    return { archivedCount: result.count };
  }
}
