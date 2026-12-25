'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { AudioSeriesDetails, PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { AudioEqualizer, AudioArtwork, Pagination, FavoriteHeartButton, SaveOfflineButton, BidiText } from '@/components/common';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';

export interface SeriesPlaylistViewProps {
  series: AudioSeriesDetails;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const EPISODES_PER_PAGE = 15;

export function SeriesPlaylistView({ series }: SeriesPlaylistViewProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause, addToQueue } = useAudioPlayer();
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<PublicAudioItem | null>(null);
  const [queuedFeedback, setQueuedFeedback] = useState(false);

  const allTracks = useMemo(() => series.items ?? [], [series.items]);
  const isSeriesPlaying = allTracks.some((t) => t.id === currentTrack?.id) && isPlaying;

  const handlePlayAll = () => {
    if (allTracks.length === 0) return;
    if (isSeriesPlaying) {
      togglePlayPause();
    } else {
      playTrack(allTracks[0], allTracks);
    }
  };

  const handleQueueAll = () => {
    if (allTracks.length === 0) return;
    allTracks.forEach((t) => addToQueue(t));
    setQueuedFeedback(true);
    setTimeout(() => setQueuedFeedback(false), 2000);
  };

  // Filter episodes by search
  const filteredTracks = useMemo(() => {
    if (!searchQuery.trim()) return allTracks;
    const q = searchQuery.toLowerCase().trim();
    return allTracks.filter((track, idx) => {
      const epNum = String(track.episodeNumber || idx + 1);
      const titleMatches = track.title.toLowerCase().includes(q);
      const titleArMatches = track.titleAr ? track.titleAr.includes(q) : false;
      const epMatches = epNum.includes(q);
      return titleMatches || titleArMatches || epMatches;
    });
  }, [allTracks, searchQuery]);

  // Paginate filtered episodes
  const totalPages = Math.ceil(filteredTracks.length / EPISODES_PER_PAGE) || 1;
  const currentTracks = useMemo(() => {
    const start = (currentPage - 1) * EPISODES_PER_PAGE;
    return filteredTracks.slice(start, start + EPISODES_PER_PAGE);
  }, [filteredTracks, currentPage]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    const playlistEl = document.getElementById('series-playlist-heading');
    if (playlistEl) {
      playlistEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 select-none">
      {/* ============================================================== */}
      {/* 1. COMPACT MOBILE-FIRST HERO HEADER                            */}
      {/* Reduced from ~500px down to ~150px on mobile                   */}
      {/* ============================================================== */}
      <section
        aria-labelledby="series-title-heading"
        className="bg-gradient-to-br from-[#181818] via-[#141414] to-[#121212] border border-[#282828] rounded-2xl p-3.5 sm:p-5 shadow-sm relative overflow-hidden"
      >
        <div className="flex items-start gap-3 sm:gap-5">
          {/* Cover Artwork */}
          <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-xl overflow-hidden flex-shrink-0 bg-[#242424] border border-white/10 shadow-md relative">
            <AudioArtwork
              coverImageUrl={series.coverImageUrl}
              title={series.title}
              size="full"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Series Meta */}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-brand-green/15 text-brand-green border border-brand-green/25">
                {series.type ? series.type.replace('_', ' ') : 'SERIES'}
              </span>
              <span className="text-[10.5px] font-mono text-[#a3a3a3]">
                {allTracks.length} {allTracks.length === 1 ? 'part' : 'parts'}
              </span>
            </div>

            <h1
              id="series-title-heading"
              className="text-base sm:text-2xl font-extrabold text-white tracking-tight leading-snug line-clamp-2"
            >
              {series.title}
            </h1>

            {series.titleAr && (
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic text-xs sm:text-base font-bold text-amber-200/90 truncate leading-tight"
              >
                {series.titleAr}
              </p>
            )}

            {series.creator && (
              <div className="text-xs text-[#a3a3a3] truncate pt-0.5">
                <span>By: </span>
                <Link
                  href={`/creators/${series.creator.slug}`}
                  className="font-semibold text-white hover:text-brand-green transition-colors"
                >
                  {series.creator.name}
                  {series.creator.nameAr && ` (${series.creator.nameAr})`}
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Action Controls & Description Row */}
        <div className="mt-3.5 pt-3 border-t border-[#242424] flex flex-wrap items-center justify-between gap-2.5">
          {/* Transport buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayAll}
              aria-label={isSeriesPlaying ? 'Pause series playback' : 'Play all episodes in order'}
              className="px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs tracking-wider uppercase transition-all duration-150 active:scale-95 shadow-md flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isSeriesPlaying ? (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" />
                    <rect x="14" y="4" width="4" height="16" />
                  </svg>
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  <span>Play All ({allTracks.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleQueueAll}
              className="px-3 py-2 rounded-full bg-[#242424] hover:bg-[#2c2c2c] text-[#d4d4d4] hover:text-white font-semibold text-xs border border-[#383838] transition-all active:scale-95"
            >
              {queuedFeedback ? 'Queued' : '+ Queue'}
            </button>
          </div>

          {/* Description Toggle if available */}
          {(series.description || series.descriptionAr) && (
            <button
              type="button"
              onClick={() => setIsDescExpanded(!isDescExpanded)}
              className="text-xs text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1"
            >
              <span>{isDescExpanded ? 'Hide info' : 'About series'}</span>
              <span>{isDescExpanded ? '▲' : '▼'}</span>
            </button>
          )}
        </div>

        {/* Expandable Description Drawer */}
        {isDescExpanded && (series.description || series.descriptionAr) && (
          <div className="mt-3 pt-3 border-t border-[#242424] space-y-1.5 text-xs text-[#b3b3b3] leading-relaxed">
            {series.description && <p>{series.description}</p>}
            {series.descriptionAr && (
              <p dir="rtl" lang="ar" className="font-arabic text-[#a3a3a3]">
                {series.descriptionAr}
              </p>
            )}
          </div>
        )}
      </section>

      {/* ============================================================== */}
      {/* 2. ORDERED PLAYLIST SECTION WITH INSTANT SEARCH & PAGINATION   */}
      {/* ============================================================== */}
      <section aria-labelledby="series-playlist-heading" className="space-y-3">
        {/* Playlist Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 id="series-playlist-heading" className="text-sm sm:text-base font-bold text-white tracking-tight">
              Episodes ({filteredTracks.length})
            </h2>
            <span className="text-[11px] font-mono text-[#737373]">
              • Sequential
            </span>
          </div>

          {/* Live Search Input */}
          {allTracks.length > 5 && (
            <div className="relative w-full sm:w-60">
              <div className="absolute inset-y-0 start-0 flex items-center ps-2.5 pointer-events-none text-[#737373]">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search episodes... / ابحث"
                className="w-full h-8 ps-8 pe-7 bg-[#181818] hover:bg-[#202020] focus:bg-[#222222] border border-[#2e2e2e] focus:border-brand-green/60 text-xs text-white placeholder-[#737373] rounded-lg outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 end-0 flex items-center pe-2.5 text-[#737373] hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          )}
        </div>

        {/* Empty state */}
        {allTracks.length === 0 ? (
          <div className="p-6 text-center bg-[#181818] border border-[#282828] rounded-xl text-[#a3a3a3] text-xs">
            No published episodes available in this series yet.
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="p-6 text-center bg-[#181818] border border-[#282828] rounded-xl text-[#a3a3a3] text-xs space-y-1">
            <p>No episodes matching &ldquo;{searchQuery}&rdquo;</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-brand-green font-semibold hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          /* Episode List */
          <div className="space-y-1.5" role="feed" aria-label="Series episode playlist">
            {currentTracks.map((track, idx) => {
              const globalIndex = (currentPage - 1) * EPISODES_PER_PAGE + idx + 1;
              const episodeDisplay = track.episodeNumber
                ? String(track.episodeNumber).padStart(2, '0')
                : String(globalIndex).padStart(2, '0');
              const isCurrentActive = currentTrack?.id === track.id;
              const isCurrentPlaying = isCurrentActive && isPlaying;
              const durationFormatted = formatDuration(track.audioSource?.durationSeconds);

              return (
                <article
                  key={track.id}
                  onClick={() => playTrack(track, allTracks)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playTrack(track, allTracks);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${isCurrentPlaying ? 'Pause' : 'Play'} ${track.title}`}
                  className={`group flex items-center justify-between p-2 sm:p-2.5 bg-[#181818] hover:bg-[#202020] border rounded-xl transition-all duration-150 cursor-pointer min-h-[48px] active:scale-[0.99] ${
                    isCurrentActive
                      ? 'border-brand-green/60 bg-[#1e2e22]'
                      : 'border-[#262626] hover:border-[#383838]'
                  }`}
                >
                  {/* Left: Index / Play Icon + Titles */}
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    {/* Index or Equalizer */}
                    <div className="w-7 h-7 flex items-center justify-center flex-shrink-0 text-xs font-mono text-[#737373]">
                      {isCurrentPlaying ? (
                        <AudioEqualizer size="sm" barColorClass="bg-brand-green" isPlaying={isCurrentPlaying} />
                      ) : (
                        <>
                          <span className="group-hover:hidden">{episodeDisplay}</span>
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            className="hidden group-hover:block text-white ml-0.5"
                            aria-hidden="true"
                          >
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        </>
                      )}
                    </div>

                    {/* Titles */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h3
                          className={`text-xs sm:text-sm font-bold truncate leading-tight ${
                            isCurrentActive ? 'text-brand-green' : 'text-white group-hover:text-brand-green'
                          }`}
                        >
                          <BidiText>{track.title}</BidiText>
                        </h3>
                        {track.titleAr && (
                          <span
                            dir="rtl"
                            lang="ar"
                            className="text-[11px] font-semibold text-[#a3a3a3] hidden sm:inline font-arabic truncate"
                          >
                            {track.titleAr}
                          </span>
                        )}
                      </div>

                      {track.titleAr && (
                        <p
                          dir="rtl"
                          lang="ar"
                          className="sm:hidden text-[10px] text-amber-200/80 font-arabic truncate mt-0.5"
                        >
                          {track.titleAr}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions & Duration */}
                  <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-[#a3a3a3] font-mono flex-shrink-0 ms-2">
                    <div className="w-8 h-8 flex items-center justify-center">
                      <SaveOfflineButton
                        track={track}
                        size="sm"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    </div>
                    <div className="w-8 h-8 flex items-center justify-center">
                      <FavoriteHeartButton
                        track={track}
                        size="sm"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlaylistModalTrack(track);
                      }}
                      aria-label={`Add ${track.title} to playlist`}
                      title="Add to playlist"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-[#a3a3a3] hover:text-white hover:bg-[#282828] active:scale-95 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>

                    <span className="tabular-nums text-[10.5px] sm:text-xs text-[#737373] min-w-[34px] text-end">
                      {durationFormatted}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="pt-2 border-t border-[#242424]">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredTracks.length}
              pageSize={EPISODES_PER_PAGE}
              onPageChange={handlePageChange}
            />
          </div>
        )}
      </section>

      <AddToPlaylistModal
        track={playlistModalTrack}
        isOpen={!!playlistModalTrack}
        onClose={() => setPlaylistModalTrack(null)}
      />
    </div>
  );
}
