'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Image from 'next/image';
import type { PublicRadioStation } from '@muslim-cave/types';
import { IslamicMedallion } from './IslamicMedallion';
import type { ArtworkSize, ArtworkAspectRatio } from './AudioArtwork';

export interface RadioArtworkProps {
  station?: PublicRadioStation | null;
  coverImageUrl?: string | null;
  name?: string;
  nameAr?: string;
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
    containerSquare: 'w-32 h-32 min-w-[128px] min-h-[128px] sm:w-40 sm:h-40 sm:min-w-[160px]',
    containerWide: 'w-48 h-28 min-w-[192px] sm:w-56 sm:h-32 sm:min-w-[224px]',
    width: 220,
    heightSquare: 220,
    heightWide: 128,
    rounded: 'rounded-2xl',
  },
  hero: {
    containerSquare: 'w-48 h-48 sm:w-56 sm:h-56 md:w-64 md:h-64',
    containerWide: 'w-full aspect-[16/9] max-h-72',
    width: 320,
    heightSquare: 320,
    heightWide: 180,
    rounded: 'rounded-2xl',
  },
  full: {
    containerSquare: 'w-full aspect-square',
    containerWide: 'w-full aspect-[16/9]',
    width: 400,
    heightSquare: 400,
    heightWide: 225,
    rounded: 'rounded-2xl',
  },
};

export function RadioArtwork({
  station,
  coverImageUrl,
  name,
  nameAr,
  size = 'md',
  aspectRatio = 'square',
  className = '',
  priority = false,
}: RadioArtworkProps) {
  const [imageError, setImageError] = useState(false);

  const fallbackArtworkUrl =
    station?.slug === 'holy-quran-radio-cairo'
      ? '/artwork/radio/cairo-quran-radio.svg'
      : null;
  const finalUrl = coverImageUrl || station?.coverImageUrl || fallbackArtworkUrl;
  const finalName = name || station?.name || 'Islamic Radio';
  const finalNameAr = nameAr || station?.nameAr || 'راديو مباشر';

  const cfg = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const containerClass = aspectRatio === 'wide' ? cfg.containerWide : cfg.containerSquare;

  return (
    <div
      className={`relative overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/10 ${cfg.rounded} ${containerClass} ${className}`}
    >
      {finalUrl && !imageError ? (
        <Image
          src={cover(finalUrl)}
          alt={finalName}
          width={cfg.width}
          height={aspectRatio === 'wide' ? cfg.heightWide : cfg.heightSquare}
          priority={priority}
          unoptimized
          onError={() => setImageError(true)}
          className="w-full h-full object-cover transition-opacity duration-300"
        />
      ) : (
        <IslamicMedallion
          title={finalName}
          arabicTitle={finalNameAr}
          subtitle={station?.broadcasterName || 'Live Radio'}
          palette="emerald"
          variant="star"
          aspectRatio={aspectRatio}
          showEqualizer={true}
        />
      )}
    </div>
  );
}
