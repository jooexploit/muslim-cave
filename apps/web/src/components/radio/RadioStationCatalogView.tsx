'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { PublicRadioStation } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { BidiText } from '@/components/common/BidiText';
import { RadioArtwork } from '@/components/artwork/RadioArtwork';
import { getRadioStations } from '@/services/radio-stations';

export interface RadioStationCatalogViewProps {
  categorySlug?: string;
  initialStations?: PublicRadioStation[];
}

export function RadioStationCatalogView({
  categorySlug,
  initialStations,
}: RadioStationCatalogViewProps) {
  const [stations, setStations] = useState<PublicRadioStation[]>(initialStations || []);
  const [isLoading, setIsLoading] = useState<boolean>(!initialStations);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');

  const {
    currentStation,
    isRadio,
    isPlaying,
    isLoading: isPlayerLoading,
    playRadioStation,
    togglePlayPause,
  } = useAudioPlayer();

  // Load stations if not provided initially
  useEffect(() => {
    let isCancelled = false;

    async function loadStations() {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await getRadioStations({ categorySlug });
      if (!isCancelled) {
        if (res.error) {
          setErrorMessage(res.error);
        } else {
          setStations(res.data);
        }
        setIsLoading(false);
      }
    }

    if (!initialStations || initialStations.length === 0) {
      loadStations();
    }
    return () => {
      isCancelled = true;
    };
  }, [categorySlug, initialStations]);

  // Extract available countries
  const availableCountries = useMemo(() => {
    const map = new Map<string, { code: string; name: string; nameAr?: string }>();
    stations.forEach((s) => {
      if (s.countryCode && !map.has(s.countryCode)) {
        map.set(s.countryCode, {
          code: s.countryCode,
          name: s.countryName || s.countryCode,
          nameAr: s.countryNameAr || undefined,
        });
      }
    });
    return Array.from(map.values());
  }, [stations]);

  // Filter stations based on search query and country
  const filteredStations = useMemo(() => {
    let result = stations;

    if (selectedCountry !== 'ALL') {
      result = result.filter((s) => s.countryCode === selectedCountry);
    }

    if (searchQuery.trim().length > 0) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.nameAr && s.nameAr.toLowerCase().includes(q)) ||
          s.broadcasterName.toLowerCase().includes(q) ||
          (s.city && s.city.toLowerCase().includes(q)) ||
          (s.countryName && s.countryName.toLowerCase().includes(q)),
      );
    }

    return result;
  }, [stations, selectedCountry, searchQuery]);

  // Top featured station (Holy Quran Radio Cairo)
  const featuredStation = useMemo(() => {
    return stations.find((s) => s.isFeatured) || stations[0] || null;
  }, [stations]);

  // Other stations excluding the featured hero station to avoid duplicate cards on mobile
  const otherStations = useMemo(() => {
    if (!featuredStation || searchQuery.trim().length > 0 || selectedCountry !== 'ALL') {
      return filteredStations;
    }
    return filteredStations.filter((s) => s.id !== featuredStation.id);
  }, [filteredStations, featuredStation, searchQuery, selectedCountry]);

  const handlePlayStation = (station: PublicRadioStation) => {
    if (isRadio && currentStation?.id === station.id) {
      togglePlayPause();
    } else {
      playRadioStation(station);
    }
  };

  const isFeaturedPlaying =
    isRadio && currentStation?.id === featuredStation?.id && isPlaying;
  const isFeaturedLoading =
    isRadio && currentStation?.id === featuredStation?.id && isPlayerLoading;

  return (
    <div className="space-y-4 sm:space-y-6 select-none max-w-full">
      {/* ============================================================== */}
      {/* 1. MOBILE-NATIVE SEARCH BAR & QUICK FILTERS                   */}
      {/* ============================================================== */}
      <div className="space-y-2.5">
        <div className="relative w-full">
          <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-white/40">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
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
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search radio stations (Cairo, القرآن)..."
            // Mobile-first rule: text-base on mobile prevents iOS Safari auto-zoom
            className="w-full h-11 ps-10 pe-10 text-base sm:text-xs bg-[#1a1a1a] border border-[#2c2c2c] hover:border-[#383838] focus:border-brand-green focus:ring-1 focus:ring-brand-green/30 rounded-xl text-white placeholder-white/40 focus:outline-none transition-colors shadow-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 end-0 pe-3.5 flex items-center text-white/40 hover:text-white"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Optional Country Filter Chips (when multiple countries exist) */}
        {availableCountries.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedCountry('ALL')}
              className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded-full transition-all flex-shrink-0 active:scale-95 ${
                selectedCountry === 'ALL'
                  ? 'bg-white text-black font-bold'
                  : 'bg-[#1e1e1e] text-white/70 hover:text-white border border-[#2a2a2a]'
              }`}
            >
              All Countries
            </button>
            {availableCountries.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setSelectedCountry(c.code)}
                className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded-full transition-all flex-shrink-0 active:scale-95 ${
                  selectedCountry === c.code
                    ? 'bg-brand-green text-black font-bold'
                    : 'bg-[#1e1e1e] text-white/70 hover:text-white border border-[#2a2a2a]'
                }`}
              >
                {c.name} {c.nameAr ? `(${c.nameAr})` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 2. LOADING SKELETON                                            */}
      {/* ============================================================== */}
      {isLoading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-56 bg-[#181818] border border-[#262626] rounded-2xl" />
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. ERROR STATE                                                 */}
      {/* ============================================================== */}
      {errorMessage && (
        <div className="p-4 bg-red-950/40 border border-red-800/50 rounded-xl text-center space-y-2">
          <p className="text-xs text-red-200">{errorMessage}</p>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              getRadioStations({ categorySlug }).then((res) => {
                if (res.error) setErrorMessage(res.error);
                else {
                  setStations(res.data);
                  setErrorMessage(null);
                }
                setIsLoading(false);
              });
            }}
            className="px-4 py-2 min-h-[44px] text-xs font-semibold bg-red-900/60 hover:bg-red-800 text-white rounded-lg transition-colors active:scale-95"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. MOBILE-FIRST FEATURED HERO CARD (Holy Quran Radio Cairo)     */}
      {/* Redesigned specifically for touchscreens and small devices     */}
      {/* ============================================================== */}
      {!isLoading && featuredStation && !searchQuery && selectedCountry === 'ALL' && (
        <section aria-labelledby="featured-station-heading" className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h2
              id="featured-station-heading"
              className="text-[11px] font-bold text-white/50 uppercase tracking-widest flex items-center gap-1.5"
            >
              <span>Featured Official Broadcaster</span>
              <span className="text-white/30">•</span>
              <span dir="rtl" lang="ar" className="font-arabic font-semibold">
                الإذاعة المميزة
              </span>
            </h2>
          </div>

          <div
            onClick={() => handlePlayStation(featuredStation)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                handlePlayStation(featuredStation);
              }
            }}
            className={`group relative overflow-hidden rounded-2xl p-4 sm:p-6 bg-[#161616] border ${
              isFeaturedPlaying
                ? 'border-brand-green/80 ring-1 ring-brand-green/30 shadow-xl shadow-brand-green/10'
                : 'border-[#262626] hover:border-[#383838]'
            } transition-all duration-200 cursor-pointer active:scale-[0.99]`}
            style={{ touchAction: 'manipulation' }}
          >
            {/* Ambient Radial Glow */}
            <div className="absolute -end-10 -top-10 w-48 h-48 rounded-full bg-brand-green/10 blur-3xl pointer-events-none" />

            {/* Top Meta Row: Live Status Pill & Broadcaster Origin */}
            <div className="flex items-center justify-between gap-2 mb-3.5 relative z-10">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/70 border border-red-500/40 text-red-400 text-[10px] font-mono font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>LIVE 24/7</span>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#a3a3a3]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/80 font-medium">
                  {featuredStation.countryName || 'Egypt'} • {featuredStation.city || 'Cairo'}
                </span>
                <span className="hidden sm:inline font-mono text-[10px] text-brand-green">
                  98.2 FM
                </span>
              </div>
            </div>

            {/* Center Content: Generous Artwork + Dual Script Titles */}
            <div className="flex items-center gap-3.5 sm:gap-5 relative z-10">
              {/* Station Artwork Badge */}
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0 rounded-xl overflow-hidden shadow-heavy border border-white/10 bg-neutral-900 group-hover:scale-[1.02] transition-transform">
                <RadioArtwork
                  station={featuredStation}
                  size="md"
                  aspectRatio="square"
                  className="w-full h-full object-cover"
                  priority
                />
              </div>

              {/* Station Titles & Broadcaster */}
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-base sm:text-xl font-extrabold text-white group-hover:text-brand-green transition-colors leading-tight line-clamp-1">
                  {featuredStation.name}
                </h3>

                {featuredStation.nameAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-sm sm:text-base font-bold font-arabic text-[#e5e5e5] line-clamp-1"
                  >
                    {featuredStation.nameAr}
                  </p>
                )}

                <p className="text-xs text-[#a3a3a3] truncate pt-0.5">
                  {featuredStation.broadcasterName}
                </p>

                <p className="hidden sm:block text-xs text-white/50 line-clamp-1 pt-0.5">
                  {featuredStation.description}
                </p>
              </div>
            </div>

            {/* Mobile-First Full-Width Play Bar */}
            <div className="mt-4 pt-3.5 border-t border-[#242424] relative z-10 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlayStation(featuredStation);
                }}
                disabled={isFeaturedLoading}
                aria-label={
                  isFeaturedPlaying
                    ? 'Pause Holy Quran Radio Cairo'
                    : 'Listen Live to Holy Quran Radio Cairo'
                }
                className={`w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2.5 font-bold text-sm tracking-wide transition-all shadow-md active:scale-[0.98] ${
                  isFeaturedPlaying
                    ? 'bg-neutral-800 text-brand-green border border-brand-green/40 hover:bg-neutral-750'
                    : 'bg-brand-green text-black hover:bg-white'
                }`}
              >
                {isFeaturedLoading ? (
                  <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                ) : isFeaturedPlaying ? (
                  <>
                    {/* Animated Equalizer Wave */}
                    <div className="flex items-center gap-1 h-3.5">
                      <span className="w-1 h-3.5 bg-brand-green animate-pulse rounded-full" />
                      <span className="w-1 h-2 bg-brand-green animate-pulse rounded-full" style={{ animationDelay: '150ms' }} />
                      <span className="w-1 h-3.5 bg-brand-green animate-pulse rounded-full" style={{ animationDelay: '300ms' }} />
                    </div>
                    <span>On Air • Pause Broadcast</span>
                    <span dir="rtl" lang="ar" className="font-arabic text-xs opacity-80">
                      (إيقاف مؤقت)
                    </span>
                  </>
                ) : (
                  <>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="ml-0.5"
                    >
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                    <span>Listen Live Now</span>
                    <span className="text-xs opacity-75 font-semibold">•</span>
                    <span dir="rtl" lang="ar" className="font-arabic text-xs font-semibold">
                      استمع الآن
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Subtle Legal Attribution Footer */}
            {featuredStation.publicAttribution && (
              <div className="mt-2 text-center sm:text-start">
                <p className="text-[10px] text-white/40 leading-normal line-clamp-1">
                  {featuredStation.publicAttribution}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* 5. SEARCH RESULTS OR OTHER BROADCASTERS (Deduplicated)         */}
      {/* Only rendered when there are additional stations or searching  */}
      {/* ============================================================== */}
      {!isLoading && (searchQuery.trim().length > 0 || otherStations.length > 0) && (
        <section aria-labelledby="all-stations-heading" className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between px-0.5">
            <h2
              id="all-stations-heading"
              className="text-[11px] font-bold text-white/50 uppercase tracking-widest"
            >
              {searchQuery
                ? `Search Results (${filteredStations.length})`
                : `Other Verified Broadcasters (${otherStations.length})`}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {(searchQuery.trim().length > 0 ? filteredStations : otherStations).map((station) => {
              const isCurrent = isRadio && currentStation?.id === station.id;
              const isStationPlaying = isCurrent && isPlaying;

              return (
                <div
                  key={station.id}
                  onClick={() => handlePlayStation(station)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      handlePlayStation(station);
                    }
                  }}
                  className={`group relative p-3 sm:p-3.5 rounded-xl bg-[#181818] hover:bg-[#202020] border ${
                    isCurrent
                      ? 'border-brand-green ring-1 ring-brand-green/40 shadow-lg'
                      : 'border-[#262626] hover:border-[#383838]'
                  } transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 active:scale-[0.98]`}
                  style={{ touchAction: 'manipulation' }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-neutral-900 border border-white/10">
                      <RadioArtwork
                        station={station}
                        size="sm"
                        aspectRatio="square"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold text-brand-green uppercase tracking-wider bg-brand-green/10 px-1.5 py-0.2 rounded border border-brand-green/20">
                          Live
                        </span>
                        <h4
                          className={`text-xs sm:text-sm font-bold truncate leading-tight ${
                            isCurrent
                              ? 'text-brand-green'
                              : 'text-white group-hover:text-brand-green'
                          } transition-colors`}
                        >
                          <BidiText>{station.name}</BidiText>
                        </h4>
                      </div>

                      {station.nameAr && (
                        <p
                          dir="rtl"
                          lang="ar"
                          className="text-[11px] font-semibold font-arabic text-[#d4d4d4] truncate"
                        >
                          {station.nameAr}
                        </p>
                      )}

                      <p className="text-[10px] text-white/50 truncate">
                        {station.broadcasterName}
                        {station.countryName ? ` • ${station.countryName}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Play Button with 44px minimum tap target */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayStation(station);
                    }}
                    aria-label={
                      isStationPlaying ? `Pause ${station.name}` : `Play ${station.name}`
                    }
                    className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 ${
                      isCurrent
                        ? 'bg-brand-green text-black shadow-md'
                        : 'bg-[#282828] hover:bg-white text-white hover:text-black border border-white/10'
                    }`}
                  >
                    {isStationPlaying ? (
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
      )}

      {/* ============================================================== */}
      {/* 6. BROADCAST STANDARDS & UPCOMING STATIONS BADGE               */}
      {/* Rendered when only the featured station is live at launch      */}
      {/* ============================================================== */}
      {!isLoading && !searchQuery && otherStations.length === 0 && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#141414] border border-[#222222] text-xs space-y-1.5 text-white/60">
          <div className="flex items-center gap-2 text-white font-semibold text-[11.5px]">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
            <span>Dedicated Islamic Broadcasters Only</span>
            <span className="text-white/30">•</span>
            <span dir="rtl" lang="ar" className="font-arabic text-white/70">
              إذاعات إسلامية معتمدة
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-white/45">
            Muslim Cave only hosts verified, rights-cleared continuous radio broadcasts from official Islamic media authorities. Additional official stations from Saudi Arabia, UAE, and Kuwait are in review.
          </p>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. EMPTY SEARCH RESULTS STATE                                  */}
      {/* ============================================================== */}
      {!isLoading && searchQuery.trim().length > 0 && filteredStations.length === 0 && (
        <div className="py-12 px-4 text-center rounded-2xl bg-[#161616] border border-[#262626] space-y-3">
          <div className="w-12 h-12 rounded-full bg-white/5 text-brand-green flex items-center justify-center mx-auto text-xl">
            📻
          </div>
          <h3 className="text-sm font-bold text-white">
            No matching radio stations found
          </h3>
          <p className="text-xs text-white/50 max-w-sm mx-auto leading-relaxed">
            No broadcast station matched &ldquo;{searchQuery}&rdquo;. Try searching by country name, city, or broadcaster.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCountry('ALL');
            }}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors active:scale-95"
          >
            Clear Search
          </button>
        </div>
      )}
    </div>
  );
}
