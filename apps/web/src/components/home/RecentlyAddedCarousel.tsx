'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { BidiText } from '@/components/common/BidiText';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';

export interface RecentlyAddedCarouselProps {
  tracks: PublicAudioItem[];
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function RecentlyAddedCarousel({ tracks }: RecentlyAddedCarouselProps) {
  const { currentTrack, isPlaying, playTrack } = useAudioPlayer();
  const { isFavorite, toggleFavorite } = useLibrary();
  const [playlistModalTrack, setPlaylistModalTrack] = useState<PublicAudioItem | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  if (!tracks || tracks.length === 0) return null;

  // Curate to top 6 tracks on home carousel to prevent bloat
  const displayTracks = tracks.slice(0, 6);

  const scrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -300, behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 300, behavior: 'smooth' });
    }
  };

  return (
    <section aria-labelledby="recently-added-heading" className="space-y-3 select-none">
      {/* Shelf Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="recently-added-heading"
            className="text-base sm:text-xl font-bold text-white tracking-tight"
          >
            Fresh Recitations
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/explore"
            className="text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors"
          >
            See All →
          </Link>

          {/* Desktop Arrow Buttons */}
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={scrollLeft}
              aria-label="Scroll left"
              className="w-7 h-7 rounded-full bg-[#1e1e1e] hover:bg-[#282828] text-[#a3a3a3] hover:text-white flex items-center justify-center transition-colors border border-[#282828]"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="rtl:rotate-180"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={scrollRight}
              aria-label="Scroll right"
              className="w-7 h-7 rounded-full bg-[#1e1e1e] hover:bg-[#282828] text-[#a3a3a3] hover:text-white flex items-center justify-center transition-colors border border-[#282828]"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="rtl:rotate-180"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Swipe Carousel with Snap & Peek */}
      <div
        ref={scrollContainerRef}
        className="flex gap-3 overflow-x-auto pb-2 pt-1 scroll-smooth snap-x snap-mandatory overscroll-x-contain touch-auto scrollbar-none focus:outline-none"
        tabIndex={0}
        aria-label="Recently added tracks carousel"
      >
        {displayTracks.map((track) => {
          const isCurrentlyPlaying =
            currentTrack?.id === track.id && isPlaying;
          const isFav = isFavorite(track.id);

          return (
            <div
              key={track.id}
              onClick={() => playTrack(track, displayTracks)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  playTrack(track, displayTracks);
                }
              }}
              className="group relative flex flex-col w-[138px] sm:w-44 flex-shrink-0 p-2.5 sm:p-3 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-[#383838] transition-all duration-200 snap-start cursor-pointer active:scale-[0.97]"
            >
              {/* 1:1 Square Artwork Container with Play Button */}
              <div className="relative aspect-square w-full rounded-lg overflow-hidden mb-2 bg-[#242424]">
                <AudioArtwork
                  track={track}
                  size="full"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {/* Floating Play Button */}
                <div
                  className={`absolute end-1.5 bottom-1.5 w-9 h-9 rounded-full bg-brand-green text-black flex items-center justify-center shadow-lg transition-all duration-200 ${
                    isCurrentlyPlaying
                      ? 'opacity-100 scale-100'
                      : 'opacity-0 sm:group-hover:opacity-100 group-hover:scale-100'
                  }`}
                >
                  {isCurrentlyPlaying ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </svg>
                  ) : (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="ml-0.5"
                    >
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </div>

                {/* Quick Favorite Icon on Top Right */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(track);
                  }}
                  aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                  className={`absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center transition-colors sm:opacity-0 sm:group-hover:opacity-100 ${
                    isFav ? 'text-brand-green opacity-100' : 'text-white'
                  }`}
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill={isFav ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              {/* Title & Metadata */}
              <div className="min-w-0 flex-1 space-y-0.5">
                {track.titleAr && (
                  <p dir="rtl" lang="ar" className="text-[11px] text-amber-200/90 font-arabic truncate">
                    {track.titleAr}
                  </p>
                )}
                <h3 className="text-xs font-bold text-white truncate leading-snug group-hover:text-brand-green transition-colors">
                  <BidiText>{track.title}</BidiText>
                </h3>
                <p className="text-[10px] text-[#a3a3a3] truncate">
                  {track.creator?.name || 'Islamic Audio'}
                </p>

                <div className="text-[9.5px] text-[#737373] font-mono pt-0.5">
                  {formatDuration(track.audioSource?.durationSeconds)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <AddToPlaylistModal
        track={playlistModalTrack}
        isOpen={!!playlistModalTrack}
        onClose={() => setPlaylistModalTrack(null)}
      />
    </section>
  );
}
