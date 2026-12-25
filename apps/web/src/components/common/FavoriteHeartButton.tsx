'use client';

import React, { useState, useContext } from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useLibrary } from '@/contexts/LibraryContext';

export interface FavoriteHeartButtonProps {
  track: PublicAudioItem;
  /**
   * Button size preset:
   * - 'sm': 32x32px touch target with 16x16 icon
   * - 'md': 40x40px touch target with 20x20 icon
   * - 'lg': 44x44px touch target with 22x22 icon (recommended for primary/mobile)
   */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Additional CSS classes.
   */
  className?: string;
  /**
   * Optional callback when favorite state toggles.
   */
  onToggle?: (isFavorited: boolean) => void;
}

const sizeMap = {
  sm: {
    btn: 'w-8 h-8 min-w-[32px] min-h-[32px]',
    icon: 16,
  },
  md: {
    btn: 'w-10 h-10 min-w-[40px] min-h-[40px]',
    icon: 20,
  },
  lg: {
    btn: 'w-11 h-11 min-w-[44px] min-h-[44px]',
    icon: 22,
  },
};

/**
 * FavoriteHeartButton
 * Emil Kowalski-inspired interactive Favorite button featuring:
 * 1. Subtle GPU-composited scale spring pop (`mc-heart-pop`) when liked.
 * 2. Instant tactile feedback on press (`active:scale-[0.92]`).
 * 3. Strict prefers-reduced-motion compliance (instant color change, no scale pop).
 * 4. Full keyboard and screen reader accessibility (`aria-pressed`, descriptive label).
 */
export function FavoriteHeartButton({
  track,
  size = 'md',
  className = '',
  onToggle,
}: FavoriteHeartButtonProps) {
  let library: ReturnType<typeof useLibrary> | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    library = useLibrary();
  } catch {
    library = null;
  }

  // Fallback local state if LibraryProvider is not mounted
  const [localFavorited, setLocalFavorited] = useState<boolean>(false);
  const [isPopping, setIsPopping] = useState<boolean>(false);

  const isFavorited = library ? library.isFavorite(track.id) : localFavorited;

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();

    const willBeFavorited = !isFavorited;

    if (library) {
      library.toggleFavorite(track);
    } else {
      setLocalFavorited(willBeFavorited);
    }

    if (willBeFavorited) {
      // Trigger spring pop animation
      setIsPopping(true);
      setTimeout(() => {
        setIsPopping(false);
      }, 350);
    }

    onToggle?.(willBeFavorited);
  };

  const { btn: btnSizeClass, icon: iconSize } = sizeMap[size] || sizeMap.md;

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        isFavorited
          ? `Remove ${track.title} from favorites`
          : `Save ${track.title} to your library`
      }
      aria-pressed={isFavorited}
      title={isFavorited ? 'Remove from favorites' : 'Save to library'}
      className={`rounded-full flex items-center justify-center transition-colors duration-150 active:scale-[0.92] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${btnSizeClass} ${
        isFavorited
          ? 'text-brand-green hover:text-brand-hover'
          : 'text-foreground-muted hover:text-white'
      } ${className}`}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill={isFavorited ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`transition-transform ${isPopping ? 'mc-heart-pop' : ''}`}
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
    </button>
  );
}
