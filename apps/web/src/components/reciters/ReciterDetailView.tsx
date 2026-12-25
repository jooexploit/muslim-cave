'use client';

import React, { useState, useMemo } from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { CreatorArtwork } from '@/components/artwork/CreatorArtwork';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { FavoriteHeartButton } from '@/components/common/FavoriteHeartButton';
import { SaveOfflineButton } from '@/components/common/SaveOfflineButton';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';
import { AudioEqualizer } from '@/components/common/AudioEqualizer';
import { Pagination } from '@/components/common/Pagination';

interface MushafEdition {
  id: string;
  providerKey: string;
  externalMushafId: string;
  name: string;
  nameAr?: string | null;
  rewayah?: string | null;
  recitationStyle?: string | null;
  serverUrl: string;
  surahTotal: number;
  availableSurahCount: number;
  isComplete: boolean;
  series?: any;
  tracks: PublicAudioItem[];
}

interface ReciterData {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  bio?: string | null;
  bioAr?: string | null;
  avatarUrl?: string | null;
  roles: string[];
  mushafs: MushafEdition[];
}

export interface ReciterDetailViewProps {
  reciter: ReciterData;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const SURAHS_PER_PAGE = 20;

export function ReciterDetailView({ reciter }: ReciterDetailViewProps) {
  const mushafs = reciter.mushafs || [];
  const [selectedMushafIndex, setSelectedMushafIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [playlistModalTrack, setPlaylistModalTrack] =
    useState<PublicAudioItem | null>(null);

  const { currentTrack, isPlaying, playTrack, togglePlayPause } =
    useAudioPlayer();

  const currentMushaf = mushafs[selectedMushafIndex] || mushafs[0];
  const allTracks = useMemo(
    () => currentMushaf?.tracks || [],
    [currentMushaf?.tracks],
  );

  const isCurrentMushafPlaying =
    allTracks.some((t) => t.id === currentTrack?.id) && isPlaying;

  const handlePlayMushaf = () => {
    if (allTracks.length === 0) return;
    if (isCurrentMushafPlaying) {
      togglePlayPause();
    } else {
      playTrack(allTracks[0], allTracks);
    }
  };

  const handlePlayTrack = (track: PublicAudioItem) => {
    if (currentTrack?.id === track.id) {
      togglePlayPause();
    } else {
      playTrack(track, allTracks);
    }
  };

  // Filter Surahs by search
  const filteredTracks = useMemo(() => {
    if (!searchQuery.trim()) return allTracks;
    const q = searchQuery.toLowerCase().trim();
    return allTracks.filter((track, idx) => {
      const sNum = String(track.surahNumber || idx + 1);
      const titleMatches = track.title.toLowerCase().includes(q);
      const titleArMatches = track.titleAr ? track.titleAr.includes(q) : false;
      const numMatches = sNum.includes(q);
      return titleMatches || titleArMatches || numMatches;
    });
  }, [allTracks, searchQuery]);

  // Paginate filtered Surahs
  const totalPages = Math.ceil(filteredTracks.length / SURAHS_PER_PAGE) || 1;
  const currentTracks = useMemo(() => {
    const start = (currentPage - 1) * SURAHS_PER_PAGE;
    return filteredTracks.slice(start, start + SURAHS_PER_PAGE);
  }, [filteredTracks, currentPage]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    const surahEl = document.getElementById('surah-list-heading');
    if (surahEl) {
      surahEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 text-foreground select-none">
      {/* ============================================================== */}
      {/* 1. COMPACT MOBILE-FIRST RECITER HERO                           */}
      {/* ============================================================== */}
      <section
        aria-labelledby="reciter-hero-heading"
        className="bg-gradient-to-br from-[#181818] via-[#141414] to-[#121212] border border-[#282828] rounded-2xl p-3.5 sm:p-5 shadow-sm relative overflow-hidden"
      >
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-5">
          {/* Reciter Avatar */}
          <div className="flex-shrink-0">
            <CreatorArtwork
              creator={{
                id: reciter.id,
                slug: reciter.slug,
                name: reciter.name,
                nameAr: reciter.nameAr,
                avatarUrl: reciter.avatarUrl,
                roles: reciter.roles as any,
                createdAt: '',
                updatedAt: '',
              }}
              size="lg"
              showBadge
              priority
            />
          </div>

          {/* Meta & Name */}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-brand-green/10 text-brand-green border border-brand-green/25">
                Verified Reciter
              </span>
              {currentMushaf?.isComplete && (
                <span className="px-2 py-0.5 rounded text-[9.5px] font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-800/40">
                  Complete 114
                </span>
              )}
              {currentMushaf?.rewayah && (
                <span className="px-2 py-0.5 rounded text-[9.5px] text-[#a3a3a3] bg-[#242424] border border-[#383838]">
                  {currentMushaf.rewayah}
                </span>
              )}
            </div>

            <h1
              id="reciter-hero-heading"
              className="text-base sm:text-2xl font-extrabold text-white tracking-tight leading-snug"
            >
              {reciter.name}
            </h1>

            {reciter.nameAr && (
              <p
                dir="rtl"
                lang="ar"
                className="text-xs sm:text-base font-bold text-amber-200/90 font-arabic truncate"
              >
                {reciter.nameAr}
              </p>
            )}

            <div className="flex items-center gap-2 pt-0.5 text-[11px] font-mono text-[#737373]">
              <span>{allTracks.length} Surahs available</span>
              {mushafs.length > 1 && (
                <>
                  <span>•</span>
                  <span>{mushafs.length} editions</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls & Bio Toggle */}
        <div className="mt-3 pt-3 border-t border-[#242424] flex items-center justify-between gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handlePlayMushaf}
            disabled={allTracks.length === 0}
            className="px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs tracking-wider uppercase transition-all duration-150 active:scale-95 shadow-md flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
          >
            {isCurrentMushafPlaying ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
                <span>Pause Mushaf</span>
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
                <span>Play Full Mushaf</span>
              </>
            )}
          </button>

          {(reciter.bio || reciter.bioAr) && (
            <button
              type="button"
              onClick={() => setIsBioExpanded(!isBioExpanded)}
              className="text-xs text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1"
            >
              <span>{isBioExpanded ? 'Hide bio' : 'About reciter'}</span>
              <span>{isBioExpanded ? '▲' : '▼'}</span>
            </button>
          )}
        </div>

        {/* Expandable Bio Drawer */}
        {isBioExpanded && (reciter.bio || reciter.bioAr) && (
          <div className="mt-3 pt-3 border-t border-[#242424] space-y-1.5 text-xs text-[#b3b3b3] leading-relaxed">
            {reciter.bio && <p>{reciter.bio}</p>}
            {reciter.bioAr && (
              <p dir="rtl" lang="ar" className="font-arabic text-[#a3a3a3]">
                {reciter.bioAr}
              </p>
            )}
          </div>
        )}
      </section>

      {/* ============================================================== */}
      {/* 2. MUSHAF EDITIONS SELECTION (If multiple)                     */}
      {/* ============================================================== */}
      {mushafs.length > 1 && (
        <section aria-labelledby="mushaf-selector-heading" className="space-y-2">
          <h2
            id="mushaf-selector-heading"
            className="text-xs font-bold uppercase tracking-wider text-[#a3a3a3]"
          >
            Recitation Editions ({mushafs.length})
          </h2>

          <div className="flex flex-wrap gap-2">
            {mushafs.map((m, idx) => {
              const isSelected = idx === selectedMushafIndex;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMushafIndex(idx);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 border active:scale-95 ${
                    isSelected
                      ? 'bg-brand-green text-black border-brand-green shadow-sm font-bold'
                      : 'bg-[#181818] hover:bg-[#202020] text-[#a3a3a3] hover:text-white border-[#282828]'
                  }`}
                >
                  <span>{m.name}</span>
                  <span
                    className={`text-[9.5px] px-1 py-0.2 rounded ${
                      isSelected
                        ? 'bg-black/20 text-black'
                        : 'bg-[#242424] text-[#737373]'
                    }`}
                  >
                    {m.isComplete ? '114' : m.availableSurahCount}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* 3. SURAHS LIST WITH SEARCH & PAGINATION                        */}
      {/* ============================================================== */}
      <section aria-label="Available Surah Recitations" className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 id="surah-list-heading" className="text-sm sm:text-base font-bold text-white tracking-tight">
              Surahs ({filteredTracks.length})
            </h2>
            <span className="text-[11px] font-mono text-[#737373]">
              • Canonical Order
            </span>
          </div>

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
                placeholder="Search Surahs... / ابحث في السور"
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
        {filteredTracks.length === 0 ? (
          <div className="p-6 text-center bg-[#181818] border border-[#282828] rounded-xl text-[#a3a3a3] text-xs space-y-1">
            <p>No Surahs matching &ldquo;{searchQuery}&rdquo;</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-brand-green font-semibold hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-1" role="feed" aria-label="Surah recitation list">
            {currentTracks.map((track, idx) => {
              const globalSurahNumber = track.surahNumber || (currentPage - 1) * SURAHS_PER_PAGE + idx + 1;
              const isCurrent = currentTrack?.id === track.id;
              const isCurrentPlaying = isCurrent && isPlaying;
              const durationFormatted = formatDuration(
                track.audioSource?.durationSeconds,
              );

              return (
                <article
                  key={track.id}
                  onClick={() => handlePlayTrack(track)}
                  className={`group flex items-center justify-between p-2 sm:p-2.5 rounded-xl cursor-pointer transition-colors border min-h-[48px] active:scale-[0.99] ${
                    isCurrent
                      ? 'bg-[#1e2e22] border-brand-green/60 text-brand-green'
                      : 'bg-[#181818] hover:bg-[#202020] border-[#242424] hover:border-[#383838] text-foreground'
                  }`}
                >
                  {/* Left: Index / Play Icon + Surah Info */}
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    {/* Track Number / Equalizer */}
                    <div className="w-7 flex items-center justify-center flex-shrink-0 text-xs font-mono text-[#737373]">
                      {isCurrentPlaying ? (
                        <AudioEqualizer isPlaying size="sm" barColorClass="bg-brand-green" />
                      ) : (
                        <span className="group-hover:hidden">
                          {String(globalSurahNumber).padStart(2, '0')}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={`Play ${track.title}`}
                        className={`hidden group-hover:flex items-center justify-center text-white ${
                          isCurrentPlaying ? '!hidden' : ''
                        }`}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                      </button>
                    </div>

                    {/* Small square artwork */}
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg overflow-hidden flex-shrink-0 bg-[#242424] border border-white/5">
                      <AudioArtwork
                        track={track}
                        size="sm"
                        aspectRatio="square"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Titles */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h3
                          className={`text-xs sm:text-sm font-semibold truncate leading-tight ${
                            isCurrent ? 'text-brand-green' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </h3>
                        {track.titleAr && (
                          <span
                            dir="rtl"
                            lang="ar"
                            className="text-[11px] text-[#a3a3a3] font-arabic hidden sm:inline truncate"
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
                      <svg
                        width="13"
                        height="13"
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
              pageSize={SURAHS_PER_PAGE}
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
