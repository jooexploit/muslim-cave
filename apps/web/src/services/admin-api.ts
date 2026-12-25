import { apiOrigin } from './api-origin';
import {
  AdminAuthSession,
  AdminDashboardStats,
  AdminAuditLog,
  Category,
  CreateCategoryDto,
  UpdateCategoryDto,
  Creator,
  CreateCreatorDto,
  UpdateCreatorDto,
  AudioSeries,
  CreateSeriesDto,
  UpdateSeriesDto,
  AdminAudioItem,
  CreateAudioItemDto,
  UpdateAudioItemDto,
  PaginatedResponse,
  ApiResponse,
  UploadedImageInfo,
  BrowseSection,
  CreateBrowseSectionDto,
  UpdateBrowseSectionDto,
  AdminRadioStation,
  CreateRadioStationDto,
  UpdateRadioStationDto,
  TestRadioSourceResult,
} from '@muslim-cave/types';

export const API_BASE_URL =
  apiOrigin;

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<{ data: T | null; error: string | null }> {
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include', // Ensures cookies are automatically sent & received
    });

    const json: ApiResponse<T> = await res.json().catch(() => ({
      success: false,
      error: `Server responded with status ${res.status}`,
      timestamp: new Date().toISOString(),
    }));

    if (!res.ok || json.success === false) {
      return {
        data: null,
        error:
          json.error ||
          (json as any).message ||
          `Request failed with status ${res.status}`,
      };
    }

    return { data: json.data as T, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error occurred',
    };
  }
}

// ------------------------------------------
// Authentication
// ------------------------------------------

export async function adminLogin(identifier: string, password: string) {
  return apiRequest<{ requireMfa: boolean; sessionToken: string }>(
    '/api/admin/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    },
  );
}

export async function adminVerifyMfa(code: string, sessionToken?: string) {
  return apiRequest<AdminAuthSession>('/api/admin/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify({ code, sessionToken }),
  });
}

export async function adminGetSession() {
  return apiRequest<{ adminUser: AdminAuthSession['adminUser'] }>(
    '/api/admin/auth/session',
    { cache: 'no-store' },
  );
}

export async function adminLogout() {
  return apiRequest<{ loggedOut: boolean }>('/api/admin/auth/logout', {
    method: 'POST',
  });
}

// ------------------------------------------
// Dashboard & Audit
// ------------------------------------------

export async function adminGetStats() {
  return apiRequest<AdminDashboardStats>('/api/admin/dashboard/stats', {
    cache: 'no-store',
  });
}

export async function adminGetAuditLogs(page = 1, limit = 50) {
  return apiRequest<PaginatedResponse<AdminAuditLog>>(
    `/api/admin/dashboard/audit-logs?page=${page}&limit=${limit}`,
    { cache: 'no-store' },
  );
}

// ------------------------------------------
// Categories
// ------------------------------------------

export async function adminGetCategories(includeArchived = true) {
  return apiRequest<Category[]>(
    `/api/admin/categories?includeArchived=${includeArchived}`,
    { cache: 'no-store' },
  );
}

export async function adminCreateCategory(dto: CreateCategoryDto) {
  return apiRequest<Category>('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateCategory(id: string, dto: UpdateCategoryDto) {
  return apiRequest<Category>(`/api/admin/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminDeleteCategory(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/categories/${id}`, {
    method: 'DELETE',
  });
}

// ------------------------------------------
// Creators
// ------------------------------------------

export async function adminGetCreators(page = 1, limit = 20, search = '') {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search) query.append('search', search);

  return apiRequest<PaginatedResponse<Creator>>(
    `/api/admin/creators?${query.toString()}`,
    { cache: 'no-store' },
  );
}

export async function adminCreateCreator(dto: CreateCreatorDto) {
  return apiRequest<Creator>('/api/admin/creators', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateCreator(id: string, dto: UpdateCreatorDto) {
  return apiRequest<Creator>(`/api/admin/creators/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminDeleteCreator(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/creators/${id}`, {
    method: 'DELETE',
  });
}

// ------------------------------------------
// Series
// ------------------------------------------

export async function adminGetSeries(page = 1, limit = 20, search = '') {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search) query.append('search', search);

  return apiRequest<PaginatedResponse<AudioSeries>>(
    `/api/admin/series?${query.toString()}`,
    { cache: 'no-store' },
  );
}

export async function adminGetSeriesById(id: string) {
  return apiRequest<any>(`/api/admin/series/${id}`, { cache: 'no-store' });
}

export async function adminCreateSeries(dto: CreateSeriesDto) {
  return apiRequest<AudioSeries>('/api/admin/series', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateSeries(id: string, dto: UpdateSeriesDto) {
  return apiRequest<AudioSeries>(`/api/admin/series/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminReorderEpisodes(
  seriesId: string,
  episodes: { id: string; seasonNumber: number; episodeNumber: number }[],
) {
  return apiRequest<{ reordered: number }>(`/api/admin/series/${seriesId}/reorder`, {
    method: 'PATCH',
    body: JSON.stringify({ episodes }),
  });
}

export async function adminDeleteSeries(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/series/${id}`, {
    method: 'DELETE',
  });
}

// ------------------------------------------
// Audio Content Items
// ------------------------------------------

export async function adminGetAudioItems(params: {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  creatorId?: string;
  seriesId?: string;
  status?: string;
} = {}) {
  const query = new URLSearchParams();
  if (params.page) query.append('page', String(params.page));
  if (params.limit) query.append('limit', String(params.limit));
  if (params.search) query.append('search', params.search);
  if (params.categoryId) query.append('categoryId', params.categoryId);
  if (params.creatorId) query.append('creatorId', params.creatorId);
  if (params.seriesId) query.append('seriesId', params.seriesId);
  if (params.status) query.append('status', params.status);

  return apiRequest<PaginatedResponse<AdminAudioItem>>(
    `/api/admin/audio-items?${query.toString()}`,
    { cache: 'no-store' },
  );
}

export async function adminGetAudioItemById(id: string) {
  return apiRequest<AdminAudioItem>(`/api/admin/audio-items/${id}`, {
    cache: 'no-store',
  });
}

export async function adminCreateAudioItem(dto: CreateAudioItemDto) {
  return apiRequest<AdminAudioItem>('/api/admin/audio-items', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateAudioItem(id: string, dto: UpdateAudioItemDto) {
  return apiRequest<AdminAudioItem>(`/api/admin/audio-items/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminPublishAudioItem(id: string) {
  return apiRequest<AdminAudioItem>(`/api/admin/audio-items/${id}/publish`, {
    method: 'POST',
  });
}

export async function adminUnpublishAudioItem(id: string) {
  return apiRequest<AdminAudioItem>(`/api/admin/audio-items/${id}/unpublish`, {
    method: 'POST',
  });
}

export async function adminArchiveAudioItem(id: string) {
  return apiRequest<AdminAudioItem>(`/api/admin/audio-items/${id}/archive`, {
    method: 'POST',
  });
}

export async function adminDeleteAudioItem(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/audio-items/${id}`, {
    method: 'DELETE',
  });
}

// ------------------------------------------
// Ingestion & File Uploads
// ------------------------------------------

export async function adminUploadAudioFile(file: File) {
  const formData = new FormData();
  formData.append('file', file);

  return apiRequest<any>('/api/admin/upload/audio', {
    method: 'POST',
    body: formData,
  });
}

export async function adminUploadImageFile(file: File) {
  const formData = new FormData();
  formData.append('file', file);

  return apiRequest<{ url: string; filename: string }>('/api/admin/upload/image', {
    method: 'POST',
    body: formData,
  });
}

export async function adminValidateExternalUrl(url: string) {
  return apiRequest<any>('/api/admin/ingest/validate-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export async function adminRecheckSource(sourceId: string) {
  return apiRequest<any>(`/api/admin/sources/${sourceId}/recheck`, {
    method: 'POST',
  });
}

// ------------------------------------------
// Image Asset Management
// ------------------------------------------

export async function adminListImages() {
  return apiRequest<UploadedImageInfo[]>('/api/admin/images', {
    method: 'GET',
  });
}

export async function adminDeleteImage(filename: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/images/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
  });
}

// ------------------------------------------
// Browse Sections
// ------------------------------------------

export async function adminGetBrowseSections() {
  return apiRequest<BrowseSection[]>('/api/admin/browse-sections', {
    method: 'GET',
  });
}

export async function adminGetBrowseSection(id: string) {
  return apiRequest<BrowseSection>(`/api/admin/browse-sections/${id}`, {
    method: 'GET',
  });
}

export async function adminCreateBrowseSection(dto: CreateBrowseSectionDto) {
  return apiRequest<BrowseSection>('/api/admin/browse-sections', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateBrowseSection(
  id: string,
  dto: UpdateBrowseSectionDto,
) {
  return apiRequest<BrowseSection>(`/api/admin/browse-sections/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminDeleteBrowseSection(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/admin/browse-sections/${id}`, {
    method: 'DELETE',
  });
}

export async function adminReorderBrowseSections(
  items: { id: string; displayOrder: number }[],
) {
  return apiRequest<BrowseSection[]>('/api/admin/browse-sections/reorder', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

// ------------------------------------------
// Radio Stations Administration
// ------------------------------------------

export async function adminGetRadioStations(params?: {
  status?: string;
  country?: string;
  q?: string;
}) {
  const qry = new URLSearchParams();
  if (params?.status) qry.set('status', params.status);
  if (params?.country) qry.set('country', params.country);
  if (params?.q) qry.set('q', params.q);
  const qs = qry.toString();

  return apiRequest<AdminRadioStation[]>(
    `/api/admin/radio-stations${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
  );
}

export async function adminGetRadioStation(id: string) {
  return apiRequest<AdminRadioStation>(`/api/admin/radio-stations/${id}`, {
    method: 'GET',
  });
}

export async function adminCreateRadioStation(dto: CreateRadioStationDto) {
  return apiRequest<AdminRadioStation>('/api/admin/radio-stations', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function adminUpdateRadioStation(
  id: string,
  dto: UpdateRadioStationDto,
) {
  return apiRequest<AdminRadioStation>(`/api/admin/radio-stations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export async function adminTestStationSource(
  id: string,
  streamUrlOverride?: string,
) {
  return apiRequest<TestRadioSourceResult>(
    `/api/admin/radio-stations/${id}/test-source`,
    {
      method: 'POST',
      body: JSON.stringify({ streamUrl: streamUrlOverride }),
    },
  );
}

export async function adminTestStationSourceUrl(streamUrl: string) {
  return apiRequest<TestRadioSourceResult>(
    '/api/admin/radio-stations/test-source-url',
    {
      method: 'POST',
      body: JSON.stringify({ streamUrl }),
    },
  );
}

export async function adminPublishRadioStation(id: string) {
  return apiRequest<AdminRadioStation>(
    `/api/admin/radio-stations/${id}/publish`,
    {
      method: 'POST',
    },
  );
}

export async function adminUnpublishRadioStation(id: string) {
  return apiRequest<AdminRadioStation>(
    `/api/admin/radio-stations/${id}/unpublish`,
    {
      method: 'POST',
    },
  );
}

export async function adminArchiveRadioStation(id: string) {
  return apiRequest<AdminRadioStation>(
    `/api/admin/radio-stations/${id}/archive`,
    {
      method: 'POST',
    },
  );
}

export async function adminDeleteRadioStation(id: string) {
  return apiRequest<{ deleted: boolean }>(
    `/api/admin/radio-stations/${id}`,
    {
      method: 'DELETE',
    },
  );
}

