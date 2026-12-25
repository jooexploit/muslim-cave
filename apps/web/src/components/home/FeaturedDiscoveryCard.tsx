'use client';

import React from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { BidiText } from '@/components/common/BidiText';
import { FavoriteHeartButton } from '@/components/common/FavoriteHeartButton';

export interface FeaturedDiscoveryCardProps {
  featuredTrack: PublicAudioItem | null;
  allTracks?: PublicAudioItem[];
}

export function FeaturedDiscoveryCard({ featuredTrack, allTracks = [] }: FeaturedDiscoveryCardProps) {
  const { playTrack, currentTrack, isPlaying, togglePlayPause } = useAudioPlayer();
  const { isFavorite } = useLibrary();

  if (!featuredTrack) return null;

  const isCurrentActive = currentTrack?.id === featuredTrack.id;
  const isCurrentPlaying = isCurrentActive && isPlaying;

  const handlePlay = () => {
    if (isCurrentActive) {
      togglePlayPause();
    } else {
      playTrack(featuredTrack, allTracks.length > 0 ? allTracks : [featuredTrack]);
    }
  };

  return (
    <section aria-label="Featured Editorial Discovery" className="w-full select-none">
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#1b2b21] via-[#161c18] to-[#121212] border border-brand-green/30 p-4 sm:p-6 shadow-heavy">
        {/* Subtle patterned overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(#1ed760_0.75px,transparent_0.75px)] [background-size:16px_16px] opacity-10 pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
          {/* Left: Artwork + Title & Description */}
          <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 flex-1">
            {/* Square 1:1 Artwork (64px on mobile, 84px on tablet/desktop) */}
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 min-w-[64px] min-h-[64px] rounded-xl overflow-hidden shadow-lg bg-surface-elevated flex-shrink-0 border border-white/10">
              <AudioArtwork track={featuredTrack} size="sm" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={handlePlay}
                aria-label={isCurrentPlaying ? 'Pause' : 'Play'}
                className="absolute inset-0 bg-black/40 hover:bg-black/20 flex items-center justify-center transition-colors group"
              >
                <div className="w-9 h-9 rounded-full bg-brand-green text-black flex items-center justify-center shadow-md active:scale-95 transition-transform">
                  {isCurrentPlaying ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </div>
              </button>
            </div>

            {/* Metadata */}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-brand-green/20 text-brand-green text-[10px] font-extrabold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse" />
                  Editorial Spotlight
                </span>
                {featuredTrack.rewayah && (
                  <span className="hidden sm:inline text-[10px] font-mono text-[#a3a3a3]">
                    {featuredTrack.rewayah}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white truncate leading-tight">
                  <BidiText>{featuredTrack.title}</BidiText>
                </h3>
                {featuredTrack.titleAr && (
                  <BidiText
                    dir="rtl"
                    lang="ar"
                    className="text-xs font-bold text-emerald-400 font-arabic truncate hidden sm:inline"
                  >
                    {featuredTrack.titleAr}
                  </BidiText>
                )}
              </div>

              <p className="text-xs text-[#a3a3a3] truncate">
                {featuredTrack.creator?.name ? (
                  <span>Reciter: <strong className="text-white font-medium">{featuredTrack.creator.name}</strong></span>
                ) : (
                  <span>Authenticated Islamic Recitation</span>
                )}
                {featuredTrack.series && (
                  <span className="hidden md:inline"> • {featuredTrack.series.title}</span>
                )}
              </p>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-end flex-shrink-0 pt-2 sm:pt-0 border-t border-white/5 sm:border-0">
            <FavoriteHeartButton track={featuredTrack} size="md" />

            <button
              type="button"
              onClick={handlePlay}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-brand-green hover:bg-brand-hover text-black text-xs font-extrabold tracking-wide uppercase transition-all duration-150 active:scale-95 shadow-md"
            >
              {isCurrentPlaying ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" />
                    <rect x="14" y="4" width="4" height="16" />
                  </svg>
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  <span>Listen Now</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
