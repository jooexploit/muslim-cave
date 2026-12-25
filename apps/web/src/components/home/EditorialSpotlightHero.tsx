'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { BidiText, FavoriteHeartButton } from '@/components/common';
import { AudioArtwork } from '@/components/artwork';

export interface EditorialSpotlightHeroProps {
  featuredTrack: PublicAudioItem | null;
  allTracks?: PublicAudioItem[];
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function EditorialSpotlightHero({
  featuredTrack,
  allTracks = [],
}: EditorialSpotlightHeroProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause, addToQueue } =
    useAudioPlayer();
  const [queuedFeedback, setQueuedFeedback] = useState(false);

  const isCurrentActive = Boolean(
    featuredTrack && currentTrack?.id === featuredTrack.id,
  );
  const isCurrentPlaying = isCurrentActive && isPlaying;

  const handlePlayHero = () => {
    if (!featuredTrack) return;
    if (isCurrentActive) {
      togglePlayPause();
    } else {
      const queueList = allTracks.length > 0 ? allTracks : [featuredTrack];
      playTrack(featuredTrack, queueList);
    }
  };

  const handleAddToQueue = () => {
    if (!featuredTrack) return;
    addToQueue(featuredTrack);
    setQueuedFeedback(true);
    setTimeout(() => {
      setQueuedFeedback(false);
    }, 1800);
  };

  if (!featuredTrack) {
    return (
      <section
        aria-labelledby="hero-title"
        className="w-full bg-surface border border-surface-highlight rounded-2xl p-8 md:p-12 shadow-heavy relative overflow-hidden"
      >
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/20 text-xs font-bold uppercase tracking-widest">
            <span className="w-2 h-2 rounded-full bg-brand-green animate-pulse" />
            Audio-Only Sanctuary
          </div>
          <h1
            id="hero-title"
            className="text-3xl md:text-5xl font-black text-white tracking-tight leading-tight"
          >
            One place. Every meaningful Islamic listen.
          </h1>
          <p className="text-sm md:text-base text-foreground-secondary leading-relaxed">
            Distraction-free high-fidelity Quran recitations, timeless scholar series, and verified spiritual audio.
          </p>
        </div>
      </section>
    );
  }

  const durationFormatted = formatDuration(
    featuredTrack.audioSource?.durationSeconds,
  );
  const bitrate = featuredTrack.audioSource?.bitrateKbps
    ? `${featuredTrack.audioSource.bitrateKbps} kbps`
    : 'High Quality';

  return (
    <section
      aria-labelledby="spotlight-title"
      className="w-full bg-surface border border-surface-highlight rounded-2xl p-6 sm:p-10 md:p-12 shadow-heavy relative overflow-hidden transition-all min-h-[320px] flex flex-col justify-between"
    >
      {/* Subtle Atmospheric Gradient Glow (Spotify aesthetic) */}
      <div
        className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-brand-green/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="flex-1 space-y-6">
          {/* Top Badges */}
          <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/20 text-xs font-bold uppercase tracking-widest">
            <span className="w-2 h-2 rounded-full bg-brand-green animate-pulse" />
            Editorial Spotlight
          </span>
          {featuredTrack.rewayah && (
            <span className="px-2.5 py-1 rounded-full bg-surface-elevated text-foreground-secondary text-xs font-medium border border-border-subtle">
              {featuredTrack.rewayah}
            </span>
          )}
          {featuredTrack.recitationStyle && (
            <span className="px-2.5 py-1 rounded-full bg-surface-elevated text-foreground-secondary text-xs font-medium border border-border-subtle">
              {featuredTrack.recitationStyle}
            </span>
          )}
        </div>

        {/* Titles & Attribution */}
        <div className="space-y-2 max-w-3xl">
          <h1
            id="spotlight-title"
            className="text-2xl sm:text-4xl md:text-5xl font-black text-white tracking-tight leading-tight"
          >
            <BidiText>{featuredTrack.title}</BidiText>
          </h1>
          {featuredTrack.titleAr && (
            <BidiText
              dir="rtl"
              lang="ar"
              className="block text-xl sm:text-2xl md:text-3xl font-bold text-foreground-secondary font-arabic"
            >
              {featuredTrack.titleAr}
            </BidiText>
          )}

          {/* Reciter & Series Info */}
          <div className="flex items-center gap-3 pt-2 text-sm sm:text-base text-foreground-secondary flex-wrap">
            {featuredTrack.creator && (
              <div className="flex items-center gap-2">
                <span className="text-foreground-muted">Recited by:</span>
                <Link
                  href={`/creators/${featuredTrack.creator.slug}`}
                  className="font-bold text-brand-green hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green rounded"
                >
                  <BidiText>{featuredTrack.creator.name}</BidiText>
                </Link>
                {featuredTrack.creator.nameAr && (
                  <BidiText
                    dir="rtl"
                    lang="ar"
                    className="text-xs text-foreground-muted font-arabic hidden sm:inline"
                  >
                    ({featuredTrack.creator.nameAr})
                  </BidiText>
                )}
              </div>
            )}

            {featuredTrack.series && (
              <>
                <span className="text-foreground-muted">•</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-foreground-muted">Series:</span>
                  <Link
                    href={`/series/${featuredTrack.series.slug}`}
                    className="font-semibold text-white hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green rounded"
                  >
                    <BidiText>{featuredTrack.series.title}</BidiText>
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Technical Audio Metadata Strip */}
        <div className="flex items-center gap-4 text-xs font-mono text-foreground-muted pt-1">
          <span className="flex items-center gap-1.5">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{durationFormatted}</span>
          </span>
          <span>•</span>
          <span className="px-2 py-0.5 rounded bg-surface-elevated text-[11px] uppercase">
            {bitrate}
          </span>
          <span>•</span>
          <span>Verified Rights & Audio-Only Integrity</span>
        </div>

        {/* Interactive Hero Controls: One-Click Play + Queue Action */}
        <div className="flex items-center gap-3 pt-3 flex-wrap">
          {/* Primary One-Click Play Button */}
          <button
            type="button"
            onClick={handlePlayHero}
            aria-label={
              isCurrentPlaying
                ? `Pause ${featuredTrack.title}`
                : `Play ${featuredTrack.title}`
            }
            className="px-7 sm:px-8 py-3.5 min-h-[48px] rounded-full bg-brand-green hover:bg-[#1fdf64] text-black font-extrabold text-sm sm:text-base tracking-button uppercase transition-all duration-150 active:scale-[0.97] mc-button-press shadow-heavy flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base"
          >
            {isCurrentPlaying ? (
              <>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
                <span>Pause Recitation</span>
              </>
            ) : (
              <>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="ml-0.5"
                  aria-hidden="true"
                >
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
                <span>Play Now</span>
              </>
            )}
          </button>

          {/* Secondary +Queue Button */}
          <button
            type="button"
            onClick={handleAddToQueue}
            aria-label={`Add ${featuredTrack.title} to queue`}
            className="px-5 sm:px-6 py-3.5 min-h-[48px] rounded-full bg-surface-elevated hover:bg-surface-hover text-white border border-border hover:border-white font-bold text-xs sm:text-sm tracking-button uppercase transition-all duration-150 active:scale-[0.97] mc-button-press flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base"
          >
            {queuedFeedback ? (
              <>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-brand-green"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span className="text-brand-green">Enqueued</span>
              </>
            ) : (
              <>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Add to Queue</span>
              </>
            )}
          </button>

          {/* Favorite Heart Button with spring pop */}
          <FavoriteHeartButton
            track={featuredTrack}
            size="lg"
            className="bg-surface-elevated hover:bg-surface-hover border border-border hover:border-white shadow-md"
          />
        </div>
      </div>

      {/* Hero Track Artwork Showcase */}
      <div className="hidden sm:flex flex-shrink-0 self-center md:self-center items-center justify-center">
        <AudioArtwork
          track={featuredTrack}
          size="xl"
          priority={true}
          className="shadow-heavy ring-1 ring-border-subtle"
        />
      </div>
    </div>
  </section>
);
}
