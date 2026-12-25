import { apiOrigin } from './api-origin';
import type { AudioSeries, AudioSeriesDetails } from '@muslim-cave/types';

export interface FetchSeriesListResult {
  data: AudioSeries[];
  error: string | null;
}

export interface FetchSeriesDetailsResult {
  data: AudioSeriesDetails | null;
  error: string | null;
}

const baseUrl = apiOrigin;

export async function getSeriesList(
  options?: { cache?: RequestCache; next?: { revalidate?: number } },
): Promise<FetchSeriesListResult> {
  const url = `${baseUrl}/api/series`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: options?.cache ?? 'no-store',
      next: options?.next,
    });

    if (!res.ok) {
      return {
        data: [],
        error: `Series service returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as AudioSeries[];
    return { data, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to connect to series service';
    return { data: [], error: message };
  }
}

export async function getSeriesBySlug(
  slug: string,
  options?: { cache?: RequestCache; next?: { revalidate?: number } },
): Promise<FetchSeriesDetailsResult> {
  const url = `${baseUrl}/api/series/${encodeURIComponent(slug)}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: options?.cache ?? 'no-store',
      next: options?.next,
    });

    if (res.status === 404) {
      return { data: null, error: 'Series not found' };
    }

    if (!res.ok) {
      return {
        data: null,
        error: `Series service returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as AudioSeriesDetails;
    return { data, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to connect to series service';
    return { data: null, error: message };
  }
}
