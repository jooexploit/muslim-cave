export interface ProviderReciter {
  id: string; // external ID, e.g. "102"
  name: string; // English name
  nameAr?: string | null; // Arabic name
  letter?: string;
  searchAliases?: string[];
}

export interface ProviderMushaf {
  id: string; // external mushaf ID, e.g. "102"
  reciterId: string; // external reciter ID
  name: string; // English
  nameAr?: string | null; // Arabic
  serverUrl: string; // base CDN url, e.g. "https://cdn.mp3quran.net/audio/maher-muaiqly/r1/"
  surahTotal: number;
  surahList: number[]; // array of surah numbers [1, 2, ... 114]
  rewayahId?: number;
  rewayahName?: string;
  moshafType?: number;
  recitationStyle?: string; // "Murattal", "Mojawwad", "Mu'allim"
}

export interface ProviderSurahAudio {
  surahNumber: number;
  audioUrl: string;
  durationSeconds?: number;
  bitrateKbps?: number;
  format?: string;
}

export interface ProviderHealth {
  isHealthy: boolean;
  latencyMs: number;
  statusCode?: number;
  message?: string;
}

export interface IQuranAudioProvider {
  readonly providerKey: string;
  readonly providerName: string;
  readonly officialUrl: string;
  readonly permissionUrl: string;
  readonly permissionReviewDate: string;
  readonly licenseStatement: string;

  fetchReciters(): Promise<ProviderReciter[]>;
  fetchMushafs(): Promise<ProviderMushaf[]>;
  getSurahAudioUrl(mushaf: ProviderMushaf, surahNumber: number): string;
  checkHealth(): Promise<ProviderHealth>;
}
