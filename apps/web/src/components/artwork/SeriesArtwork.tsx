'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Image from 'next/image';
import type { AudioSeries } from '@muslim-cave/types';
import { IslamicMedallion } from './IslamicMedallion';

export interface SeriesArtworkProps {
  series: AudioSeries;
  aspectRatio?: 'wide' | 'square';
  className?: string;
  priority?: boolean;
}

function resolveSeriesCover(series: AudioSeries): string | null {
  if (series.coverImageUrl) {
    return series.coverImageUrl;
  }
  if (series.slug.includes('murattal') || series.slug.includes('hafs')) {
    return '/artwork/series/murattal-hafs.svg';
  }
  return null;
}

export function SeriesArtwork({
  series,
  aspectRatio = 'wide',
  className = '',
  priority = false,
}: SeriesArtworkProps) {
  const [hasError, setHasError] = useState(false);
  const coverUrl = resolveSeriesCover(series);
  const isWide = aspectRatio === 'wide';

  return (
    <div
      className={`relative w-full overflow-hidden bg-surface-elevated border border-border-subtle rounded-xl shadow-medium group-hover:shadow-heavy transition-all duration-300 ${
        isWide ? 'aspect-[16/9]' : 'aspect-square'
      } ${className}`}
      aria-hidden="true"
    >
      {coverUrl && !hasError ? (
        <Image
          src={cover(coverUrl)}
          alt={series.title}
          fill
          priority={priority}
          unoptimized
          onError={() => setHasError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <IslamicMedallion
          title={series.title}
          arabicTitle={series.titleAr ?? undefined}
          subtitle={series.itemsCount ? `${series.itemsCount} Tracks` : undefined}
          palette="bronze"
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
