import { apiOrigin } from './api-origin';
import type {
  PublicRadioStation,
  GetRadioStationsQuery,
} from '@muslim-cave/types';

export const API_BASE_URL =
  apiOrigin;

export interface FetchRadioStationsResult {
  data: PublicRadioStation[];
  error: string | null;
}

export interface FetchSingleRadioStationResult {
  data: PublicRadioStation | null;
  error: string | null;
}

export interface GetRadioStationsOptions {
  cache?: RequestCache;
  revalidate?: number;
}

/**
 * Fetches approved public Islamic radio stations from the Muslim Cave backend API.
 */
export async function getRadioStations(
  query: GetRadioStationsQuery = {},
  options: GetRadioStationsOptions = {},
): Promise<FetchRadioStationsResult> {
  const queryParams = new URLSearchParams();
  if (query.categorySlug) queryParams.set('categorySlug', query.categorySlug);
  if (query.q) queryParams.set('q', query.q);
  if (query.country) queryParams.set('country', query.country);
  if (query.stationType) queryParams.set('stationType', query.stationType);

  const qs = queryParams.toString();
  const url = `${API_BASE_URL}/api/radio-stations${qs ? `?${qs}` : ''}`;

  try {
    const fetchOptions: RequestInit = {
      headers: {
        Accept: 'application/json',
      },
    };

    if (options.cache) {
      fetchOptions.cache = options.cache;
    } else if (typeof options.revalidate === 'number') {
      fetchOptions.next = { revalidate: options.revalidate };
    } else {
      // Revalidate every 15 seconds for real-time station availability
      fetchOptions.next = { revalidate: 15 };
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      return {
        data: [],
        error: `Failed to load radio stations (HTTP ${response.status}: ${response.statusText || 'Error'})`,
      };
    }

    const data: PublicRadioStation[] = await response.json();
    return { data, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown network failure';
    return {
      data: [],
      error: `Network error connecting to radio service: ${message}`,
    };
  }
}

/**
 * Fetches a single public radio station by slug.
 */
export async function getRadioStationBySlug(
  slug: string,
  options: GetRadioStationsOptions = {},
): Promise<FetchSingleRadioStationResult> {
  const url = `${API_BASE_URL}/api/radio-stations/${encodeURIComponent(slug)}`;

  try {
    const fetchOptions: RequestInit = {
      headers: {
        Accept: 'application/json',
      },
    };

    if (options.cache) {
      fetchOptions.cache = options.cache;
    } else if (typeof options.revalidate === 'number') {
      fetchOptions.next = { revalidate: options.revalidate };
    } else {
      fetchOptions.next = { revalidate: 15 };
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      return {
        data: null,
        error: `Station not found (HTTP ${response.status})`,
      };
    }

    const data: PublicRadioStation = await response.json();
    return { data, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network failure';
    return {
      data: null,
      error: `Network error: ${message}`,
    };
  }
}
