import { apiOrigin } from './api-origin';
import type {
  ApiResponse,
  CanonicalSurah,
  QuranReciterCard,
  QuranMushafInfo,
  PublicAudioItem,
  PaginatedResponse,
  QuranProviderInfo,
  QuranSyncRequest,
  QuranSyncSummary,
} from '@muslim-cave/types';

const API_BASE = apiOrigin;

export interface ReciterDetailsResponse {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  bio?: string | null;
  bioAr?: string | null;
  avatarUrl?: string | null;
  roles: string[];
  mushafs: {
    id: string;
    providerKey: string;
    externalMushafId: string;
    name: string;
    nameAr?: string | null;
    rewayah?: string | null;
    recitationStyle?: string | null;
    serverUrl: string;
    surahTotal: number;
    availableSurahCount: number;
    isComplete: boolean;
    series?: any;
    tracks: PublicAudioItem[];
  }[];
}

export interface SurahRecordingsResponse {
  surah: CanonicalSurah;
  total: number;
  items: PublicAudioItem[];
}

export interface QuranSearchResponse {
  surahs: CanonicalSurah[];
  reciters: QuranReciterCard[];
  tracks: PublicAudioItem[];
}

export async function getCanonicalSurahs(): Promise<ApiResponse<CanonicalSurah[]>> {
  try {
    const res = await fetch(`${API_BASE}/api/quran/surahs`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch surahs',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function getQuranReciters(params: {
  page?: number;
  limit?: number;
  search?: string;
  riwayah?: string;
  hasCompleteMushaf?: boolean;
} = {}): Promise<ApiResponse<PaginatedResponse<QuranReciterCard>>> {
  try {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.search) query.set('search', params.search);
    if (params.riwayah) query.set('riwayah', params.riwayah);
    if (params.hasCompleteMushaf) query.set('hasCompleteMushaf', 'true');

    const res = await fetch(`${API_BASE}/api/quran/reciters?${query.toString()}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch reciters',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function getQuranReciterBySlug(
  slug: string,
): Promise<ApiResponse<ReciterDetailsResponse>> {
  try {
    const res = await fetch(`${API_BASE}/api/quran/reciters/${slug}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch reciter details',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function getQuranMushaf(
  idOrSlug: string,
): Promise<ApiResponse<any>> {
  try {
    const res = await fetch(`${API_BASE}/api/quran/mushafs/${idOrSlug}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch mushaf',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function getSurahRecordings(
  surahNumber: number,
  params: { page?: number; limit?: number } = {},
): Promise<ApiResponse<SurahRecordingsResponse>> {
  try {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const res = await fetch(
      `${API_BASE}/api/quran/surahs/${surahNumber}/recordings?${query.toString()}`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch surah recordings',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function searchQuranCatalog(
  q: string,
): Promise<ApiResponse<QuranSearchResponse>> {
  try {
    const res = await fetch(
      `${API_BASE}/api/quran/search?q=${encodeURIComponent(q)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Search request failed',
      timestamp: new Date().toISOString(),
    };
  }
}

// ------------------------------------------
// Admin Quran APIs
// ------------------------------------------

export async function getAdminQuranProviders(
  sessionToken?: string,
): Promise<ApiResponse<QuranProviderInfo[]>> {
  try {
    const res = await fetch(`${API_BASE}/api/admin/quran/providers`, {
      headers: {
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch providers',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function toggleAdminQuranProvider(
  key: string,
  isEnabled: boolean,
  sessionToken?: string,
): Promise<ApiResponse<QuranProviderInfo>> {
  try {
    const res = await fetch(`${API_BASE}/api/admin/quran/providers/${key}/toggle`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify({ isEnabled }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to toggle provider',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function triggerAdminQuranSync(
  syncRequest: QuranSyncRequest,
  sessionToken?: string,
): Promise<ApiResponse<QuranSyncSummary>> {
  try {
    const res = await fetch(`${API_BASE}/api/admin/quran/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify(syncRequest),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Sync request failed',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function getAdminQuranCleanupPreview(
  sessionToken?: string,
): Promise<ApiResponse<any>> {
  try {
    const res = await fetch(`${API_BASE}/api/admin/quran/cleanup-preview`, {
      headers: {
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load cleanup preview',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function archiveAdminTestItems(
  itemIds: string[],
  sessionToken?: string,
): Promise<ApiResponse<{ archivedCount: number }>> {
  try {
    const res = await fetch(`${API_BASE}/api/admin/quran/cleanup/archive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify({ itemIds }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to archive items',
      timestamp: new Date().toISOString(),
    };
  }
}
