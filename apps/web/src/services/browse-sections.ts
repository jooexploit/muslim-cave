import { apiOrigin } from './api-origin';
import { ApiResponse, BrowseSection } from '@muslim-cave/types';

const API_BASE = apiOrigin;

export async function getBrowseSections(): Promise<{
  data: BrowseSection[];
  error: string | null;
}> {
  try {
    const res = await fetch(`${API_BASE}/api/browse-sections`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      return { data: [], error: `Failed to load browse sections: ${res.statusText}` };
    }
    const json: ApiResponse<BrowseSection[]> = await res.json();
    return { data: json.data || [], error: null };
  } catch (err) {
    return {
      data: [],
      error: err instanceof Error ? err.message : 'Network error loading browse sections',
    };
  }
}
