import { apiOrigin } from './api-origin';
import type {
  GetAudioItemsQuery,
  PaginatedResponse,
  PublicAudioItem,
} from '@muslim-cave/types';

export interface FetchAudioItemsResult {
  data: PaginatedResponse<PublicAudioItem> | null;
  error: string | null;
}

export async function getAudioItems(
  query: GetAudioItemsQuery = {},
  options?: { cache?: RequestCache; next?: { revalidate?: number } },
): Promise<FetchAudioItemsResult> {
  const baseUrl = apiOrigin;

  const searchParams = new URLSearchParams();
  if (query.categoryId) searchParams.set('categoryId', query.categoryId);
  if (query.creatorId) searchParams.set('creatorId', query.creatorId);
  if (query.seriesId) searchParams.set('seriesId', query.seriesId);
  if (query.surahNumber) searchParams.set('surahNumber', String(query.surahNumber));
  if (query.search) searchParams.set('search', query.search);
  if (query.q) searchParams.set('q', query.q);
  if (query.page) searchParams.set('page', String(query.page));
  if (query.limit) searchParams.set('limit', String(query.limit));

  const url = `${baseUrl}/api/audio-items${
    searchParams.toString() ? `?${searchParams.toString()}` : ''
  }`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      cache: options?.cache ?? 'no-store',
      next: options?.next,
    });

    if (!res.ok) {
      return {
        data: null,
        error: `Audio catalog service responded with status HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as PaginatedResponse<PublicAudioItem>;
    return { data, error: null };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Failed to connect to audio catalog service';
    return { data: null, error: message };
  }
}
