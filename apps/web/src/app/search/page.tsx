import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface SearchPageProps {
  searchParams?: Promise<{ q?: string }> | { q?: string };
}

/**
 * Backward compatibility redirect from old standalone /search to unified /explore.
 * Preserves the search query 'q' when present.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const resolved = searchParams ? await searchParams : {};
  const query = resolved?.q ? `?q=${encodeURIComponent(resolved.q)}` : '';
  redirect(`/explore${query}`);
}
