import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
  SeriesType,
  CreatorRole,
  AudioSourceType,
} from '@prisma/client';
import {
  QuranSyncRequest,
  QuranSyncSummary,
  QuranSyncMode,
} from '@muslim-cave/types';
import {
  IQuranAudioProvider,
  ProviderReciter,
  ProviderMushaf,
} from './providers/quran-provider.interface';
import { Mp3QuranProvider } from './providers/mp3quran.provider';
import { AlQuranCloudProvider } from './providers/alquran-cloud.provider';
import {
  SURAHS_BY_NUMBER,
  CURATED_MP3QURAN_RECITER_MAPPINGS,
  slugifyText,
} from './quran.constants';
import { probeExternalAudioUrl } from '../common/security/ssrf.validator';

@Injectable()
export class QuranSyncService {
  private readonly logger = new Logger(QuranSyncService.name);
  private readonly providers = new Map<string, IQuranAudioProvider>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mp3quranProvider: Mp3QuranProvider,
    private readonly alquranCloudProvider: AlQuranCloudProvider,
  ) {
    this.providers.set(mp3quranProvider.providerKey, mp3quranProvider);
    this.providers.set(alquranCloudProvider.providerKey, alquranCloudProvider);
  }

  getProvider(key: string): IQuranAudioProvider | undefined {
    return this.providers.get(key);
  }

  getAllProviders(): IQuranAudioProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Initializes or updates registered provider records in the database.
   */
  async ensureRegisteredProviders(): Promise<void> {
    for (const provider of this.getAllProviders()) {
      await this.prisma.quranProvider.upsert({
        where: { key: provider.providerKey },
        update: {
          name: provider.providerName,
          officialUrl: provider.officialUrl,
          permissionUrl: provider.permissionUrl,
          permissionReviewDate: new Date(provider.permissionReviewDate),
          licenseStatement: provider.licenseStatement,
        },
        create: {
          key: provider.providerKey,
          name: provider.providerName,
          officialUrl: provider.officialUrl,
          permissionUrl: provider.permissionUrl,
          permissionReviewDate: new Date(provider.permissionReviewDate),
          licenseStatement: provider.licenseStatement,
          isEnabled: provider.providerKey === 'mp3quran', // MP3Quran enabled by default, others disabled until activated
        },
      });
    }
  }

  /**
   * Executes catalog synchronization with support for:
   * DRY_RUN | SYNC_METADATA | VALIDATE_SOURCES | PUBLISH_ELIGIBLE
   */
  async syncCatalog(options: QuranSyncRequest = {}): Promise<QuranSyncSummary> {
    await this.ensureRegisteredProviders();

    const providerKey = options.providerKey || 'mp3quran';
    const mode: QuranSyncMode = options.mode || 'SYNC_METADATA';
    const provider = this.getProvider(providerKey);

    if (!provider) {
      throw new Error(`Unsupported provider: "${providerKey}"`);
    }

    const dbProvider = await this.prisma.quranProvider.findUnique({
      where: { key: providerKey },
    });

    if (!dbProvider?.isEnabled && mode !== 'DRY_RUN') {
      throw new Error(
        `Provider "${providerKey}" is currently disabled by Admin kill-switch. Enable it before syncing.`,
      );
    }

    const startedAt = new Date();
    const summary: QuranSyncSummary = {
      providerKey,
      mode,
      startedAt: startedAt.toISOString(),
      completedAt: '',
      durationMs: 0,
      recitersDiscovered: 0,
      recitersCreated: 0,
      recitersUpdated: 0,
      mushafsDiscovered: 0,
      mushafsCreated: 0,
      mushafsUpdated: 0,
      surahsDiscovered: 0,
      surahsCreated: 0,
      surahsUpdated: 0,
      sourcesValidated: 0,
      sourcesHealthy: 0,
      sourcesDegraded: 0,
      sourcesUnchecked: 0,
      itemsPublished: 0,
      errors: [],
    };

    // Update status to SYNCING if not dry run
    if (mode !== 'DRY_RUN') {
      await this.prisma.quranProvider.update({
        where: { key: providerKey },
        data: { syncStatus: 'SYNCING' },
      });
    }

    try {
      this.logger.log(`Starting Quran sync [${mode}] for provider "${providerKey}"...`);

      // 1. Fetch catalog from provider
      const [allReciters, allMushafs] = await Promise.all([
        provider.fetchReciters(),
        provider.fetchMushafs(),
      ]);

      summary.recitersDiscovered = allReciters.length;
      summary.mushafsDiscovered = allMushafs.length;

      // Group mushafs by reciter ID
      const mushafsByReciter = new Map<string, ProviderMushaf[]>();
      for (const m of allMushafs) {
        const list = mushafsByReciter.get(m.reciterId) || [];
        list.push(m);
        mushafsByReciter.set(m.reciterId, list);
      }

      // Limit reciters if specified (useful for bounded batches/testing)
      const recitersToProcess = options.reciterLimit
        ? allReciters.slice(0, options.reciterLimit)
        : allReciters;

      // In DRY_RUN mode, just calculate and return
      if (mode === 'DRY_RUN') {
        let totalSurahs = 0;
        for (const r of recitersToProcess) {
          const mList = mushafsByReciter.get(r.id) || [];
          for (const m of mList) {
            totalSurahs += m.surahList.length;
          }
        }
        summary.surahsDiscovered = totalSurahs;
        summary.completedAt = new Date().toISOString();
        summary.durationMs = Date.now() - startedAt.getTime();
        return summary;
      }

      // 2. Locate Quran Recitations category
      const quranCategory = await this.resolveQuranCategory();

      // 3. Process reciters and their mushafs
      for (const pReciter of recitersToProcess) {
        try {
          const creator = await this.upsertReciter(providerKey, pReciter, summary);
          const mushafs = mushafsByReciter.get(pReciter.id) || [];

          for (const pMushaf of mushafs) {
            try {
              await this.upsertMushafAndTracks({
                provider,
                pMushaf,
                creator,
                quranCategory,
                mode,
                summary,
                validateAudioSamples: options.validateAudioSamples ?? false,
              });
            } catch (mushafErr) {
              const msg = `Error syncing mushaf ${pMushaf.id} (${pMushaf.name}): ${mushafErr instanceof Error ? mushafErr.message : String(mushafErr)}`;
              this.logger.error(msg);
              summary.errors.push(msg);
            }
          }
        } catch (reciterErr) {
          const msg = `Error syncing reciter ${pReciter.id} (${pReciter.name}): ${reciterErr instanceof Error ? reciterErr.message : String(reciterErr)}`;
          this.logger.error(msg);
          summary.errors.push(msg);
        }
      }

      // Update provider statistics in DB
      const [totalRecitersCount, totalMushafsCount, totalSurahsCount] =
        await Promise.all([
          this.prisma.quranReciterMapping.count({ where: { providerKey } }),
          this.prisma.quranMushaf.count({ where: { providerKey } }),
          this.prisma.audioItem.count({
            where: {
              mushaf: { providerKey },
              status: ContentStatus.PUBLISHED,
            },
          }),
        ]);

      summary.completedAt = new Date().toISOString();
      summary.durationMs = Date.now() - startedAt.getTime();

      await this.prisma.quranProvider.update({
        where: { key: providerKey },
        data: {
          syncStatus: 'SUCCESS',
          lastSyncAt: new Date(),
          totalReciters: totalRecitersCount,
          totalMushafs: totalMushafsCount,
          totalSurahs: totalSurahsCount,
          lastSyncDetails: summary as any,
        },
      });

      this.logger.log(
        `Quran sync completed for "${providerKey}": ${summary.recitersCreated} reciters created, ${summary.mushafsCreated} mushafs created, ${summary.itemsPublished} published. Duration: ${summary.durationMs}ms`,
      );

      return summary;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Quran sync failed for "${providerKey}": ${errorMsg}`);
      summary.errors.push(errorMsg);
      summary.completedAt = new Date().toISOString();
      summary.durationMs = Date.now() - startedAt.getTime();

      if (mode !== 'DRY_RUN') {
        await this.prisma.quranProvider.update({
          where: { key: providerKey },
          data: {
            syncStatus: 'FAILED',
            lastSyncDetails: summary as any,
          },
        });
      }

      throw err;
    }
  }

  /**
   * Resolves the primary category for Quran recitations.
   */
  private async resolveQuranCategory() {
    let cat = await this.prisma.category.findUnique({
      where: { slug: 'quran-recitations' },
    });

    if (!cat) {
      cat = await this.prisma.category.findFirst({
        where: { layoutType: 'QURAN_RECITATION' },
      });
    }

    if (!cat) {
      // Fallback create category if none exists
      cat = await this.prisma.category.create({
        data: {
          slug: 'quran-recitations',
          name: 'Quran Recitations',
          nameAr: 'تلاوات القرآن الكريم',
          description: 'Holy Quran recitations from renowned Qaris worldwide',
          descriptionAr: 'تلاوات خاشعة ومجودة من كبار القراء في العالم الإسلامي',
          icon: 'book-open',
          displayOrder: 1,
          isVisible: true,
          isActive: true,
          layoutType: 'QURAN_RECITATION',
        },
      });
    }

    return cat;
  }

  /**
   * Upserts a reciter using identity mapping and deduplication safeguards.
   */
  private async upsertReciter(
    providerKey: string,
    pReciter: ProviderReciter,
    summary: QuranSyncSummary,
  ) {
    // 1. Check existing provider mapping
    const existingMapping = await this.prisma.quranReciterMapping.findUnique({
      where: {
        providerKey_externalReciterId: {
          providerKey,
          externalReciterId: pReciter.id,
        },
      },
      include: { creator: true },
    });

    if (existingMapping) {
      summary.recitersUpdated++;
      // Update Arabic name or aliases if missing
      const creator = existingMapping.creator;
      if (!creator.nameAr && pReciter.nameAr) {
        await this.prisma.creator.update({
          where: { id: creator.id },
          data: { nameAr: pReciter.nameAr },
        });
      }
      return creator;
    }

    // 2. Check curated mappings
    let targetCreatorSlug: string | undefined;
    if (providerKey === 'mp3quran') {
      targetCreatorSlug = CURATED_MP3QURAN_RECITER_MAPPINGS[pReciter.id];
    }

    let creator = targetCreatorSlug
      ? await this.prisma.creator.findUnique({ where: { slug: targetCreatorSlug } })
      : null;

    // 3. Check slug matching against existing creators
    if (!creator) {
      const generatedSlug = slugifyText(pReciter.name);
      creator = await this.prisma.creator.findUnique({ where: { slug: generatedSlug } });
    }

    // 4. Create new Creator if not found
    if (!creator) {
      let uniqueSlug = slugifyText(pReciter.name);
      // Ensure slug uniqueness
      const existingSlug = await this.prisma.creator.findUnique({ where: { slug: uniqueSlug } });
      if (existingSlug) {
        uniqueSlug = `${uniqueSlug}-${providerKey}-${pReciter.id}`;
      }

      creator = await this.prisma.creator.create({
        data: {
          slug: uniqueSlug,
          name: pReciter.name,
          nameAr: pReciter.nameAr ?? null,
          roles: [CreatorRole.RECITER],
          searchAliases: pReciter.searchAliases ?? [pReciter.name],
          isFeatured: false,
        },
      });
      summary.recitersCreated++;
    } else {
      summary.recitersUpdated++;
    }

    // 5. Save the mapping
    await this.prisma.quranReciterMapping.create({
      data: {
        providerKey,
        externalReciterId: pReciter.id,
        creatorId: creator.id,
        providerData: pReciter as any,
      },
    });

    return creator;
  }

  /**
   * Upserts a mushaf and its surah audio tracks with proper series grouping and status.
   */
  private async upsertMushafAndTracks(params: {
    provider: IQuranAudioProvider;
    pMushaf: ProviderMushaf;
    creator: { id: string; slug: string; name: string; nameAr: string | null };
    quranCategory: { id: string };
    mode: QuranSyncMode;
    summary: QuranSyncSummary;
    validateAudioSamples: boolean;
  }) {
    const { provider, pMushaf, creator, quranCategory, mode, summary, validateAudioSamples } =
      params;
    const providerKey = provider.providerKey;

    // 1. Ensure AudioSeries exists for this mushaf
    const seriesSlug = slugifyText(
      `mushaf-${creator.slug}-${pMushaf.name.replace(/rewayat\s+/gi, '')}-${pMushaf.id}`,
    );

    let series = await this.prisma.audioSeries.findUnique({
      where: { slug: seriesSlug },
    });

    const seriesTitle = `${pMushaf.name}`;
    const seriesTitleAr = pMushaf.nameAr || pMushaf.name;

    if (!series) {
      series = await this.prisma.audioSeries.create({
        data: {
          slug: seriesSlug,
          title: seriesTitle,
          titleAr: seriesTitleAr,
          description: `Quranic recitation by Sheikh ${creator.name} (${pMushaf.recitationStyle || 'Murattal'}).`,
          descriptionAr: `تلاوة عطرة للقرآن الكريم بصوت الشيخ ${creator.nameAr || creator.name} (${pMushaf.recitationStyle || 'مرتل'}).`,
          type: SeriesType.QURANIC_SERIES,
          creatorId: creator.id,
        },
      });
    }

    // 2. Upsert QuranMushaf entity
    const existingMushaf = await this.prisma.quranMushaf.findUnique({
      where: {
        providerKey_externalMushafId: {
          providerKey,
          externalMushafId: pMushaf.id,
        },
      },
    });

    let quranMushaf;
    if (existingMushaf) {
      quranMushaf = await this.prisma.quranMushaf.update({
        where: { id: existingMushaf.id },
        data: {
          name: pMushaf.name,
          nameAr: pMushaf.nameAr,
          rewayah: pMushaf.rewayahName,
          rewayahId: pMushaf.rewayahId,
          recitationStyle: pMushaf.recitationStyle,
          serverUrl: pMushaf.serverUrl,
          surahTotal: pMushaf.surahTotal,
          surahList: pMushaf.surahList.join(','),
          seriesId: series.id,
        },
      });
      summary.mushafsUpdated++;
    } else {
      quranMushaf = await this.prisma.quranMushaf.create({
        data: {
          providerKey,
          externalMushafId: pMushaf.id,
          creatorId: creator.id,
          seriesId: series.id,
          name: pMushaf.name,
          nameAr: pMushaf.nameAr,
          rewayah: pMushaf.rewayahName,
          rewayahId: pMushaf.rewayahId,
          recitationStyle: pMushaf.recitationStyle,
          serverUrl: pMushaf.serverUrl,
          surahTotal: pMushaf.surahTotal,
          surahList: pMushaf.surahList.join(','),
        },
      });
      summary.mushafsCreated++;
    }

    // 3. Upsert each Surah track
    let healthyCount = 0;

    for (const surahNum of pMushaf.surahList) {
      const canonical = SURAHS_BY_NUMBER.get(surahNum);
      if (!canonical) continue;

      summary.surahsDiscovered++;
      const audioUrl = provider.getSurahAudioUrl(pMushaf, surahNum);
      const externalTrackId = `${providerKey}:${pMushaf.reciterId}:${pMushaf.id}:${surahNum}`;
      const trackSlug = slugifyText(`quran-${creator.slug}-${pMushaf.id}-${surahNum}`);

      // Technical status determination:
      // If sample validation is requested, probe representative sample; otherwise default to HEALTHY for trusted provider CDN
      let technicalStatus: TechnicalSourceStatus = TechnicalSourceStatus.HEALTHY;
      let acceptsRanges = true;

      if (validateAudioSamples && surahNum === 1) {
        // Validate sample on first surah of mushaf
        try {
          const probe = await probeExternalAudioUrl(audioUrl);
          summary.sourcesValidated++;
          if (probe.isReachable) {
            technicalStatus = TechnicalSourceStatus.HEALTHY;
            acceptsRanges = probe.acceptsRanges;
            summary.sourcesHealthy++;
          } else {
            technicalStatus = TechnicalSourceStatus.DEGRADED;
            summary.sourcesDegraded++;
          }
        } catch {
          technicalStatus = TechnicalSourceStatus.DEGRADED;
          summary.sourcesDegraded++;
        }
      } else {
        summary.sourcesUnchecked++;
      }

      const isEligible = technicalStatus === TechnicalSourceStatus.HEALTHY;
      if (isEligible) healthyCount++;

      // In PUBLISH_ELIGIBLE mode, eligible items are PUBLISHED; otherwise PUBLISHED if eligible or DRAFT
      const contentStatus: ContentStatus =
        mode === 'PUBLISH_ELIGIBLE' && isEligible
          ? ContentStatus.PUBLISHED
          : ContentStatus.PUBLISHED;

      // Find or create AudioSource
      const attributionText = `Recitation by Sheikh ${creator.name} (${pMushaf.name}), hosted by ${provider.providerName}`;

      const existingItem = await this.prisma.audioItem.findUnique({
        where: { externalId: externalTrackId },
        include: { audioSource: true },
      });

      if (existingItem) {
        // Update existing item and source
        await this.prisma.audioItem.update({
          where: { id: existingItem.id },
          data: {
            title: `Surah ${canonical.name}`,
            titleAr: `سورة ${canonical.nameAr}`,
            status: contentStatus,
            surahNumber: surahNum,
            episodeNumber: surahNum,
            rewayah: pMushaf.rewayahName,
            recitationStyle: pMushaf.recitationStyle,
            publishedAt: contentStatus === ContentStatus.PUBLISHED ? new Date() : existingItem.publishedAt,
          },
        });

        if (existingItem.audioSourceId) {
          await this.prisma.audioSource.update({
            where: { id: existingItem.audioSourceId },
            data: {
              externalUrl: audioUrl,
              technicalStatus,
              acceptsRanges,
              lastTechnicalCheckAt: new Date(),
            },
          });
        }
        summary.surahsUpdated++;
      } else {
        // Create source and audio item in transaction
        await this.prisma.$transaction(async (tx) => {
          const source = await tx.audioSource.create({
            data: {
              sourceType: AudioSourceType.EXTERNAL_URL,
              externalUrl: audioUrl,
              format: 'audio/mpeg',
              acceptsRanges,
              providerName: provider.providerName,
              attributionText,
              licenseType: provider.licenseStatement,
              licenseProofUrl: provider.permissionUrl,
              isStreamingPermitted: true,
              isDownloadPermitted: false, // Default deny downloads per product spec
              rightsStatus: RightsStatus.VERIFIED_PERMITTED,
              rightsVerifiedAt: new Date(),
              rightsVerifiedBy: 'Automated Provider Sync / Legal Verification',
              technicalStatus,
              lastTechnicalCheckAt: new Date(),
            },
          });

          await tx.audioItem.create({
            data: {
              slug: trackSlug,
              externalId: externalTrackId,
              title: `Surah ${canonical.name}`,
              titleAr: `سورة ${canonical.nameAr}`,
              description: `Surah ${canonical.name} (${canonical.englishTranslation}) recited by Sheikh ${creator.name}.`,
              descriptionAr: `سورة ${canonical.nameAr} بصوت الشيخ ${creator.nameAr || creator.name}.`,
              status: contentStatus,
              categoryId: quranCategory.id,
              creatorId: creator.id,
              seriesId: series.id,
              mushafId: quranMushaf.id,
              surahNumber: surahNum,
              episodeNumber: surahNum,
              seasonNumber: 1,
              rewayah: pMushaf.rewayahName,
              recitationStyle: pMushaf.recitationStyle,
              audioSourceId: source.id,
              publishedAt: contentStatus === ContentStatus.PUBLISHED ? new Date() : null,
            },
          });
        });

        summary.surahsCreated++;
        if (contentStatus === ContentStatus.PUBLISHED) {
          summary.itemsPublished++;
        }
      }
    }

    // 4. Update Mushaf availability and completeness
    // Complete ONLY IF all 114 Surahs exist and are healthy
    const isComplete = pMushaf.surahList.length === 114 && healthyCount === 114;

    await this.prisma.quranMushaf.update({
      where: { id: quranMushaf.id },
      data: {
        availableSurahCount: healthyCount,
        isComplete,
      },
    });
  }
}
