'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import type { PublicAudioItem, PaginatedResponse } from '@muslim-cave/types';
import { getAudioItems } from '@/services/audio-items';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { BidiText, AudioArtwork, AudioEqualizer, FavoriteHeartButton, SaveOfflineButton, Pagination } from '@/components/common';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';

export interface AudioTrackListProps {
  initialData?: PaginatedResponse<PublicAudioItem> | null;
  initialError?: string | null;
  categoryId?: string;
  creatorId?: string;
  seriesId?: string;
  disableAutoFetch?: boolean;
  pageSize?: number;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioTrackList({
  initialData = null,
  initialError = null,
  categoryId,
  creatorId,
  seriesId,
  disableAutoFetch = false,
  pageSize = 20,
}: AudioTrackListProps) {
  const { currentTrack, isPlaying, playTrack, addToQueue } = useAudioPlayer();
  const [data, setData] = useState<PaginatedResponse<PublicAudioItem> | null>(initialData);
  const [currentPage, setCurrentPage] = useState<number>(initialData?.page || 1);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<PublicAudioItem | null>(null);
  const [recentlyQueued, setRecentlyQueued] = useState<Record<string, boolean>>({});
  const listContainerRef = useRef<HTMLDivElement>(null);
  const prevCategoryRef = useRef<string | undefined>(categoryId);

  // Reset page to 1 when category changes
  useEffect(() => {
    if (prevCategoryRef.current !== categoryId) {
      prevCategoryRef.current = categoryId;
      setCurrentPage(1);
    }
  }, [categoryId]);

  // Fetch tracks whenever categoryId, creatorId, seriesId, or currentPage changes
  useEffect(() => {
    if (disableAutoFetch) return;

    // If initialData matches the current parameters and page=1 on first mount, skip refetch
    if (currentPage === 1 && initialData && !categoryId && !creatorId && !seriesId) {
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    getAudioItems(
      {
        categoryId,
        creatorId,
        seriesId,
        page: currentPage,
        limit: pageSize,
      },
      { cache: 'no-store' },
    )
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setError(res.error);
        } else {
          setData(res.data);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : 'Failed to load tracks');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [categoryId, creatorId, seriesId, currentPage, pageSize, disableAutoFetch, initialData]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    // Smoothly scroll back to the top of the track list container
    if (listContainerRef.current) {
      const rect = listContainerRef.current.getBoundingClientRect();
      const mainCanvas = document.getElementById('main-scroll-canvas');
      if (mainCanvas) {
        const offset = rect.top + mainCanvas.scrollTop - 90;
        mainCanvas.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
      } else {
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 90), behavior: 'smooth' });
      }
    }
  };

  const handleRetry = async () => {
    if (disableAutoFetch) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await getAudioItems(
        {
          categoryId,
          creatorId,
          seriesId,
          page: currentPage,
          limit: pageSize,
        },
        { cache: 'no-store' },
      );
      if (result.error) {
        setError(result.error);
      } else {
        setData(result.data);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to connect to audio service',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const tracks = data?.items ?? [];

  return (
    <div ref={listContainerRef} className="w-full space-y-4">
      {/* State 1: Loading State (Pulsing skeleton track rows with fixed height to prevent CLS) */}
      {isLoading && (
        <div
          aria-busy="true"
          aria-label="Loading audio tracks"
          className="space-y-2 w-full"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={`track-skeleton-${index}`}
              className="flex items-center justify-between p-2.5 sm:p-3 bg-surface border border-border-subtle rounded-xl animate-pulse min-h-[56px]"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-elevated" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-36 bg-surface-elevated rounded" />
                  <div className="h-2.5 w-24 bg-surface-elevated rounded" />
                </div>
              </div>
              <div className="h-3 w-14 bg-surface-elevated rounded" />
            </div>
          ))}
        </div>
      )}

      {/* State 2: Error State */}
      {!isLoading && error && (
        <div
          role="alert"
          className="w-full max-w-xl mx-auto bg-surface border border-[#333] rounded-2xl p-6 sm:p-8 text-center shadow-heavy"
        >
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-elevated text-status-warning mb-3">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>

          <h3 className="text-base font-bold text-white mb-1">
            Audio Tracks Unavailable
          </h3>

          <p className="text-xs text-foreground-secondary max-w-md mx-auto leading-relaxed mb-4">
            Unable to synchronize audio tracks from the catalog ({error}). The
            platform remains operational in baseline mode.
          </p>

          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-surface-elevated hover:bg-surface-hover text-white border border-border hover:border-white text-xs font-bold uppercase tracking-button transition-all duration-150 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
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
              aria-hidden="true"
            >
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
            Retry Connection
          </button>
        </div>
      )}

      {/* State 3: Empty State */}
      {!isLoading && !error && tracks.length === 0 && (
        <div className="w-full max-w-xl mx-auto bg-surface border border-border-subtle rounded-2xl p-8 sm:p-10 text-center shadow-medium">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-surface-elevated mb-4">
            <Image
              src="/brand/symbol-green-badge.svg"
              alt="Muslim Cave"
              width={40}
              height={40}
              unoptimized
              className="w-10 h-10 rounded-full object-contain opacity-80"
            />
          </div>

          <h3 className="text-base font-bold text-white mb-1">
            No audio tracks in this view
          </h3>

          <p className="text-xs text-foreground-secondary max-w-sm mx-auto leading-relaxed mb-5">
            Verified recitations and audio tracks with active streaming permissions will appear here once approved in the catalog.
          </p>

          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-full bg-surface-elevated hover:bg-surface-highlight text-foreground-secondary hover:text-white border border-border-subtle text-xs font-semibold tracking-wide transition-all duration-150 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            Check for Tracks
          </button>
        </div>
      )}

      {/* State 4: Track List */}
      {!isLoading && !error && tracks.length > 0 && (
        <>
          <div className="w-full space-y-1.5" role="feed" aria-label="Audio track list">
            {tracks.map((track, index) => {
              const orderNumber = String((currentPage - 1) * pageSize + index + 1).padStart(2, '0');
              const durationFormatted = formatDuration(track.audioSource?.durationSeconds);
              const isCurrentActive = currentTrack?.id === track.id;
              const isCurrentPlaying = isCurrentActive && isPlaying;

              return (
                <article
                  key={track.id}
                  onClick={() => playTrack(track, tracks)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playTrack(track, tracks);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${isCurrentPlaying ? 'Pause' : 'Play'} ${track.title}`}
                  className={`group flex items-center justify-between p-2 sm:p-2.5 bg-surface hover:bg-surface-hover border rounded-xl transition-all duration-150 shadow-sm hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green min-h-[52px] sm:min-h-[56px] active:scale-[0.99] ${
                    isCurrentActive
                      ? 'border-brand-green/60 bg-surface-elevated/90'
                      : 'border-[#262626] hover:border-[#383838]'
                  }`}
                >
                  {/* Left: Index / Play on desktop + Artwork Thumbnail (42x42) + Titles */}
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    {/* Desktop Index / Play toggle button */}
                    <div className="hidden sm:flex items-center justify-center w-7 h-7 flex-shrink-0 text-xs font-mono text-[#737373]">
                      {isCurrentPlaying ? (
                        <AudioEqualizer size="sm" barColorClass="bg-brand-green" isPlaying={isCurrentPlaying} />
                      ) : (
                        <>
                          <span className="sm:group-hover:hidden">{orderNumber}</span>
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            className="hidden sm:group-hover:block text-white ml-0.5"
                            aria-hidden="true"
                          >
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        </>
                      )}
                    </div>

                    {/* 1:1 Track Square Artwork (42x42px on mobile) */}
                    <div className="relative w-10 h-10 sm:w-11 sm:h-11 min-w-[40px] min-h-[40px] rounded-lg overflow-hidden flex-shrink-0 shadow-sm bg-surface-elevated">
                      <AudioArtwork track={track} size="sm" className="w-full h-full object-cover" />
                      {/* Mobile-only playing overlay indicator */}
                      {isCurrentPlaying && (
                        <div className="sm:hidden absolute inset-0 bg-black/60 flex items-center justify-center">
                          <AudioEqualizer size="sm" barColorClass="bg-brand-green" isPlaying={isCurrentPlaying} />
                        </div>
                      )}
                    </div>

                    {/* Title & Metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h4
                          className={`text-xs sm:text-sm font-bold truncate leading-tight ${
                            isCurrentActive ? 'text-brand-green' : 'text-white group-hover:text-brand-green'
                          }`}
                        >
                          <BidiText>{track.title}</BidiText>
                        </h4>
                        {track.titleAr && (
                          <BidiText
                            dir="rtl"
                            lang="ar"
                            className="text-[11px] font-semibold text-[#a3a3a3] hidden sm:inline font-arabic truncate"
                          >
                            {track.titleAr}
                          </BidiText>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#737373] truncate">
                        {track.creator && (
                          <span className="truncate">
                            <BidiText>{track.creator.name}</BidiText>
                          </span>
                        )}
                        {track.rewayah && (
                          <>
                            <span>•</span>
                            <span className="truncate">{track.rewayah}</span>
                          </>
                        )}
                        {track.series && (
                          <>
                            <span className="hidden sm:inline">•</span>
                            <span className="hidden sm:inline truncate">{track.series.title}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-1 sm:gap-2 text-xs text-[#a3a3a3] font-mono flex-shrink-0 ms-2">
                    {/* Save Offline Button */}
                    <div className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center">
                      <SaveOfflineButton
                        track={track}
                        size="sm"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    </div>

                    {/* Favorite Heart Button with compliant 44px hit box */}
                    <div className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center">
                      <FavoriteHeartButton
                        track={track}
                        size="sm"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    </div>

                    {/* Add to Playlist (+) Button with compliant 44px hit box */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlaylistModalTrack(track);
                      }}
                      aria-label={`Add ${track.title} to playlist`}
                      title="Add to playlist"
                      className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[#a3a3a3] hover:text-white hover:bg-surface-elevated active:scale-95 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>

                    {track.audioSource?.format && (
                      <span className="hidden md:inline px-1.5 py-0.5 rounded bg-surface-elevated text-[9px] text-[#737373] uppercase">
                        {track.audioSource.format.split('/')[1] ?? 'MP3'}
                      </span>
                    )}
                    <span className="tabular-nums text-[11px] sm:text-xs text-[#737373] min-w-[36px] text-end">
                      {durationFormatted}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Connected Server-Side Pagination */}
          {data && data.totalPages > 1 && (
            <div className="pt-2 border-t border-[#262626]">
              <Pagination
                currentPage={currentPage}
                totalPages={data.totalPages}
                totalItems={data.total}
                pageSize={data.limit}
                onPageChange={handlePageChange}
                isLoading={isLoading}
              />
            </div>
          )}
        </>
      )}

      {/* Add To Playlist Modal */}
      <AddToPlaylistModal
        track={playlistModalTrack}
        isOpen={!!playlistModalTrack}
        onClose={() => setPlaylistModalTrack(null)}
      />
    </div>
  );
}
