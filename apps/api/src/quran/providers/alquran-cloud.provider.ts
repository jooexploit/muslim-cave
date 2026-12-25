import { Injectable, Logger } from '@nestjs/common';
import {
  IQuranAudioProvider,
  ProviderReciter,
  ProviderMushaf,
  ProviderHealth,
} from './quran-provider.interface';
import { fetchJsonIpv4 } from '../../common/security/network.util';

interface IslamicEdition {
  identifier: string;
  language: string;
  name: string;
  englishName: string;
  format: string;
  type: string;
}

@Injectable()
export class AlQuranCloudProvider implements IQuranAudioProvider {
  private readonly logger = new Logger(AlQuranCloudProvider.name);

  readonly providerKey = 'alquran_cloud';
  readonly providerName = 'Al Quran Cloud / Islamic Network';
  readonly officialUrl = 'https://alquran.cloud';
  readonly permissionUrl = 'https://alquran.cloud/terms-and-conditions';
  readonly permissionReviewDate = '2026-11-18';
  readonly licenseStatement =
    'Permits streaming and educational listening under terms preserving reciter copyright and restricting commercial resale.';

  private cachedReciters: ProviderReciter[] | null = null;
  private cachedMushafs: ProviderMushaf[] | null = null;
  private lastFetchTime = 0;
  private readonly CACHE_TTL_MS = 1000 * 60 * 30;

  async fetchReciters(): Promise<ProviderReciter[]> {
    if (this.cachedReciters && Date.now() - this.lastFetchTime < this.CACHE_TTL_MS) {
      return this.cachedReciters;
    }
    await this.fetchEditions();
    return this.cachedReciters || [];
  }

  async fetchMushafs(): Promise<ProviderMushaf[]> {
    if (this.cachedMushafs && Date.now() - this.lastFetchTime < this.CACHE_TTL_MS) {
      return this.cachedMushafs;
    }
    await this.fetchEditions();
    return this.cachedMushafs || [];
  }

  getSurahAudioUrl(mushaf: ProviderMushaf, surahNumber: number): string {
    let base = mushaf.serverUrl.trim();
    if (!base.endsWith('/')) {
      base += '/';
    }
    return `${base}${surahNumber}.mp3`;
  }

  async checkHealth(): Promise<ProviderHealth> {
    const startTime = Date.now();
    try {
      await fetchJsonIpv4('https://api.alquran.cloud/v1/edition/format/audio', {
        timeoutMs: 8000,
      });

      return {
        isHealthy: true,
        latencyMs: Date.now() - startTime,
        statusCode: 200,
        message: 'Al Quran Cloud API reachable',
      };
    } catch (err) {
      return {
        isHealthy: false,
        latencyMs: Date.now() - startTime,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async fetchEditions(): Promise<void> {
    this.logger.log('Fetching Al Quran Cloud audio editions...');
    const data = await fetchJsonIpv4<{ data: IslamicEdition[] }>(
      'https://api.alquran.cloud/v1/edition/format/audio',
      { timeoutMs: 12000 },
    );

    const editions = (data.data || []).filter(
      (e) => e.language === 'ar' && e.format === 'audio',
    );

    const reciters: ProviderReciter[] = [];
    const mushafs: ProviderMushaf[] = [];

    // All standard surahs 1..114
    const allSurahs = Array.from({ length: 114 }, (_, i) => i + 1);

    for (const ed of editions) {
      const reciterId = ed.identifier;
      reciters.push({
        id: reciterId,
        name: ed.englishName,
        nameAr: ed.name,
        searchAliases: [ed.englishName, ed.name],
      });

      mushafs.push({
        id: ed.identifier,
        reciterId,
        name: `${ed.englishName} (Full Surahs - 128kbps)`,
        nameAr: `${ed.name} (المصحف الكامل - 128 ك.ب)`,
        serverUrl: `https://cdn.islamic.network/quran/audio-surah/128/${ed.identifier}/`,
        surahTotal: 114,
        surahList: allSurahs,
        recitationStyle: 'Murattal',
      });
    }

    this.cachedReciters = reciters;
    this.cachedMushafs = mushafs;
    this.lastFetchTime = Date.now();
  }
}
