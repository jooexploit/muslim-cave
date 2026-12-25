import { apiOrigin } from './api-origin';
import type { Creator, CreatorDetails } from '@muslim-cave/types';

export interface FetchCreatorsResult {
  data: Creator[];
  error: string | null;
}

export interface FetchCreatorDetailsResult {
  data: CreatorDetails | null;
  error: string | null;
}

const baseUrl = apiOrigin;

export async function getCreators(
  options?: { cache?: RequestCache; next?: { revalidate?: number } },
): Promise<FetchCreatorsResult> {
  const url = `${baseUrl}/api/creators`;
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
        error: `Creators service returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as Creator[];
    return { data, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to connect to creators service';
    return { data: [], error: message };
  }
}

export async function getCreatorBySlug(
  slug: string,
  options?: { cache?: RequestCache; next?: { revalidate?: number } },
): Promise<FetchCreatorDetailsResult> {
  const url = `${baseUrl}/api/creators/${encodeURIComponent(slug)}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: options?.cache ?? 'no-store',
      next: options?.next,
    });

    if (res.status === 404) {
      return { data: null, error: 'Creator not found' };
    }

    if (!res.ok) {
      return {
        data: null,
        error: `Creator profile service returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as CreatorDetails;
    return { data, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to connect to creator service';
    return { data: null, error: message };
  }
}
