import { Injectable, Logger } from '@nestjs/common';
import {
  IQuranAudioProvider,
  ProviderReciter,
  ProviderMushaf,
  ProviderHealth,
} from './quran-provider.interface';
import { RIWAYAT_DICTIONARY } from '../quran.constants';
import { fetchJsonIpv4 } from '../../common/security/network.util';

interface RawMoshaf {
  id: number;
  name: string;
  server: string;
  surah_total: number;
  moshaf_type: number;
  surah_list: string;
  rewaya_id?: number;
}

interface RawReciter {
  id: number;
  name: string;
  letter?: string;
  date?: string;
  moshaf: RawMoshaf[];
}

@Injectable()
export class Mp3QuranProvider implements IQuranAudioProvider {
  private readonly logger = new Logger(Mp3QuranProvider.name);

  readonly providerKey = 'mp3quran';
  readonly providerName = 'MP3Quran.net';
  readonly officialUrl = 'https://www.mp3quran.net';
  readonly permissionUrl = 'https://www.mp3quran.net/privacy-en.html';
  readonly permissionReviewDate = '2026-11-18';
  readonly licenseStatement =
    'MP3Quran explicitly permits visitors and developers to use site materials and audio links for non-commercial and educational listening.';

  private cachedReciters: ProviderReciter[] | null = null;
  private cachedMushafs: ProviderMushaf[] | null = null;
  private lastFetchTime = 0;
  private readonly CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes in-memory cache

  /**
   * Fetches reciters from MP3Quran API, merging English and Arabic metadata.
   */
  async fetchReciters(): Promise<ProviderReciter[]> {
    if (this.cachedReciters && Date.now() - this.lastFetchTime < this.CACHE_TTL_MS) {
      return this.cachedReciters;
    }

    await this.fetchAndMergeCatalog();
    return this.cachedReciters || [];
  }

  /**
   * Fetches all mushafs from MP3Quran API.
   */
  async fetchMushafs(): Promise<ProviderMushaf[]> {
    if (this.cachedMushafs && Date.now() - this.lastFetchTime < this.CACHE_TTL_MS) {
      return this.cachedMushafs;
    }

    await this.fetchAndMergeCatalog();
    return this.cachedMushafs || [];
  }

  /**
   * Generates canonical Surah MP3 URL:
   * Pattern: ${server}${String(surahNumber).padStart(3, '0')}.mp3
   */
  getSurahAudioUrl(mushaf: ProviderMushaf, surahNumber: number): string {
    let server = mushaf.serverUrl.trim();
    if (!server.endsWith('/')) {
      server += '/';
    }
    const padded = String(surahNumber).padStart(3, '0');
    return `${server}${padded}.mp3`;
  }

  /**
   * Checks health and reachability of MP3Quran API.
   */
  async checkHealth(): Promise<ProviderHealth> {
    const startTime = Date.now();
    try {
      await fetchJsonIpv4('https://mp3quran.net/api/v3/suwar?language=eng', {
        timeoutMs: 8000,
      });

      const latencyMs = Date.now() - startTime;
      return {
        isHealthy: true,
        latencyMs,
        statusCode: 200,
        message: 'MP3Quran API responding normally',
      };
    } catch (err) {
      return {
        isHealthy: false,
        latencyMs: Date.now() - startTime,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Fetches Arabic and English reciter catalogs from MP3Quran v3 and merges them.
   */
  private async fetchAndMergeCatalog(): Promise<void> {
    this.logger.log('Fetching MP3Quran bilingual catalogs (ar + eng)...');

    const [engData, arData] = await Promise.all([
      fetchJsonIpv4<{ reciters: RawReciter[] }>(
        'https://mp3quran.net/api/v3/reciters?language=eng',
        { timeoutMs: 15000 },
      ),
      fetchJsonIpv4<{ reciters: RawReciter[] }>(
        'https://mp3quran.net/api/v3/reciters?language=ar',
        { timeoutMs: 15000 },
      ),
    ]);

    // Index Arabic reciters and mushafs by ID
    const arReciterMap = new Map<number, RawReciter>();
    const arMushafMap = new Map<number, RawMoshaf>();

    for (const r of arData.reciters || []) {
      arReciterMap.set(r.id, r);
      for (const m of r.moshaf || []) {
        arMushafMap.set(m.id, m);
      }
    }

    const recitersList: ProviderReciter[] = [];
    const mushafsList: ProviderMushaf[] = [];

    for (const rEng of engData.reciters || []) {
      const rAr = arReciterMap.get(rEng.id);
      const reciterId = String(rEng.id);

      // Generate search aliases
      const searchAliases: string[] = [];
      if (rEng.name) searchAliases.push(rEng.name);
      if (rAr?.name) searchAliases.push(rAr.name);

      recitersList.push({
        id: reciterId,
        name: rEng.name,
        nameAr: rAr?.name ?? null,
        letter: rEng.letter,
        searchAliases,
      });

      for (const mEng of rEng.moshaf || []) {
        const mAr = arMushafMap.get(mEng.id);

        // Parse surah list e.g. "1,2,3,4...114"
        const surahs = (mEng.surah_list || '')
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !isNaN(n) && n >= 1 && n <= 114);

        // Determine Riwayah and Style
        let recitationStyle = 'Murattal';
        let rewayahName = mEng.name;

        if (mEng.rewaya_id && RIWAYAT_DICTIONARY[mEng.rewaya_id]) {
          const dictEntry = RIWAYAT_DICTIONARY[mEng.rewaya_id];
          rewayahName = dictEntry.name;
          recitationStyle = dictEntry.style;
        } else if (mEng.moshaf_type === 12) {
          recitationStyle = 'Mojawwad';
        } else if (mEng.moshaf_type === 13) {
          recitationStyle = "Mu'allim";
        }

        mushafsList.push({
          id: String(mEng.id),
          reciterId,
          name: mEng.name,
          nameAr: mAr?.name ?? null,
          serverUrl: mEng.server,
          surahTotal: mEng.surah_total,
          surahList: surahs,
          rewayahId: mEng.rewaya_id,
          rewayahName,
          moshafType: mEng.moshaf_type,
          recitationStyle,
        });
      }
    }

    this.cachedReciters = recitersList;
    this.cachedMushafs = mushafsList;
    this.lastFetchTime = Date.now();

    this.logger.log(
      `MP3Quran catalog parsed: ${recitersList.length} reciters, ${mushafsList.length} mushafs`,
    );
  }
}
