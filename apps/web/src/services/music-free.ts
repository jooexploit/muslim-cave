import { apiOrigin } from './api-origin';
import type {
  ApiResponse,
  MusicFreeSearchResultItem,
  WebAudioSearchResult,
  MusicFreeAsset,
  MusicFreeJob,
  CreateMusicFreeJobDto,
  PublicAudioItem,
  TelegramLinkTokenResponse,
  TelegramLinkStatusResponse,
  TelegramSubscriptionStatusResponse,
} from '@muslim-cave/types';

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return ''; // Relative URL for browser requests allows Next.js proxy / standard relative requests
  }
  return apiOrigin;
}

export async function getMusicFreeInviteStatus(): Promise<boolean> {
  const res = await fetch(`${getApiBaseUrl()}/api/music-free/invite/status`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return false;
  const json: ApiResponse<{ hasAccess: boolean }> = await res.json();
  return !!json.data?.hasAccess;
}

export async function redeemMusicFreeInvite(code: string): Promise<boolean> {
  const res = await fetch(`${getApiBaseUrl()}/api/music-free/invite/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ code }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Could not redeem invite code.');
  return !!json.data?.hasAccess;
}

/**
 * Searches the catalog for audio items eligible for vocal separation.
 */
export async function searchMusicFree(query: string): Promise<MusicFreeSearchResultItem[]> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/search?q=${encodeURIComponent(query)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Search failed: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeSearchResultItem[]> = await res.json();
  return json.data || [];
}

/**
 * Creates or reuses a vocal separation job for a catalog item.
 */
export async function createMusicFreeCatalogJob(
  catalogItemId: string,
  modelPreset?: string,
): Promise<MusicFreeJob> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs`;

  const body: CreateMusicFreeJobDto = {
    sourceType: 'CATALOG_ITEM',
    catalogItemId,
    modelPreset,
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to initiate separation: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeJob> = await res.json();
  return json.data!;
}

/**
 * Searches online sources (YouTube / web) for songs/audio to separate.
 */
export async function searchWebMusicFree(query: string): Promise<WebAudioSearchResult[]> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/web-search?q=${encodeURIComponent(query)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Web search failed: HTTP ${res.status}`);
  }

  const json: ApiResponse<WebAudioSearchResult[]> = await res.json();
  return json.data || [];
}

export interface InspectedUrlMetadata {
  title: string;
  artist: string;
  artworkUrl?: string;
  durationSeconds?: number;
  durationFormatted?: string;
  platform: string;
  isDirectAudio: boolean;
  hasVideo?: boolean;
  videoWidth?: number;
  videoHeight?: number;
}

/**
 * Inspects a remote audio or social media URL to fetch its real title, artist, artwork, and duration.
 */
export async function inspectMusicFreeUrl(rawUrl: string): Promise<InspectedUrlMetadata> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/inspect-url`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ url: rawUrl }),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to inspect URL: HTTP ${res.status}`);
  }

  const json: ApiResponse<InspectedUrlMetadata> = await res.json();
  return json.data!;
}

/**
 * Creates or reuses a vocal separation job for a remote audio URL.
 */
export async function createMusicFreeUrlJob(
  externalUrl: string,
  modelPreset?: string,
  title?: string,
  outputTarget?: 'AUDIO' | 'VIDEO',
): Promise<MusicFreeJob> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs`;

  const body: CreateMusicFreeJobDto = {
    sourceType: 'EXTERNAL_URL',
    externalUrl,
    modelPreset,
    title,
    outputTarget,
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to initiate URL separation: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeJob> = await res.json();
  return json.data!;
}

/**
 * Uploads an audio or video file for private vocal separation.
 * Supports XMLHttpRequest for granular upload progress feedback.
 */
export function uploadAudioForSeparation(
  file: File,
  modelPreset?: string,
  outputTarget?: 'AUDIO' | 'VIDEO',
  onProgress?: (percent: number) => void,
): Promise<MusicFreeJob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const baseUrl = getApiBaseUrl();
    const url = `${baseUrl}/api/music-free/upload`;

    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json: ApiResponse<MusicFreeJob> = JSON.parse(xhr.responseText);
          resolve(json.data!);
        } catch (err) {
          reject(new Error('Invalid response from server.'));
        }
      } else {
        try {
          const errJson = JSON.parse(xhr.responseText);
          reject(new Error(errJson.message || `Upload failed with status HTTP ${xhr.status}`));
        } catch {
          reject(new Error(`Upload failed with status HTTP ${xhr.status}`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error occurred during audio upload.'));
    };

    const formData = new FormData();
    formData.append('file', file);
    if (modelPreset) {
      formData.append('modelPreset', modelPreset);
    }
    if (outputTarget) {
      formData.append('outputTarget', outputTarget);
    }

    xhr.send(formData);
  });
}

/**
 * Polls the current status of a vocal separation job.
 */
export async function getMusicFreeJob(jobId: string): Promise<MusicFreeJob> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs/${encodeURIComponent(jobId)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to fetch job status: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeJob> = await res.json();
  return json.data!;
}

/**
 * Cancels a running or queued job.
 */
export async function cancelMusicFreeJob(jobId: string): Promise<MusicFreeJob> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs/${encodeURIComponent(jobId)}/cancel`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to cancel job: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeJob> = await res.json();
  return json.data!;
}

/**
 * Cancels all running or queued jobs for the current user/session.
 */
export async function cancelAllMusicFreeJobs(): Promise<{
  cancelledCount: number;
  remainingActive: number;
}> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs/cancel-all`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to cancel jobs: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ cancelledCount: number; remainingActive: number }> = await res.json();
  return json.data!;
}

/**
 * Fetches completed vocal asset details and playable audio item.
 */
export async function getMusicFreeAsset(
  assetId: string,
): Promise<{ asset: MusicFreeAsset; playableItem: PublicAudioItem }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/assets/${encodeURIComponent(assetId)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to load vocal asset: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ asset: MusicFreeAsset; playableItem: PublicAudioItem }> =
    await res.json();
  return json.data!;
}

export function getStreamUrl(assetId: string, claimToken?: string): string {
  const baseUrl = getApiBaseUrl();
  const query = claimToken ? `?claim=${encodeURIComponent(claimToken)}` : '';
  return `${baseUrl}/api/music-free/stream/${encodeURIComponent(assetId)}${query}`;
}

export function getDownloadUrl(assetId: string, claimToken?: string): string {
  const baseUrl = getApiBaseUrl();
  const query = claimToken ? `?claim=${encodeURIComponent(claimToken)}` : '';
  return `${baseUrl}/api/music-free/download/${encodeURIComponent(assetId)}${query}`;
}

/**
 * Recovers active or recent running job for the current session.
 */
export async function getActiveMusicFreeJob(): Promise<MusicFreeJob | null> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs/active`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    return null;
  }

  const json: ApiResponse<MusicFreeJob | null> = await res.json();
  return json.data || null;
}

/**
 * Claims a job securely from an expiring link (e.g. from Telegram completion notification).
 */
export async function claimMusicFreeJob(
  jobId: string,
  claimToken: string,
): Promise<{
  job: MusicFreeJob;
  asset?: MusicFreeAsset | null;
  playableItem?: PublicAudioItem | null;
}> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/jobs/claim`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ jobId, claimToken }),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to claim audio: HTTP ${res.status}`);
  }

  const json: ApiResponse<{
    job: MusicFreeJob;
    asset?: MusicFreeAsset | null;
    playableItem?: PublicAudioItem | null;
  }> = await res.json();
  return json.data!;
}

/**
 * Generates Telegram linking token & deep link for the current job.
 */
export async function createTelegramLinkToken(
  jobId: string,
  language: 'ar' | 'en' = 'ar',
): Promise<TelegramLinkTokenResponse> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/telegram/link-token`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ jobId, language }),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to connect Telegram: HTTP ${res.status}`);
  }

  const json: ApiResponse<TelegramLinkTokenResponse> = await res.json();
  return json.data!;
}

/**
 * Polls status of a Telegram linking token to detect when user taps Start in the bot.
 */
export async function getTelegramLinkStatus(
  token: string,
): Promise<TelegramLinkStatusResponse> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/telegram/link-status?token=${encodeURIComponent(token)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to check link status: HTTP ${res.status}`);
  }

  const json: ApiResponse<TelegramLinkStatusResponse> = await res.json();
  return json.data!;
}

/**
 * Checks if the anonymous session already has an active Telegram notification connection.
 */
export async function getTelegramSessionStatus(): Promise<TelegramSubscriptionStatusResponse> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/telegram/status`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    return { isConnected: false };
  }

  const json: ApiResponse<TelegramSubscriptionStatusResponse> = await res.json();
  return json.data || { isConnected: false };
}

/**
 * Disconnects Telegram notifications for the current session.
 */
export async function disconnectTelegram(): Promise<{ disconnected: boolean }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/music-free/telegram/disconnect`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Failed to disconnect Telegram: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ disconnected: boolean }> = await res.json();
  return json.data || { disconnected: true };
}
