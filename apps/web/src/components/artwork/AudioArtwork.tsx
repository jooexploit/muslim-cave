'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Image from 'next/image';
import type { PublicAudioItem } from '@muslim-cave/types';
import { IslamicMedallion, type MedallionPalette } from './IslamicMedallion';

export type ArtworkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero' | 'full';
export type ArtworkAspectRatio = 'square' | 'wide';

export interface AudioArtworkProps {
  track?: PublicAudioItem | null;
  coverImageUrl?: string | null;
  title?: string;
  size?: ArtworkSize;
  aspectRatio?: ArtworkAspectRatio;
  className?: string;
  priority?: boolean;
}

const SIZE_CONFIGS: Record<
  ArtworkSize,
  {
    containerSquare: string;
    containerWide: string;
    width: number;
    heightSquare: number;
    heightWide: number;
    rounded: string;
  }
> = {
  xs: {
    containerSquare: 'w-8 h-8 min-w-[32px] min-h-[32px]',
    containerWide: 'w-14 h-8 min-w-[56px] min-h-[32px]',
    width: 36,
    heightSquare: 36,
    heightWide: 20,
    rounded: 'rounded',
  },
  sm: {
    containerSquare: 'w-10 h-10 min-w-[40px] min-h-[40px] sm:w-11 sm:h-11 sm:min-w-[44px]',
    containerWide: 'w-16 h-9 min-w-[64px] min-h-[36px]',
    width: 48,
    heightSquare: 48,
    heightWide: 27,
    rounded: 'rounded-md',
  },
  md: {
    containerSquare: 'w-14 h-14 min-w-[56px] min-h-[56px] sm:w-16 sm:h-16 sm:min-w-[64px]',
    containerWide: 'w-24 h-14 min-w-[96px] min-h-[56px]',
    width: 96,
    heightSquare: 96,
    heightWide: 56,
    rounded: 'rounded-lg',
  },
  lg: {
    containerSquare: 'w-20 h-20 min-w-[80px] min-h-[80px] sm:w-24 sm:h-24 sm:min-w-[96px]',
    containerWide: 'w-36 h-20 min-w-[144px] min-h-[80px] sm:w-44 sm:h-24 sm:min-w-[176px]',
    width: 144,
    heightSquare: 144,
    heightWide: 80,
    rounded: 'rounded-xl',
  },
  xl: {
    containerSquare: 'w-36 h-36 min-w-[144px] min-h-[144px] sm:w-48 sm:h-48 sm:min-w-[192px]',
    containerWide: 'w-64 h-36 min-w-[256px] min-h-[144px] sm:w-80 sm:h-44 sm:min-w-[320px]',
    width: 256,
    heightSquare: 256,
    heightWide: 144,
    rounded: 'rounded-2xl',
  },
  hero: {
    containerSquare: 'w-64 h-64 min-w-[256px] min-h-[256px] sm:w-80 sm:h-80 sm:min-w-[320px] md:w-96 md:h-96 md:min-w-[384px]',
    containerWide: 'w-full max-w-2xl h-48 sm:h-64 md:h-80',
    width: 512,
    heightSquare: 512,
    heightWide: 288,
    rounded: 'rounded-2xl',
  },
  full: {
    containerSquare: 'w-full h-full min-w-full min-h-full',
    containerWide: 'w-full h-full min-w-full min-h-full',
    width: 400,
    heightSquare: 400,
    heightWide: 225,
    rounded: 'rounded-inherit',
  },
};


/**
 * Reusable Audio Artwork Component
 * Accepts PublicAudioItem or coverImageUrl/title, renders next/image with resilient fallback
 * to IslamicMedallion on error or null.
 * Never broken, never blank.
 */
export function AudioArtwork({
  track,
  coverImageUrl,
  title,
  size = 'md',
  aspectRatio = 'square',
  className = '',
  priority = false,
}: AudioArtworkProps) {
  const [hasError, setHasError] = useState(false);
  const cfg = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const isWide = aspectRatio === 'wide';

  const rawUrl = coverImageUrl ?? track?.coverImageUrl ?? null;
  const imageUrl = rawUrl ? cover(rawUrl) : track?.surahNumber
    ? '/artwork/listening/' + ['dusk', 'quran-recitations', 'quranic-series', 'ruqyah'][track.surahNumber % 4] + '.webp' : null;
  const displayTitle = title ?? track?.title ?? 'Audio';
  const displayTitleAr = track?.titleAr ?? undefined;

  // Determine appropriate procedural medallion palette
  const palette: MedallionPalette =
    track?.surahNumber !== undefined && track?.surahNumber !== null
      ? track.surahNumber === 1
        ? 'emerald'
        : track.surahNumber === 112
        ? 'gold'
        : track.surahNumber === 113
        ? 'sapphire'
        : 'amethyst'
      : 'emerald';

  const containerDimension = isWide ? cfg.containerWide : cfg.containerSquare;
  const imageWidth = cfg.width;
  const imageHeight = isWide ? cfg.heightWide : cfg.heightSquare;

  return (
    <div
      className={`relative overflow-hidden flex-shrink-0 bg-surface-elevated border border-border-subtle shadow-medium transition-transform group-hover:scale-[1.02] ${cfg.rounded} ${containerDimension} ${className}`}
      aria-hidden="true"
    >
      {imageUrl && !hasError ? (
        <Image
          src={imageUrl}
          alt={displayTitle}
          width={imageWidth}
          height={imageHeight}
          priority={priority}
          unoptimized
          onError={() => setHasError(true)}
          className="w-full h-full object-cover transition-opacity duration-300"
        />
      ) : (
        <IslamicMedallion
          title={size !== 'xs' && size !== 'sm' ? displayTitle : undefined}
          arabicTitle={displayTitleAr}
          number={track?.surahNumber ?? track?.episodeNumber ?? undefined}
          palette={palette}
          aspectRatio={aspectRatio}
          showEqualizer={size !== 'xs' && size !== 'sm'}
          className="w-full h-full object-cover"
        />
      )}

      {/* Subtle Inset Vignette Ring */}
      <div className="absolute inset-0 pointer-events-none rounded-[inherit] ring-1 ring-inset ring-white/10" />
    </div>
  );
}
