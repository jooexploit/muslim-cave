'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { AudioSeries } from '@muslim-cave/types';
import { AudioArtwork } from '@/components/common/AudioArtwork';

export interface SeriesGridProps {
  seriesList: AudioSeries[];
}

export function SeriesGrid({ seriesList }: SeriesGridProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'QURANIC_SERIES' | 'LECTURE_SERIES' | 'PODCAST'>('ALL');

  const filteredSeries = useMemo(() => {
    return seriesList.filter((series) => {
      // Type filter
      if (typeFilter !== 'ALL' && series.type !== typeFilter) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = series.title.toLowerCase().includes(q);
        const matchesTitleAr = series.titleAr ? series.titleAr.includes(q) : false;
        const matchesCreator = series.creator?.name
          ? series.creator.name.toLowerCase().includes(q)
          : false;

        return matchesTitle || matchesTitleAr || matchesCreator;
      }

      return true;
    });
  }, [seriesList, searchQuery, typeFilter]);

  return (
    <section aria-labelledby="all-series-heading" className="space-y-4 select-none">
      {/* 1. Header (No See All Button) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#242424] pb-3">
        <div>
          <h2
            id="all-series-heading"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Curated Series & Podcasts
          </h2>
          <p className="text-xs text-[#a3a3a3] mt-0.5">
            Structured thematic journeys, tafsir studies, and Islamic commentary.
          </p>
        </div>

        <div className="text-xs font-mono text-emerald-400">
          Showing {filteredSeries.length} of {seriesList.length}
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        {/* Search input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none text-[#737373]">
            <svg
              width="15"
              height="15"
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
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search series or speaker... / ابحث عن سلسلة أو شيخ"
            className="w-full h-10 ps-9 pe-8 bg-[#181818] hover:bg-[#202020] focus:bg-[#222222] border border-[#2e2e2e] focus:border-brand-green/60 text-xs sm:text-sm text-white placeholder-[#737373] rounded-xl outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 end-0 flex items-center pe-3 text-[#737373] hover:text-white"
            >
              ✕
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              typeFilter === 'ALL'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            All ({seriesList.length})
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('QURANIC_SERIES')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              typeFilter === 'QURANIC_SERIES'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            Quranic
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('LECTURE_SERIES')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              typeFilter === 'LECTURE_SERIES'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            Lectures
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('PODCAST')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              typeFilter === 'PODCAST'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            Podcasts
          </button>
        </div>
      </div>

      {/* 3. Empty State */}
      {filteredSeries.length === 0 && (
        <div className="p-8 text-center bg-[#181818] border border-[#282828] rounded-2xl space-y-2">
          <p className="text-sm font-semibold text-white">No series found matching your search</p>
          <p className="text-xs text-[#a3a3a3]">Try searching with a different keyword or clearing the filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTypeFilter('ALL');
            }}
            className="mt-2 px-4 py-1.5 rounded-full bg-[#242424] hover:bg-[#2c2c2c] text-xs font-bold text-white border border-[#383838]"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* 4. Full Responsive Grid / List on Mobile */}
      {filteredSeries.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredSeries.map((series) => {
            return (
              <Link
                key={series.id}
                href={`/series/${series.slug}`}
                className="group w-full flex items-center gap-3.5 p-3 rounded-2xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-brand-green/40 transition-all duration-200 shadow-sm active:scale-[0.98]"
              >
                {/* Cover Artwork (72x72 on mobile, 80x80 on desktop) */}
                <div className="w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-xl overflow-hidden flex-shrink-0 bg-[#242424] border border-white/5 relative">
                  <AudioArtwork
                    coverImageUrl={series.coverImageUrl}
                    title={series.title}
                    size="full"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                {/* Series Details */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#242424] text-brand-green border border-brand-green/20">
                      {series.type ? series.type.replace('_', ' ') : 'SERIES'}
                    </span>
                    {series.itemsCount !== undefined && (
                      <span className="text-[10.5px] font-mono text-[#737373]">
                        {series.itemsCount} {series.itemsCount === 1 ? 'part' : 'parts'}
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-white group-hover:text-brand-green transition-colors truncate leading-snug">
                    {series.title}
                  </h3>

                  {series.titleAr && (
                    <p dir="rtl" lang="ar" className="text-xs text-amber-200/90 font-arabic font-semibold truncate leading-tight">
                      {series.titleAr}
                    </p>
                  )}

                  <p className="text-xs text-[#a3a3a3] truncate pt-0.5">
                    {series.creator?.name ? `By ${series.creator.name}` : 'Curated Audio Series'}
                  </p>
                </div>

                {/* Right Arrow / Action button */}
                <div className="w-8 h-8 rounded-full bg-[#242424] group-hover:bg-brand-green text-[#737373] group-hover:text-black flex items-center justify-center transition-colors flex-shrink-0 me-1">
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
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
