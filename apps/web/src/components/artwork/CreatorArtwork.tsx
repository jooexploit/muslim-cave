'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Image from 'next/image';
import type { Creator } from '@muslim-cave/types';
import { IslamicMedallion, type MedallionPalette } from './IslamicMedallion';

export type CreatorArtworkSize = 'sm' | 'md' | 'lg' | 'xl';

export interface CreatorArtworkProps {
  creator: Creator;
  size?: CreatorArtworkSize;
  showBadge?: boolean;
  className?: string;
  priority?: boolean;
}

const CREATOR_SIZE_CONFIGS: Record<
  CreatorArtworkSize,
  {
    container: string;
    dim: number;
    badgeSize: string;
    badgeIcon: number;
  }
> = {
  sm: {
    container: 'w-10 h-10 min-w-[40px] min-h-[40px]',
    dim: 48,
    badgeSize: 'w-4 h-4 -bottom-0.5 -right-0.5',
    badgeIcon: 10,
  },
  md: {
    container: 'w-14 h-14 min-w-[56px] min-h-[56px] sm:w-16 sm:h-16 sm:min-w-[64px] sm:min-h-[64px]',
    dim: 72,
    badgeSize: 'w-5 h-5 bottom-0 right-0',
    badgeIcon: 12,
  },
  lg: {
    container: 'w-20 h-20 min-w-[80px] min-h-[80px] sm:w-24 sm:h-24 sm:min-w-[96px] sm:min-h-[96px]',
    dim: 112,
    badgeSize: 'w-6 h-6 bottom-0 right-0',
    badgeIcon: 14,
  },
  xl: {
    container: 'w-32 h-32 min-w-[128px] min-h-[128px] sm:w-44 sm:h-44 sm:min-w-[176px] sm:min-h-[176px]',
    dim: 192,
    badgeSize: 'w-8 h-8 bottom-1 right-1',
    badgeIcon: 18,
  },
};

/**
 * Resolves creator avatar SVG asset from avatarUrl or creator slug.
 */
function resolveCreatorAvatar(creator: Creator): string | null {
  if (creator.avatarUrl) {
    return creator.avatarUrl;
  }

  // Fallback map by slug
  if (creator.slug.includes('husary')) {
    return '/artwork/reciters/al-husary.svg';
  }
  if (creator.slug.includes('minshawi')) {
    return '/artwork/reciters/al-minshawi.svg';
  }

  return null;
}

/**
 * Creator Artwork Component
 * 1:1 circular portrait with calligraphic medallion fallback and verified role badge.
 */
export function CreatorArtwork({
  creator,
  size = 'md',
  showBadge = true,
  className = '',
  priority = false,
}: CreatorArtworkProps) {
  const [hasError, setHasError] = useState(false);
  const cfg = CREATOR_SIZE_CONFIGS[size];

  const avatarUrl = resolveCreatorAvatar(creator);

  // Reciter = emerald, Scholar = gold
  const isReciter = creator.roles.includes('RECITER');
  const palette: MedallionPalette = isReciter ? 'emerald' : 'gold';

  return (
    <div className={`relative flex-shrink-0 inline-block ${className}`}>
      {/* 1:1 Circular Portrait Container */}
      <div
        className={`relative overflow-hidden rounded-full bg-surface-elevated border-2 border-border-subtle group-hover:border-brand-green/70 transition-all duration-200 shadow-md ${cfg.container}`}
      >
        {avatarUrl && !hasError ? (
          <Image
            src={cover(avatarUrl)}
            alt={creator.name}
            width={cfg.dim}
            height={cfg.dim}
            priority={priority}
            unoptimized
            onError={() => setHasError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <IslamicMedallion
            title={size !== 'sm' ? creator.name : undefined}
            arabicTitle={creator.nameAr ?? undefined}
            palette={palette}
            variant="composite"
            showEqualizer={false}
            className="w-full h-full object-cover"
          />
        )}

        {/* Circular glass ring */}
        <div className="absolute inset-0 pointer-events-none rounded-full ring-1 ring-inset ring-white/10" />
      </div>

      {/* Verified Role Badge (Emerald checkmark for verified voices) */}
      {showBadge && (
        <div
          className={`absolute rounded-full bg-brand-green text-black flex items-center justify-center shadow-heavy border-2 border-background-base ${cfg.badgeSize}`}
          title="Verified Reciter / Scholar"
          aria-label="Verified"
        >
          <svg
            width={cfg.badgeIcon}
            height={cfg.badgeIcon}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
      )}
    </div>
  );
}
