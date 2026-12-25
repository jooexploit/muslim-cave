'use client';

import React, { useState, useEffect, useTransition, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams, useRouter } from 'next/navigation';
import type {
  PublicAudioItem,
  Creator,
  AudioSeries,
  Category,
  CanonicalSurah,
  QuranReciterCard,
  PublicRadioStation,
  PaginatedResponse,
  BrowseSection,
} from '@muslim-cave/types';
import { getAudioItems } from '@/services/audio-items';
import { getCreators } from '@/services/creators';
import { getSeriesList } from '@/services/series';
import { getCategories } from '@/services/categories';
import { searchQuranCatalog } from '@/services/quran';
import { getRadioStations } from '@/services/radio-stations';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { RadioArtwork } from '@/components/artwork/RadioArtwork';
import { BidiText } from '@/components/common/BidiText';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';
import { CategoryBrowseGrid } from '@/components/home/CategoryBrowseGrid';
import { RecitersShelf } from '@/components/home/RecitersShelf';
import { CuratedCollectionsShelf } from '@/components/home/CuratedCollectionsShelf';
import { CuratedSeriesShelf } from '@/components/home/CuratedSeriesShelf';
import { RecentlyAddedCarousel } from '@/components/home/RecentlyAddedCarousel';
import { EditorialFooter } from '@/components/home/EditorialFooter';
import { RadioStationCatalogView } from '@/components/radio/RadioStationCatalogView';
import { AudioTrackList } from '@/components/audio/AudioTrackList';
import { getCategoryArtworkPath } from '@/components/artwork';

const POPULAR_SEARCHES = [
  'Surah Al-Fatihah',
  'Al-Baqarah',
  'Al-Husary',
  'Al-Minshawi',
  'Tafsir',
  'Morning Adhkar',
  'Ruqyah',
  'Cairo Radio',
];

const SEARCH_HISTORY_KEY = 'muslim_cave_search_history';

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface ExploreViewProps {
  categories: Category[];
  initialAudioResult: PaginatedResponse<PublicAudioItem> | null;
  initialAudioError: string | null;
  creators: Creator[];
  seriesList: AudioSeries[];
  browseSections?: BrowseSection[];
  initialCategorySlug?: string | null;
  initialQuery?: string | null;
}

export function ExploreView({
  categories,
  initialAudioResult,
  initialAudioError,
  creators,
  seriesList,
  browseSections = [],
  initialCategorySlug = null,
  initialQuery = null,
}: ExploreViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Read URL query params
  const urlQuery = searchParams.get('q') || initialQuery || '';
  const urlCategorySlug = searchParams.get('category') || initialCategorySlug || '';

  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [filterType, setFilterType] = useState<
    'all' | 'surahs' | 'tracks' | 'reciters' | 'series' | 'categories' | 'radio'
  >('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<PublicAudioItem | null>(null);

  // Search Results State
  const [isSearching, setIsSearching] = useState(false);
  const [canonicalSurahs, setCanonicalSurahs] = useState<CanonicalSurah[]>([]);
  const [quranReciters, setQuranReciters] = useState<QuranReciterCard[]>([]);
  const [tracks, setTracks] = useState<PublicAudioItem[]>([]);
  const [matchedCreators, setMatchedCreators] = useState<Creator[]>([]);
  const [matchedSeries, setMatchedSeries] = useState<AudioSeries[]>([]);
  const [matchedCategories, setMatchedCategories] = useState<Category[]>([]);
  const [matchedRadioStations, setMatchedRadioStations] = useState<PublicRadioStation[]>([]);

  // Audio Player Context
  const {
    playTrack,
    currentTrack,
    isPlaying,
    playRadioStation,
    currentStation,
    isRadio,
    togglePlayPause,
  } = useAudioPlayer();
  const { isFavorite, toggleFavorite } = useLibrary();

  // Find active category if selected
  const activeCategory = useMemo(() => {
    if (!urlCategorySlug) return null;
    return (
      categories.find(
        (c) => c.slug === urlCategorySlug || c.id === urlCategorySlug
      ) || null
    );
  }, [urlCategorySlug, categories]);

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SEARCH_HISTORY_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.slice(0, 8));
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const saveRecentSearch = useCallback((term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    try {
      setRecentSearches((prev) => {
        const updated = [
          trimmed,
          ...prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase()),
        ].slice(0, 8);
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
        return updated;
      });
    } catch {
      // Ignore
    }
  }, []);

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch {
      // Ignore
    }
  };

  // Sync state if URL query changes
  useEffect(() => {
    const q = searchParams.get('q') || '';
    setQuery(q);
    setDebouncedQuery(q);
  }, [searchParams]);

  // Debounce search query (~250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      if (query.trim()) {
        saveRecentSearch(query.trim());
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, saveRecentSearch]);

  // Execute Search Query
  useEffect(() => {
    if (!debouncedQuery) {
      setCanonicalSurahs([]);
      setQuranReciters([]);
      setTracks([]);
      setMatchedCreators([]);
      setMatchedSeries([]);
      setMatchedCategories([]);
      setMatchedRadioStations([]);
      setIsSearching(false);
      return;
    }

    let isMounted = true;
    setIsSearching(true);
    const term = debouncedQuery.toLowerCase();

    Promise.all([
      searchQuranCatalog(debouncedQuery),
      getAudioItems({ search: debouncedQuery, limit: 30 }),
      getCreators(),
      getSeriesList(),
      getCategories(),
      getRadioStations({ q: debouncedQuery }),
    ])
      .then(([quranRes, audioRes, creatorsRes, seriesRes, catRes, radioRes]) => {
        if (!isMounted) return;

        // 1. Quran Surahs & Quran Reciters
        setCanonicalSurahs(quranRes.data?.surahs || []);
        setQuranReciters(quranRes.data?.reciters || []);

        // 2. Audio Items / Tracks (Deduplicated)
        const quranTracks = quranRes.data?.tracks || [];
        const generalTracks = audioRes.data?.items || [];
        const seenIds = new Set<string>();
        const mergedTracks: PublicAudioItem[] = [];

        for (const t of [...quranTracks, ...generalTracks]) {
          if (!seenIds.has(t.id)) {
            seenIds.add(t.id);
            mergedTracks.push(t);
          }
        }
        setTracks(mergedTracks);

        // 3. Creators / Scholars
        const allCreators = creatorsRes.data || [];
        setMatchedCreators(
          allCreators.filter(
            (c) =>
              c.name.toLowerCase().includes(term) ||
              (c.nameAr && c.nameAr.includes(term)) ||
              (c.bio && c.bio.toLowerCase().includes(term))
          )
        );

        // 4. Series
        const allSeries = seriesRes.data || [];
        setMatchedSeries(
          allSeries.filter(
            (s) =>
              s.title.toLowerCase().includes(term) ||
              (s.titleAr && s.titleAr.includes(term)) ||
              (s.description && s.description.toLowerCase().includes(term))
          )
        );

        // 5. Categories
        const allCats = catRes.data || [];
        setMatchedCategories(
          allCats.filter(
            (cat) =>
              cat.name.toLowerCase().includes(term) ||
              (cat.nameAr && cat.nameAr.includes(term))
          )
        );

        // 6. Radio Stations
        setMatchedRadioStations(radioRes.data || []);
      })
      .catch((err) => {
        console.error('[Explore Search] Error querying catalog:', err);
      })
      .finally(() => {
        if (isMounted) setIsSearching(false);
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedQuery]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (val.trim()) {
        params.set('q', val.trim());
      } else {
        params.delete('q');
      }
      const newQueryString = params.toString();
      router.replace(newQueryString ? `/explore?${newQueryString}` : '/explore');
    });
  };

  const handleSelectQuickQuery = (term: string) => {
    setQuery(term);
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('q', term);
      router.replace(`/explore?${params.toString()}`);
    });
  };

  const handleClearQuery = () => {
    setQuery('');
    setDebouncedQuery('');
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('q');
      const newQueryString = params.toString();
      router.replace(newQueryString ? `/explore?${newQueryString}` : '/explore');
    });
    searchInputRef.current?.focus();
  };

  const handleSelectCategory = (catSlugOrId: string) => {
    const matched = categories.find((c) => c.id === catSlugOrId || c.slug === catSlugOrId);
    const slug = matched ? matched.slug : catSlugOrId;
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('category', slug);
      // When picking a category, clear search query for clean discovery
      params.delete('q');
      setQuery('');
      setDebouncedQuery('');
      router.push(`/explore?${params.toString()}`);
    });
  };

  const handleClearCategory = () => {
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('category');
      params.delete('categoryId');
      const newQueryString = params.toString();
      router.push(newQueryString ? `/explore?${newQueryString}` : '/explore');
    });
  };

  const topResult = tracks[0] || null;
  const hasResults =
    canonicalSurahs.length > 0 ||
    quranReciters.length > 0 ||
    tracks.length > 0 ||
    matchedCreators.length > 0 ||
    matchedSeries.length > 0 ||
    matchedCategories.length > 0 ||
    matchedRadioStations.length > 0;

  const filterChips = [
    { id: 'all', label: 'All Results' },
    ...(canonicalSurahs.length > 0
      ? [{ id: 'surahs', label: `Surahs (${canonicalSurahs.length})` }]
      : []),
    ...(matchedRadioStations.length > 0
      ? [{ id: 'radio', label: `Radio (${matchedRadioStations.length})` }]
      : []),
    {
      id: 'reciters',
      label: `Reciters (${quranReciters.length || matchedCreators.length})`,
    },
    { id: 'tracks', label: `Tracks (${tracks.length})` },
    ...(matchedSeries.length > 0
      ? [{ id: 'series', label: `Series (${matchedSeries.length})` }]
      : []),
    ...(matchedCategories.length > 0
      ? [{ id: 'categories', label: `Categories (${matchedCategories.length})` }]
      : []),
  ];

  const isRadioCategory =
    activeCategory?.contentKind === 'RADIO_STATIONS' ||
    activeCategory?.layoutType === 'RADIO_STATIONS' ||
    activeCategory?.slug === 'islamic-radio';

  const initialTracks = initialAudioResult?.items ?? [];

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-6 sm:space-y-8 select-none text-foreground">
      {/* ============================================================== */}
      {/* 1. EXPLORE HEADER (Compact, editorial, restrained)            */}
      {/* ============================================================== */}
      <div className="space-y-1">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Explore
          </h1>
          <p
            dir="rtl"
            lang="ar"
            className="font-arabic text-emerald-400 font-semibold text-xs sm:text-sm"
          >
            <BidiText dir="rtl">استكشف رحاب التلاوات والدروس والبرامج</BidiText>
          </p>
        </div>
        <p className="text-xs sm:text-sm text-[#a3a3a3] max-w-2xl leading-relaxed">
          Discover Quran recitations, lectures, podcasts, and Islamic audio.
        </p>
      </div>

      {/* ============================================================== */}
      {/* 2. INTEGRATED SEARCH BAR (Full-width, prominent, native)      */}
      {/* ============================================================== */}
      <div className="relative max-w-3xl">
        <div className="absolute inset-y-0 start-0 flex items-center ps-4 pointer-events-none text-foreground-muted">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        <input
          ref={searchInputRef}
          type="search"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Search audio or reciters"
          className="w-full h-12 ps-11 pe-12 bg-[#181818] hover:bg-[#1e1e1e] focus:bg-[#222222] border border-[#262626] focus:border-brand-green text-sm sm:text-base text-white placeholder-foreground-muted rounded-xl outline-none transition-all shadow-inset-border focus-visible:ring-2 focus-visible:ring-brand-green/30"
          aria-label="Search Islamic audio catalog"
        />

        {query && (
          <button
            type="button"
            onClick={handleClearQuery}
            className="absolute inset-y-0 end-0 pe-4 flex items-center text-foreground-muted hover:text-white transition-colors"
            aria-label="Clear search input"
          >
            <span className="w-5 h-5 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center text-xs">
              ✕
            </span>
          </button>
        )}
      </div>

      {/* ============================================================== */}
      {/* SCENARIO A: LIVE SEARCH ACTIVE (debouncedQuery is not empty)   */}
      {/* ============================================================== */}
      {debouncedQuery ? (
        <div className="space-y-6 sm:space-y-8">
          {/* Filter Chips Bar */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterType(chip.id as typeof filterType)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors flex-shrink-0 ${
                  filterType === chip.id
                    ? 'bg-white text-black'
                    : 'bg-[#181818] text-[#a3a3a3] hover:text-white hover:bg-[#222222] border border-[#262626]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Search Loading Indicator */}
          {isSearching && (
            <div className="flex items-center gap-2.5 text-sm text-foreground-muted py-4">
              <div className="w-4 h-4 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
              <span>Searching audio sanctuary...</span>
            </div>
          )}

          {/* Search Results Content */}
          {!isSearching && (
            <>
              {!hasResults ? (
                <div className="text-center py-16 px-4 border border-dashed border-[#282828] rounded-2xl max-w-xl mx-auto space-y-3">
                  <div className="w-12 h-12 rounded-full bg-[#181818] text-foreground-muted flex items-center justify-center mx-auto">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    No results found for &ldquo;{debouncedQuery}&rdquo;
                  </h3>
                  <p className="text-xs text-[#a3a3a3] leading-relaxed max-w-md mx-auto">
                    Please check your spelling, try broader keywords, or explore
                    popular reciters and categories below.
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center gap-2">
                    {POPULAR_SEARCHES.slice(0, 5).map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => handleSelectQuickQuery(term)}
                        className="px-3 py-1 rounded-full bg-[#1e1e1e] hover:bg-[#262626] text-xs font-semibold text-[#a3a3a3] hover:text-white border border-[#2e2e2e]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-8 sm:space-y-10">
                  {/* 1. Quran Surahs Results */}
                  {(filterType === 'all' || filterType === 'surahs') &&
                    canonicalSurahs.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-bold text-white flex items-center gap-2">
                            <span>Noble Quran Surahs</span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 text-xs font-mono font-bold border border-emerald-800/40">
                              {canonicalSurahs.length}
                            </span>
                          </h2>
                          <Link
                            href="/surahs"
                            className="text-xs text-brand-green hover:underline font-semibold"
                          >
                            All 114 Surahs →
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                          {canonicalSurahs.map((surah) => (
                            <Link
                              key={surah.number}
                              href={`/surahs/${surah.number}`}
                              className="group flex items-center justify-between p-3.5 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] hover:border-emerald-600/40 transition-all shadow-sm"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-lg bg-emerald-950/70 border border-emerald-600/30 text-emerald-400 flex items-center justify-center font-mono font-bold text-xs group-hover:bg-emerald-600 group-hover:text-black transition-colors flex-shrink-0">
                                  {String(surah.number).padStart(3, '0')}
                                </div>
                                <div className="min-w-0">
                                  <h3 className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                                    {surah.name}
                                  </h3>
                                  <p className="text-xs text-[#a3a3a3] truncate">
                                    {surah.englishTranslation} • {surah.ayahTotal} ayahs
                                  </p>
                                </div>
                              </div>
                              <div className="text-end ps-2 flex-shrink-0">
                                <span
                                  dir="rtl"
                                  lang="ar"
                                  className="text-sm font-bold text-emerald-400 font-arabic"
                                >
                                  {surah.nameAr}
                                </span>
                                <span className="block text-[9px] text-[#737373] uppercase tracking-wider">
                                  {surah.makkia ? 'Meccan' : 'Medinan'}
                                </span>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* 2. Islamic Live Radio Results */}
                  {(filterType === 'all' || filterType === 'radio') &&
                    matchedRadioStations.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-bold text-white flex items-center gap-2">
                            <span>Islamic Live Radio</span>
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-950/60 text-red-400 text-xs font-mono font-bold border border-red-800/40">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                              LIVE ({matchedRadioStations.length})
                            </span>
                          </h2>
                          <button
                            type="button"
                            onClick={() => handleSelectCategory('islamic-radio')}
                            className="text-xs text-brand-green hover:underline font-semibold"
                          >
                            Browse All Stations →
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                          {matchedRadioStations.map((station) => {
                            const isThisStation =
                              isRadio && currentStation?.id === station.id;
                            const isStationPlaying = isThisStation && isPlaying;

                            return (
                              <div
                                key={station.id}
                                className={`group p-3.5 rounded-xl bg-[#181818] hover:bg-[#202020] border transition-all shadow-sm flex items-center justify-between gap-3 ${
                                  isThisStation
                                    ? 'border-brand-green/60 ring-1 ring-brand-green/30'
                                    : 'border-[#262626] hover:border-[#383838]'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 relative">
                                    <RadioArtwork
                                      station={station}
                                      size="sm"
                                      aspectRatio="square"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className="text-sm font-bold text-white group-hover:text-brand-green transition-colors truncate">
                                      {station.name}
                                    </h3>
                                    {station.nameAr && (
                                      <p
                                        dir="rtl"
                                        lang="ar"
                                        className="text-xs text-[#a3a3a3] font-arabic truncate"
                                      >
                                        {station.nameAr}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isThisStation) {
                                      togglePlayPause();
                                    } else {
                                      playRadioStation(station);
                                    }
                                  }}
                                  className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 ${
                                    isStationPlaying
                                      ? 'bg-brand-green text-black shadow-md'
                                      : 'bg-[#222222] hover:bg-white text-white hover:text-black border border-[#333333]'
                                  }`}
                                  aria-label={
                                    isStationPlaying
                                      ? `Pause ${station.name}`
                                      : `Play ${station.name}`
                                  }
                                >
                                  {isStationPlaying ? (
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 24 24"
                                      fill="currentColor"
                                    >
                                      <rect x="6" y="4" width="4" height="16" />
                                      <rect x="14" y="4" width="4" height="16" />
                                    </svg>
                                  ) : (
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 24 24"
                                      fill="currentColor"
                                      className="ml-0.5"
                                    >
                                      <polygon points="5 3 19 12 5 21 5 3" />
                                    </svg>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* 3. Top Highlight Result + Audio Tracks List */}
                  {(filterType === 'all' || filterType === 'tracks') &&
                    topResult && (
                      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                        {filterType === 'all' && (
                          <div className="lg:col-span-2 space-y-3">
                            <h2 className="text-base font-bold text-white">
                              Top Result
                            </h2>
                            <div
                              onClick={() => playTrack(topResult, tracks)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  playTrack(topResult, tracks);
                                }
                              }}
                              className="group p-5 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] hover:border-[#383838] transition-all duration-200 shadow-md cursor-pointer flex flex-col justify-between h-[230px]"
                            >
                              <AudioArtwork track={topResult} size="md" />

                              <div className="space-y-1">
                                <h3 className="text-lg font-extrabold text-white group-hover:text-brand-green transition-colors truncate">
                                  <BidiText>{topResult.title}</BidiText>
                                </h3>
                                {topResult.titleAr && (
                                  <p
                                    dir="rtl"
                                    lang="ar"
                                    className="text-xs font-semibold text-[#a3a3a3] font-arabic truncate"
                                  >
                                    {topResult.titleAr}
                                  </p>
                                )}
                                <div className="flex items-center gap-2 pt-1 text-xs text-[#737373]">
                                  <span className="px-2 py-0.5 rounded-full bg-[#242424] text-brand-green font-bold text-[9px] uppercase">
                                    Audio
                                  </span>
                                  <span>•</span>
                                  <span className="truncate">
                                    {topResult.creator?.name || 'Recitation'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Matching Tracks List */}
                        <div
                          className={
                            filterType === 'all'
                              ? 'lg:col-span-3 space-y-3'
                              : 'lg:col-span-5 space-y-3'
                          }
                        >
                          <h2 className="text-base font-bold text-white">
                            Audio Tracks ({tracks.length})
                          </h2>
                          <div className="space-y-1">
                            {tracks
                              .slice(0, filterType === 'all' ? 5 : 25)
                              .map((track, idx) => {
                                const isCurrent =
                                  currentTrack?.id === track.id && isPlaying;
                                const isFav = isFavorite(track.id);

                                return (
                                  <div
                                    key={track.id}
                                    onClick={() => playTrack(track, tracks)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        playTrack(track, tracks);
                                      }
                                    }}
                                    className="group flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[#1f1f1f] transition-colors cursor-pointer"
                                  >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <span className="w-6 text-center text-xs font-mono text-[#737373] flex-shrink-0">
                                        {idx + 1}
                                      </span>
                                      <AudioArtwork track={track} size="xs" />
                                      <div className="min-w-0 flex-1">
                                        <h4
                                          className={`text-sm font-bold truncate ${
                                            isCurrent
                                              ? 'text-brand-green'
                                              : 'text-white group-hover:text-brand-green'
                                          }`}
                                        >
                                          <BidiText>{track.title}</BidiText>
                                        </h4>
                                        <p className="text-xs text-[#a3a3a3] truncate mt-0.5">
                                          {track.creator?.name || 'Islamic Audio'}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-3 flex-shrink-0">
                                      <span className="text-xs font-mono text-[#737373]">
                                        {formatDuration(
                                          track.audioSource?.durationSeconds
                                        )}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleFavorite(track);
                                        }}
                                        aria-label={
                                          isFav ? 'Remove favorite' : 'Add favorite'
                                        }
                                        className={`p-1.5 rounded-full ${
                                          isFav
                                            ? 'text-brand-green'
                                            : 'text-[#737373] hover:text-white'
                                        }`}
                                      >
                                        <svg
                                          width="14"
                                          height="14"
                                          viewBox="0 0 24 24"
                                          fill={isFav ? 'currentColor' : 'none'}
                                          stroke="currentColor"
                                          strokeWidth="2"
                                        >
                                          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                                        </svg>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setPlaylistModalTrack(track);
                                        }}
                                        title="Add to playlist"
                                        aria-label="Add to playlist"
                                        className="p-1.5 rounded-full text-[#737373] hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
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
                          </div>
                        </div>
                      </div>
                    )}

                  {/* 4. Reciters & Scholars Results */}
                  {(filterType === 'all' || filterType === 'reciters') &&
                    (quranReciters.length > 0 || matchedCreators.length > 0) && (
                      <div className="space-y-3">
                        <h2 className="text-base font-bold text-white flex items-center gap-2">
                          <span>Reciters & Speakers</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#181818] text-brand-green text-xs font-mono font-bold">
                            {quranReciters.length || matchedCreators.length}
                          </span>
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                          {(quranReciters.length > 0
                            ? quranReciters
                            : matchedCreators
                          ).map((c: any) => {
                            const hasComplete =
                              c.hasCompleteMushaf ||
                              (c.completeMushafCount &&
                                c.completeMushafCount > 0);
                            return (
                              <Link
                                key={c.id}
                                href={`/creators/${c.slug}`}
                                className="group p-3.5 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] hover:border-[#383838] flex flex-col items-center text-center transition-all shadow-sm"
                              >
                                <div className="relative mb-2.5 group-hover:scale-105 transition-transform">
                                  <div className="w-16 h-16 rounded-full overflow-hidden bg-[#242424] text-brand-green flex items-center justify-center font-black text-xl border border-brand-green/30">
                                    {c.avatarUrl ? (
                                      <Image
                                        src={c.avatarUrl}
                                        alt={c.name}
                                        width={64}
                                        height={64}
                                        className="w-full h-full object-cover"
                                        unoptimized
                                      />
                                    ) : (
                                      c.name.charAt(0)
                                    )}
                                  </div>
                                  {hasComplete && (
                                    <div
                                      className="absolute -bottom-1 -end-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-black text-[8px] font-extrabold shadow"
                                      title="Complete 114 Surahs Mushaf"
                                    >
                                      114
                                    </div>
                                  )}
                                </div>
                                <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-brand-green truncate max-w-full">
                                  {c.name}
                                </h3>
                                {c.nameAr && (
                                  <p
                                    dir="rtl"
                                    lang="ar"
                                    className="text-[11px] text-[#a3a3a3] font-arabic truncate max-w-full mt-0.5"
                                  >
                                    {c.nameAr}
                                  </p>
                                )}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* 5. Series & Podcasts Results */}
                  {(filterType === 'all' || filterType === 'series') &&
                    matchedSeries.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-base font-bold text-white">
                          Curated Series & Podcasts
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {matchedSeries.map((s) => (
                            <Link
                              key={s.id}
                              href={`/series/${s.slug}`}
                              className="group p-3 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] flex gap-3 transition-all"
                            >
                              <AudioArtwork
                                coverImageUrl={s.coverImageUrl}
                                title={s.title}
                                size="md"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="text-[9px] uppercase font-bold text-brand-green">
                                  {s.type ? s.type.replace('_', ' ') : 'SERIES'}
                                </span>
                                <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-brand-green truncate mt-0.5">
                                  {s.title}
                                </h3>
                                <p className="text-[11px] text-[#a3a3a3] mt-0.5 truncate">
                                  By {s.creator?.name || 'Muslim Cave'}
                                </p>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* 6. Categories Results */}
                  {(filterType === 'all' || filterType === 'categories') &&
                    matchedCategories.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-base font-bold text-white">
                          Matching Categories
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                          {matchedCategories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleSelectCategory(cat.slug)}
                              className="p-3.5 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] hover:border-[#383838] text-start block transition-all"
                            >
                              <h3 className="text-xs sm:text-sm font-bold text-white hover:text-brand-green">
                                {cat.name}
                              </h3>
                              {cat.nameAr && (
                                <p
                                  dir="rtl"
                                  lang="ar"
                                  className="text-[11px] text-emerald-400 font-arabic mt-1"
                                >
                                  {cat.nameAr}
                                </p>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </>
          )}
        </div>
      ) : activeCategory ? (
        /* ============================================================== */
        /* SCENARIO B: CATEGORY CONTEXT ACTIVE (user selected a category) */
        /* ============================================================== */
        <div className="space-y-6 sm:space-y-8">
          {/* Category Focused Header Card */}
          <div className="relative overflow-hidden rounded-xl bg-[#181818] border border-[#262626] p-4 sm:p-6 shadow-sm">
            <div className="absolute inset-0 z-0 opacity-15 overflow-hidden">
              <Image
                src={getCategoryArtworkPath(activeCategory)}
                alt={activeCategory.name}
                fill
                unoptimized
                className="w-full h-full object-cover blur-sm"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#181818] via-[#181818]/90 to-transparent" />
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#121212] border border-white/10 flex-shrink-0 shadow">
                  <Image
                    src={getCategoryArtworkPath(activeCategory)}
                    alt={activeCategory.name}
                    fill
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-brand-green/20 text-brand-green border border-brand-green/30">
                      Category
                    </span>
                    {activeCategory.nameAr && (
                      <span
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-xs font-bold text-emerald-400"
                      >
                        {activeCategory.nameAr}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg sm:text-2xl font-bold text-white tracking-tight truncate">
                    {activeCategory.name}
                  </h2>

                  <p className="text-xs text-[#a3a3a3] max-w-xl truncate">
                    {activeCategory.description ||
                      'Discover authentic recitations, lessons, and thematic audio in this category.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClearCategory}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#242424] hover:bg-[#2e2e2e] text-xs font-semibold text-white transition-colors border border-[#333333] active:scale-95 flex-shrink-0"
              >
                <span>Back to All Categories</span>
                <span>✕</span>
              </button>
            </div>
          </div>

          {/* Focused Category Content: Radio or Audio Tracks */}
          <div className="space-y-4">
            {isRadioCategory ? (
              <RadioStationCatalogView categorySlug={activeCategory.slug} />
            ) : (
              <AudioTrackList
                initialData={initialAudioResult}
                initialError={initialAudioError}
                categoryId={activeCategory.id}
                pageSize={12}
              />
            )}
          </div>
        </div>
      ) : (
        /* ============================================================== */
        /* SCENARIO C: DEFAULT EXPLORE DISCOVERY (Clean, Organized, Hero) */
        /* ============================================================== */
        <div className="space-y-8 sm:space-y-12">
          {/* Quick Suggestions & Recent Searches */}
          <div className="space-y-3">
            {recentSearches.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                    Recent Searches
                  </span>
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-[11px] text-[#737373] hover:text-white hover:underline"
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleSelectQuickQuery(term)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181818] hover:bg-[#202020] text-xs font-medium text-white border border-[#262626] hover:border-brand-green/40 transition-colors active:scale-95"
                    >
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className="text-[#737373]"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Popular Topics Pill Bar */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                Popular Topics
              </span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleSelectQuickQuery(term)}
                    className="min-h-11 px-3 py-1.5 rounded-full bg-[#161616] hover:bg-[#202020] text-xs font-medium text-[#a3a3a3] hover:text-white border border-[#262626] transition-colors active:scale-95"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 1: Explore Categories (Unified image-based grid) */}
          <CategoryBrowseGrid
            categories={categories}
            showBrowseAll={false}
            title="Browse Categories"
            onSelectCategory={handleSelectCategory}
          />

          {/* Section 2: Renowned Quran Reciters & Scholars */}
          {creators && creators.length > 0 && (
            <RecitersShelf creators={creators} showSeeAll={false} />
          )}

          {/* Section 3: Curated Devotional Themes & Collections */}
          <CuratedCollectionsShelf adminSections={browseSections} />

          {/* Section 4: Curated Series & Podcasts (Only shown if published content exists) */}
          {seriesList && seriesList.length > 0 && (
            <CuratedSeriesShelf seriesList={seriesList} showSeeAll={false} />
          )}

          {/* Section 5: Recently Added / Featured Audio (Compact Shelf) */}
          {initialTracks.length > 0 && (
            <RecentlyAddedCarousel tracks={initialTracks} />
          )}

          {/* Section 6: Minimalist Editorial Footer */}
          <EditorialFooter />
        </div>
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
