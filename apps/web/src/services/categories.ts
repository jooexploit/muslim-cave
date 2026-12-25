import { apiOrigin } from './api-origin';
import type { Category } from '@muslim-cave/types';

export const API_BASE_URL =
  apiOrigin;

export interface FetchCategoriesResult {
  data: Category[];
  error: string | null;
}

export interface GetCategoriesOptions {
  cache?: RequestCache;
  revalidate?: number;
}

/**
 * Fetches categories from the Muslim Cave backend API.
 * Sorts response items by displayOrder ascending.
 * Gracefully handles connectivity and HTTP failures.
 */
export async function getCategories(
  options: GetCategoriesOptions = {}
): Promise<FetchCategoriesResult> {
  const url = `${API_BASE_URL}/api/categories`;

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
      // Default: ISR revalidation every 30 seconds for optimal performance & freshness
      fetchOptions.next = { revalidate: 30 };
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      return {
        data: [],
        error: `Failed to load categories (HTTP ${response.status}: ${response.statusText || 'Error'})`,
      };
    }

    const json = await response.json();

    // Support both direct Category[] and ApiResponse<Category[]> formats
    const rawCategories: unknown = Array.isArray(json)
      ? json
      : json && typeof json === 'object' && 'data' in json && Array.isArray((json as { data: unknown }).data)
        ? (json as { data: unknown[] }).data
        : [];

    if (!Array.isArray(rawCategories)) {
      return {
        data: [],
        error: 'Invalid response format received from categories API',
      };
    }

    const categories: Category[] = (rawCategories as Category[]).sort(
      (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
    );

    return {
      data: categories,
      error: null,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Network error communicating with audio categories service';

    return {
      data: [],
      error: message,
    };
  }
}
