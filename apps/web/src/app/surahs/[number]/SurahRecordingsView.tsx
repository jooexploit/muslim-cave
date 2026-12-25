'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { PublicAudioItem, CanonicalSurah } from '@muslim-cave/types';
import { getSurahRecordings } from '@/services/quran';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { AppShell } from '@/components/layout/AppShell';
import {
  AudioArtwork,
  AudioEqualizer,
  FavoriteHeartButton,
  Pagination,
  BidiText,
} from '@/components/common';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';

const RECORDINGS_PER_PAGE = 15;

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function SurahRecordingsView() {
  const params = useParams();
  const router = useRouter();
  const rawNumber = params?.number as string;
  const surahNumber = parseInt(rawNumber, 10);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [surah, setSurah] = useState<CanonicalSurah | null>(null);
  const [recordings, setRecordings] = useState<PublicAudioItem[]>([]);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<PublicAudioItem | null>(null);
  const [riwayahFilter, setRiwayahFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const { playTrack, togglePlayPause, currentTrack, isPlaying } = useAudioPlayer();

  useEffect(() => {
    if (isNaN(surahNumber) || surahNumber < 1 || surahNumber > 114) {
      setError('Invalid Surah number. Surahs range from 1 to 114.');
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);

    getSurahRecordings(surahNumber, { limit: 100 })
      .then((res) => {
        if (!isMounted) return;
        if (!res.success || !res.data) {
          setError(res.error || 'Failed to load recordings for this Surah');
        } else {
          setSurah(res.data.surah);
          setRecordings(res.data.items || []);
        }
      })
      .catch((err) => {
        if (isMounted) setError(err.message || 'Network error');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [surahNumber]);

  // Extract distinct Riwayat available for this Surah
  const distinctRiwayat = useMemo(() => {
    const set = new Set<string>();
    recordings.forEach((r) => {
      if (r.series?.title) set.add(r.series.title);
    });
    return Array.from(set);
  }, [recordings]);

  // Filter recordings by Riwayah and live search query
  const filteredRecordings = useMemo(() => {
    let list = recordings;
    if (riwayahFilter !== 'all') {
      list = list.filter((r) => r.series?.title === riwayahFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((r) => {
        const name = r.creator?.name?.toLowerCase() || '';
        const nameAr = r.creator?.nameAr || '';
        const series = r.series?.title?.toLowerCase() || '';
        return name.includes(q) || nameAr.includes(q) || series.includes(q);
      });
    }
    return list;
  }, [recordings, riwayahFilter, searchQuery]);

  // Paginate recordings
  const totalPages = Math.ceil(filteredRecordings.length / RECORDINGS_PER_PAGE) || 1;
  const currentRecordings = useMemo(() => {
    const start = (currentPage - 1) * RECORDINGS_PER_PAGE;
    return filteredRecordings.slice(start, start + RECORDINGS_PER_PAGE);
  }, [filteredRecordings, currentPage]);

  const isCurrentSurahPlaying =
    filteredRecordings.some((t) => t.id === currentTrack?.id) && isPlaying;

  const handlePlayAll = () => {
    if (filteredRecordings.length === 0) return;
    if (isCurrentSurahPlaying) {
      togglePlayPause();
    } else {
      playTrack(filteredRecordings[0], filteredRecordings);
    }
  };

  const handleTrackClick = (track: PublicAudioItem) => {
    if (currentTrack?.id === track.id) {
      togglePlayPause();
    } else {
      playTrack(track, filteredRecordings);
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleRiwayahChange = (riwayah: string) => {
    setRiwayahFilter(riwayah);
    setCurrentPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    const headingEl = document.getElementById('recitations-list-heading');
    if (headingEl) {
      headingEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (isLoading) {
    return (
      <AppShell>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-foreground-muted">Loading Surah recitations...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !surah) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-950/60 border border-red-700/50 text-red-400 flex items-center justify-center mx-auto text-xl font-bold">
            !
          </div>
          <h1 className="text-xl font-bold text-white">Surah Not Found</h1>
          <p className="text-sm text-foreground-secondary">{error}</p>
          <Link
            href="/surahs"
            className="inline-block px-4 py-2 rounded-xl bg-surface-elevated text-white hover:bg-surface-hover text-sm font-semibold"
          >
            ← Back to Surah Index
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-3 sm:py-6 space-y-4 sm:space-y-6 select-none text-foreground">
        {/* Navigation & Back Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181818] hover:bg-[#242424] text-xs font-semibold text-[#a3a3a3] hover:text-white border border-[#282828] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Back to previous page"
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
              >
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              <span>Back</span>
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#737373]">
              <Link href="/surahs" className="hover:text-white transition-colors">
                Surahs
              </Link>
              <span>/</span>
              <span className="text-white font-medium truncate">Surah {surah.name}</span>
            </nav>
          </div>

          <span
            dir="rtl"
            lang="ar"
            className="text-xs font-bold text-emerald-400 font-arabic hidden sm:inline"
          >
            سورة {surah.nameAr}
          </span>
        </div>

        {/* Compact Mobile-First Surah Hero */}
        <section
          aria-labelledby="surah-title-heading"
          className="bg-gradient-to-br from-[#181818] via-[#141414] to-[#121212] border border-[#282828] rounded-2xl p-3.5 sm:p-5 shadow-sm relative overflow-hidden"
        >
          <div className="flex items-start sm:items-center justify-between gap-3 sm:gap-5">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {/* Surah Number Badge */}
              <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-emerald-600/15 border border-emerald-500/30 text-brand-green font-mono font-black text-sm sm:text-base flex items-center justify-center flex-shrink-0 shadow-inner">
                {String(surah.number).padStart(3, '0')}
              </div>

              {/* Surah Titles & Meta */}
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1
                    id="surah-title-heading"
                    className="text-base sm:text-2xl font-extrabold text-white tracking-tight truncate"
                  >
                    Surah {surah.name}
                  </h1>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-base sm:text-xl font-bold text-emerald-400 leading-none"
                  >
                    سورة {surah.nameAr}
                  </span>
                </div>

                <p className="text-xs text-[#a3a3a3] truncate">
                  {surah.englishTranslation}
                </p>

                <div className="flex items-center gap-2 text-[10.5px] font-medium text-[#737373] pt-0.5">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-800/30 font-semibold uppercase tracking-wider text-[9px]">
                    {surah.makkia ? 'Meccan' : 'Medinan'}
                  </span>
                  <span>•</span>
                  <span>{surah.ayahTotal} Ayahs</span>
                  <span>•</span>
                  <span>{recordings.length} Reciters</span>
                </div>
              </div>
            </div>

            {/* Play All Button */}
            {filteredRecordings.length > 0 && (
              <div className="flex-shrink-0">
                <button
                  type="button"
                  onClick={handlePlayAll}
                  aria-label={isCurrentSurahPlaying ? 'Pause Surah playback' : 'Play all recitations'}
                  className="px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs tracking-wider uppercase transition-all duration-150 active:scale-95 shadow-md flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {isCurrentSurahPlaying ? (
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
                      <span>Play All</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Recitations Section with Live Search & Riwayah Filters */}
        <section aria-labelledby="recitations-list-heading" className="space-y-3">
          {/* Section Header & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2
                id="recitations-list-heading"
                className="text-sm sm:text-base font-bold text-white tracking-tight"
              >
                Reciters ({filteredRecordings.length})
              </h2>
              <span className="text-[11px] font-mono text-[#737373]">
                • Page {currentPage} of {totalPages}
              </span>
            </div>

            {/* Live Reciter Search */}
            {recordings.length > 4 && (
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
                  placeholder="Search reciters..."
                  className="w-full h-8 ps-8 pe-3 bg-[#181818] hover:bg-[#202020] focus:bg-[#202020] border border-[#282828] focus:border-brand-green text-xs text-white placeholder-[#737373] rounded-lg outline-none transition-all"
                />
              </div>
            )}
          </div>

          {/* Riwayah Filter Chips */}
          {distinctRiwayat.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => handleRiwayahChange('all')}
                className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                  riwayahFilter === 'all'
                    ? 'bg-white text-black'
                    : 'bg-[#181818] text-[#a3a3a3] hover:text-white border border-[#282828]'
                }`}
              >
                All Editions ({recordings.length})
              </button>
              {distinctRiwayat.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRiwayahChange(r)}
                  className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                    riwayahFilter === r
                      ? 'bg-brand-green text-black'
                      : 'bg-[#181818] text-[#a3a3a3] hover:text-white border border-[#282828]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          {/* Paginated Reciter List */}
          <div className="space-y-1.5">
            {currentRecordings.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              const globalIndex = (currentPage - 1) * RECORDINGS_PER_PAGE + idx + 1;

              return (
                <div
                  key={track.id}
                  onClick={() => handleTrackClick(track)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleTrackClick(track);
                    }
                  }}
                  className={`group flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-xl transition-all cursor-pointer border ${
                    isCurrent
                      ? 'bg-[#1e1e1e] border-brand-green/50 shadow-sm'
                      : 'bg-[#141414] hover:bg-[#1a1a1a] border-[#222222] hover:border-[#333333]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    {/* Index or Equalizer */}
                    <div className="w-6 text-center text-xs font-mono text-[#737373] flex-shrink-0 flex items-center justify-center">
                      {isCurrent ? (
                        <AudioEqualizer isPlaying={isPlaying} />
                      ) : (
                        <span>{globalIndex}</span>
                      )}
                    </div>

                    {/* Artwork */}
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-[#242424] border border-white/5 relative">
                      <AudioArtwork
                        track={track}
                        title={track.creator?.name || track.title}
                        size="sm"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Meta */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <h3
                          className={`text-xs sm:text-sm font-bold truncate ${
                            isCurrent ? 'text-brand-green' : 'text-white group-hover:text-brand-green'
                          }`}
                        >
                          <BidiText>{track.creator?.name || 'Recitation'}</BidiText>
                        </h3>
                        {track.creator?.nameAr && (
                          <span
                            dir="rtl"
                            lang="ar"
                            className="text-xs font-semibold text-[#737373] font-arabic hidden sm:inline"
                          >
                            {track.creator.nameAr}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10.5px] text-[#737373] truncate mt-0.5">
                        <span className="text-[9.5px] uppercase font-bold text-emerald-400/90 truncate">
                          {track.series?.title || 'Mushaf Recitation'}
                        </span>
                        {track.creator?.slug && (
                          <>
                            <span>•</span>
                            <Link
                              href={`/creators/${track.creator.slug}`}
                              onClick={(e) => e.stopPropagation()}
                              className="hover:text-white hover:underline truncate"
                            >
                              Full mushaf
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions & Duration */}
                  <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
                    <span className="text-xs font-mono text-[#737373] hidden sm:inline">
                      {formatDuration(track.audioSource?.durationSeconds)}
                    </span>

                    <FavoriteHeartButton track={track} size="sm" />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlaylistModalTrack(track);
                      }}
                      title="Add to playlist"
                      aria-label="Add to playlist"
                      className="p-1.5 rounded-full text-[#737373] hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredRecordings.length === 0 && (
              <div className="p-8 text-center border border-dashed border-[#282828] rounded-xl text-[#737373] space-y-1">
                <p className="text-xs font-medium text-white">No reciters match &ldquo;{searchQuery}&rdquo;</p>
                <p className="text-[11px]">Try clearing your search or switching Riwayah filter.</p>
              </div>
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="pt-2">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </section>

        {/* Source Attribution Notice */}
        <div className="p-3 rounded-xl bg-[#141414] border border-[#222222] text-[11px] text-[#737373] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span>
            Audio recordings provided via{' '}
            <strong className="text-white">MP3Quran.net</strong> v3 official streaming API.
          </span>
          <span>Licensed & permitted under MP3Quran official developer terms.</span>
        </div>
      </div>

      <AddToPlaylistModal
        track={playlistModalTrack}
        isOpen={!!playlistModalTrack}
        onClose={() => setPlaylistModalTrack(null)}
      />
    </AppShell>
  );
}
