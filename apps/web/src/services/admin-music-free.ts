import { apiOrigin } from './api-origin';
import type {
  ApiResponse,
  MusicFreeJob,
  PaginatedResponse,
} from '@muslim-cave/types';

export interface AdminMusicFreeStats {
  queuedCount: number;
  processingCount: number;
  completedCount: number;
  failedCount: number;
  totalAssetsCount: number;
  totalAssetSizeBytes: string;
  activeWorkersCount: number;
  avgProcessingSeconds: number;
}

export interface AdminMusicFreeInviteCode {
  id: string;
  codePrefix: string;
  label: string | null;
  isActive: boolean;
  redeemedAt: string | null;
  redeemedByUserId: string | null;
  expiresAt: string | null;
  createdAt: string;
}

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return '';
  }
  return apiOrigin;
}

export async function getAdminMusicFreeStats(): Promise<AdminMusicFreeStats> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/admin/music-free/stats`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to load admin stats: HTTP ${res.status}`);
  }

  const json: ApiResponse<AdminMusicFreeStats> = await res.json();
  return json.data!;
}

async function adminInviteRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, { ...options, credentials: 'include', headers: { Accept: 'application/json', ...(options.headers || {}) } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Invite request failed: HTTP ${res.status}`);
  return json.data as T;
}

export function getAdminMusicFreeInvites() {
  return adminInviteRequest<AdminMusicFreeInviteCode[]>('/api/admin/music-free/invites', { cache: 'no-store' });
}

export function createAdminMusicFreeInvite(dto: { code?: string; label?: string; expiresAt?: string | null }) {
  return adminInviteRequest<AdminMusicFreeInviteCode & { code: string }>('/api/admin/music-free/invites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dto) });
}

export function updateAdminMusicFreeInvite(id: string, dto: { label?: string; isActive?: boolean; expiresAt?: string | null }) {
  return adminInviteRequest<AdminMusicFreeInviteCode>(`/api/admin/music-free/invites/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dto) });
}

export function deleteAdminMusicFreeInvite(id: string) {
  return adminInviteRequest<{ deleted: boolean }>(`/api/admin/music-free/invites/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getAdminMusicFreeJobs(params?: {
  page?: number;
  limit?: number;
  status?: string;
  sourceType?: string;
}): Promise<PaginatedResponse<MusicFreeJob>> {
  const baseUrl = getApiBaseUrl();
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', String(params.page));
  if (params?.limit) searchParams.set('limit', String(params.limit));
  if (params?.status) searchParams.set('status', params.status);
  if (params?.sourceType) searchParams.set('sourceType', params.sourceType);

  const url = `${baseUrl}/api/admin/music-free/jobs?${searchParams.toString()}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to load admin jobs: HTTP ${res.status}`);
  }

  const json: ApiResponse<PaginatedResponse<MusicFreeJob>> = await res.json();
  return json.data!;
}

export async function retryAdminMusicFreeJob(jobId: string): Promise<MusicFreeJob> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/admin/music-free/jobs/${encodeURIComponent(jobId)}/retry`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to retry job: HTTP ${res.status}`);
  }

  const json: ApiResponse<MusicFreeJob> = await res.json();
  return json.data!;
}

export async function deleteAdminMusicFreeAsset(assetId: string): Promise<{ deleted: boolean }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/admin/music-free/assets/${encodeURIComponent(assetId)}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || `Failed to delete asset: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ deleted: boolean }> = await res.json();
  return json.data!;
}
