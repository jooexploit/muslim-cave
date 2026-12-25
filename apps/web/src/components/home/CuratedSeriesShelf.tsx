'use client';

import React from 'react';
import Link from 'next/link';
import type { AudioSeries } from '@muslim-cave/types';
import { AudioArtwork } from '@/components/common/AudioArtwork';

export interface CuratedSeriesShelfProps {
  seriesList: AudioSeries[];
  onSeeAll?: () => void;
  showSeeAll?: boolean;
}

export function CuratedSeriesShelf({
  seriesList,
  onSeeAll,
  showSeeAll = true,
}: CuratedSeriesShelfProps) {
  if (!seriesList || seriesList.length === 0) return null;

  // Limit to top 4 series on home to keep the page crisp
  const displaySeries = seriesList.slice(0, 4);

  return (
    <section id="series" aria-labelledby="curated-series-heading" className="space-y-3 select-none">
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="curated-series-heading"
            className="text-base sm:text-xl font-bold text-white tracking-tight"
          >
            Series & Podcasts
          </h2>
        </div>

        {showSeeAll && (
          <div>
            {onSeeAll ? (
              <button
                type="button"
                onClick={onSeeAll}
                className="text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1 active:scale-95"
              >
                <span>See All</span>
                <span>→</span>
              </button>
            ) : (
              <Link
                href="/?tab=series"
                className="text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1"
              >
                <span>See All</span>
                <span>→</span>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Mobile: Horizontal Snap Rail | Desktop: Grid */}
      <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 overflow-x-auto sm:overflow-visible pb-2 sm:pb-0 snap-x snap-mandatory overscroll-x-contain touch-auto scrollbar-none">
        {displaySeries.map((series) => {
          return (
            <Link
              key={series.id}
              href={`/series/${series.slug}`}
              className="group flex sm:flex-col gap-3 p-3 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-[#383838] transition-all duration-200 shadow-sm w-72 sm:w-auto flex-shrink-0 sm:flex-shrink snap-start active:scale-[0.98]"
            >
              {/* Cover Artwork */}
              <div className="w-16 h-16 sm:w-full sm:aspect-square rounded-lg overflow-hidden flex-shrink-0 bg-[#242424] relative">
                <AudioArtwork
                  coverImageUrl={series.coverImageUrl}
                  title={series.title}
                  size="full"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              {/* Series Details */}
              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#242424] text-brand-green border border-brand-green/20">
                      {series.type ? series.type.replace('_', ' ') : 'SERIES'}
                    </span>
                    {series.itemsCount !== undefined && (
                      <span className="text-[10px] font-mono text-[#737373]">
                        {series.itemsCount} {series.itemsCount === 1 ? 'part' : 'parts'}
                      </span>
                    )}
                  </div>

                  <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-brand-green transition-colors truncate leading-snug pt-0.5">
                    {series.title}
                  </h3>

                  {series.titleAr && (
                    <p dir="rtl" lang="ar" className="text-[11px] text-[#a3a3a3] font-arabic truncate">
                      {series.titleAr}
                    </p>
                  )}
                </div>

                {/* Creator Attribution */}
                <div className="pt-1 text-[10px] text-[#737373] truncate">
                  {series.creator?.name ? series.creator.name : 'Curated'}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
