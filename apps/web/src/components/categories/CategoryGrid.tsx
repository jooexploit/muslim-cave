'use client';

import { useState } from 'react';
import type { Category } from '@muslim-cave/types';
import { getCategories } from '@/services/categories';
import { CategoryCard, CategorySkeletonCard } from './CategoryCard';

export interface CategoryGridProps {
  initialCategories?: Category[];
  initialError?: string | null;
}

export function CategoryGrid({
  initialCategories = [],
  initialError = null,
}: CategoryGridProps) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleRetry = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await getCategories({ cache: 'no-store' });
      if (result.error) {
        setError(result.error);
      } else {
        setCategories(result.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to catalog service');
    } finally {
      setIsLoading(false);
    }
  };

  // State 1: Loading State (Pulsing dark skeleton placeholders)
  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading audio categories"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
      >
        {Array.from({ length: 6 }).map((_, index) => (
          <CategorySkeletonCard key={`skeleton-${index}`} />
        ))}
      </div>
    );
  }

  // State 2: Error State (Graceful degradation with retry)
  if (error) {
    return (
      <div
        role="alert"
        className="w-full max-w-xl mx-auto bg-surface border border-border-subtle rounded-lg p-8 text-center shadow-heavy"
      >
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-elevated text-status-warning mb-3">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <h3 className="text-base font-bold text-white mb-1">
          Catalog Service Unavailable
        </h3>

        <p className="text-xs text-foreground-secondary max-w-md mx-auto leading-relaxed mb-4">
          Unable to synchronize audio categories from the backend service ({error}).
          The platform remains operational in baseline mode.
        </p>

        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover text-white border border-border hover:border-white text-xs font-bold uppercase tracking-button transition-all duration-200 active:scale-95"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
          </svg>
          Retry Connection
        </button>
      </div>
    );
  }

  // State 3: Empty State (No categories returned yet)
  if (categories.length === 0) {
    return (
      <div className="w-full max-w-xl mx-auto bg-surface border border-border-subtle rounded-lg p-10 text-center shadow-medium">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-elevated text-foreground-muted mb-4">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
            <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
          </svg>
        </div>

        <h3 className="text-base font-bold text-white mb-1">
          No audio categories available yet
        </h3>

        <p className="text-xs text-foreground-secondary max-w-sm mx-auto leading-relaxed mb-5">
          Configured audio streams and categories will automatically appear here
          once published in the catalog taxonomy.
        </p>

        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-highlight text-foreground-secondary hover:text-white border border-border-subtle text-xs font-semibold tracking-wide transition-colors"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
          </svg>
          Check for Categories
        </button>
      </div>
    );
  }

  // State 4: Success State (Dynamic responsive category cards)
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {categories.map((category) => (
        <CategoryCard key={category.id} category={category} />
      ))}
    </div>
  );
}
