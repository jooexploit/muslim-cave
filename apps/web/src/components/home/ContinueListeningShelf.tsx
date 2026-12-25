'use client';

import React from 'react';
import Link from 'next/link';
import { useLibrary } from '@/contexts/LibraryContext';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { BidiText } from '@/components/common/BidiText';

export function ContinueListeningShelf() {
  const { isLoaded, getContinueListening } = useLibrary();
  const { currentTrack, isPlaying, playTrack, seek } = useAudioPlayer();

  if (!isLoaded) return null;

  const items = getContinueListening();
  if (items.length === 0) return null;

  const handleResume = (track: typeof items[0]['track'], progress: number) => {
    playTrack(track);
    setTimeout(() => {
      seek(progress);
    }, 150);
  };

  return (
    <section aria-labelledby="continue-listening-heading" className="space-y-3 select-none">
      {/* Shelf Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-brand-green" />
          <h2
            id="continue-listening-heading"
            className="text-base sm:text-lg font-bold text-white tracking-tight"
          >
            Continue Listening
          </h2>
        </div>
        <Link
          href="/library?tab=history"
          className="text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors"
        >
          History →
        </Link>
      </div>

      {/* ============================================================== */}
      {/* 1. MOBILE SPOTIFY-STYLE 2-COLUMN COMPACT TILES (< sm)          */}
      {/* Takes ~100px total height for 4 items, zero vertical clutter    */}
      {/* ============================================================== */}
      <div className="sm:hidden grid grid-cols-2 gap-2">
        {items.slice(0, 4).map((item) => {
          const isCurrentlyPlaying =
            currentTrack?.id === item.track.id && isPlaying;
          const progressPercent =
            item.durationSeconds > 0
              ? Math.min(100, Math.max(0, (item.progressSeconds / item.durationSeconds) * 100))
              : 0;

          return (
            <button
              key={item.track.id}
              type="button"
              onClick={() => handleResume(item.track, item.progressSeconds)}
              className="group relative flex items-center gap-2.5 p-1.5 rounded-lg bg-[#181818] hover:bg-[#222222] border border-[#282828] active:scale-[0.97] transition-all text-left overflow-hidden h-14"
            >
              {/* Artwork */}
              <div className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-md overflow-hidden bg-[#242424] flex-shrink-0">
                <AudioArtwork track={item.track} size="sm" />
              </div>

              {/* Title & Status */}
              <div className="min-w-0 flex-1 pe-1">
                <p className="text-xs font-bold text-white truncate leading-tight group-hover:text-brand-green transition-colors">
                  <BidiText>{item.track.title}</BidiText>
                </p>
                <p className="text-[10px] text-[#a3a3a3] truncate mt-0.5">
                  {item.track.creator?.name || 'Recitation'}
                </p>
              </div>

              {/* Mini Playing Indicator or Pulse */}
              {isCurrentlyPlaying && (
                <div className="w-2 h-2 rounded-full bg-brand-green animate-ping me-1.5 flex-shrink-0" />
              )}

              {/* Subtle 2px bottom progress bar */}
              <div className="absolute bottom-0 inset-x-0 h-0.5 bg-[#282828]">
                <div
                  className="h-full bg-brand-green"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* 2. TABLET & DESKTOP 3-COLUMN CARDS (>= sm)                     */}
      {/* ============================================================== */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {items.slice(0, 6).map((item) => {
          const isCurrentlyPlaying =
            currentTrack?.id === item.track.id && isPlaying;
          const progressPercent =
            item.durationSeconds > 0
              ? Math.min(100, Math.max(0, (item.progressSeconds / item.durationSeconds) * 100))
              : 0;

          const remainingSeconds = Math.max(0, item.durationSeconds - item.progressSeconds);
          const remainingMins = Math.ceil(remainingSeconds / 60);

          return (
            <div
              key={item.track.id}
              className="group relative flex items-center justify-between gap-3 p-3 rounded-xl bg-surface hover:bg-surface-elevated border border-border-subtle hover:border-[#383838] transition-all duration-200 shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <AudioArtwork track={item.track} size="sm" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-white truncate leading-tight group-hover:text-brand-green transition-colors">
                    <BidiText>{item.track.title}</BidiText>
                  </h3>
                  <p className="text-xs text-foreground-secondary truncate mt-0.5">
                    {item.track.creator?.name || 'Islamic Recitation'}
                  </p>

                  {/* Progress bar & Remaining time */}
                  <div className="mt-2 space-y-1">
                    <div
                      dir="ltr"
                      className="h-1 w-full bg-surface-highlight rounded-full overflow-hidden"
                    >
                      <div
                        className="h-full bg-brand-green rounded-full"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-foreground-muted font-mono block">
                      {remainingMins > 0 ? `${remainingMins} min left` : 'Almost done'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Instant Resume Play Button */}
              <button
                type="button"
                onClick={() => handleResume(item.track, item.progressSeconds)}
                aria-label={`Resume listening to ${item.track.title}`}
                className="w-10 h-10 rounded-full bg-white group-hover:bg-brand-green text-black flex items-center justify-center transition-all duration-150 active:scale-95 shadow-md flex-shrink-0"
              >
                {isCurrentlyPlaying ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" />
                    <rect x="14" y="4" width="4" height="16" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
