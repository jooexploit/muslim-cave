'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Image from 'next/image';
import type { Category } from '@muslim-cave/types';
import { IslamicMedallion, type MedallionPalette } from './IslamicMedallion';

export interface CategoryArtworkProps {
  category: Category;
  aspectRatio?: 'wide' | 'square';
  className?: string;
  priority?: boolean;
}

const CATEGORY_PALETTES: Record<string, MedallionPalette> = {
  'quran-recitations': 'emerald',
  'islamic-lectures': 'sapphire',
  'islamic-podcasts': 'amethyst', // or teal/cyan
  'quranic-series': 'bronze',
  'adhkar-duas': 'ruby',
  'ruqyah': 'amethyst',
  'islamic-nasheeds': 'sapphire',
  'islamic-radio': 'emerald',
};

/**
 * Maps known category slugs or objects to their dedicated curated artwork path.
 */
export function getCategoryArtworkPath(categoryOrSlug: Category | string): string {
  if (typeof categoryOrSlug === 'object' && categoryOrSlug.coverImageUrl) return cover(categoryOrSlug.coverImageUrl);
  const slug = typeof categoryOrSlug === 'string' ? categoryOrSlug : categoryOrSlug.slug;
  const path = cover('/artwork/categories/' + slug + '.svg');
  return path.endsWith('.svg') ? '/artwork/listening/dusk.webp' : path;
}

/**
 * Category Artwork Component
 * Renders high-fidelity genre card with gradient, iconography, and dual-script presentation.
 */
export function CategoryArtwork({
  category,
  aspectRatio = 'wide',
  className = '',
  priority = false,
}: CategoryArtworkProps) {
  const [hasError, setHasError] = useState(false);

  const artworkPath = getCategoryArtworkPath(category);
  const palette: MedallionPalette =
    CATEGORY_PALETTES[category.slug] || 'emerald';

  const isWide = aspectRatio === 'wide';

  return (
    <div
      className={`relative w-full overflow-hidden bg-surface-elevated border border-border-subtle rounded-xl shadow-medium group-hover:shadow-heavy transition-all duration-300 ${
        isWide ? 'aspect-[16/10]' : 'aspect-square'
      } ${className}`}
      aria-hidden="true"
    >
      {!hasError ? (
        <Image
          src={artworkPath}
          alt={category.name}
          fill
          priority={priority}
          unoptimized
          onError={() => setHasError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <IslamicMedallion
          title={category.name}
          arabicTitle={category.nameAr ?? undefined}
          number={category.displayOrder}
          palette={palette}
          aspectRatio={aspectRatio}
          variant="composite"
          className="w-full h-full object-cover"
        />
      )}

      {/* Subtle Inset Highlight Rim */}
      <div className="absolute inset-0 pointer-events-none rounded-[inherit] ring-1 ring-inset ring-white/10" />
    </div>
  );
}
