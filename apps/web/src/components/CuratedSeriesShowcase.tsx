import React from 'react';
import Link from 'next/link';
import type { AudioSeries } from '@muslim-cave/types';
import { BidiText } from '@/components/common/BidiText';
import { SeriesArtwork } from '@/components/artwork';

export interface CuratedSeriesShowcaseProps {
  seriesList: AudioSeries[];
}

/**
 * CuratedSeriesShowcase (Server Component)
 * Highlights sequential audio recitations, multi-part lectures, and podcast series.
 */
export function CuratedSeriesShowcase({ seriesList }: CuratedSeriesShowcaseProps) {
  if (!seriesList || seriesList.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="curated-series-heading" className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-surface-elevated text-brand-green text-[10.5px] font-bold tracking-wider uppercase mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
            Curated Collections
          </div>
          <h2
            id="curated-series-heading"
            className="text-xl md:text-2xl font-bold tracking-tight text-white"
          >
            Curated Audio Series
          </h2>
          <p className="text-xs md:text-sm text-foreground-secondary mt-1">
            Sequential recitations and complete collections ordered by episodes.
          </p>
        </div>

        <span className="text-xs text-foreground-muted font-mono hidden sm:inline-block">
          {seriesList.length} {seriesList.length === 1 ? 'Series Available' : 'Series Available'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {seriesList.map((series) => (
          <Link
            key={series.id}
            href={`/series/${series.slug}`}
            className="group bg-surface hover:bg-surface-elevated border border-border-subtle hover:border-brand-green/60 rounded-xl overflow-hidden transition-all duration-150 flex flex-col justify-between shadow-sm hover:shadow-heavy card-lift active:scale-[0.98] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base"
          >
            {/* Widescreen 16:9 Series Artwork */}
            <div className="relative w-full overflow-hidden">
              <SeriesArtwork series={series} aspectRatio="wide" />

              {/* Floating Series Type Badge */}
              <div className="absolute top-3 left-3 z-10">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-background-base/80 backdrop-blur-md text-brand-green border border-brand-green/30">
                  {series.type.replace('_', ' ')}
                </span>
              </div>
            </div>

            <div className="p-5 flex flex-col justify-between flex-1">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  {series.itemsCount !== undefined && (
                    <span className="text-xs font-mono text-foreground-muted">
                      {series.itemsCount} {series.itemsCount === 1 ? 'Track' : 'Tracks'}
                    </span>
                  )}
                </div>

                <h3 className="text-base font-bold text-white group-hover:text-brand-green transition-colors leading-snug">
                  <BidiText>{series.title}</BidiText>
                </h3>
                {series.titleAr && (
                  <BidiText
                    dir="rtl"
                    lang="ar"
                    className="block text-xs font-semibold text-foreground-secondary mt-1 font-arabic"
                  >
                    {series.titleAr}
                  </BidiText>
                )}
                {series.description && (
                  <p className="text-xs text-foreground-secondary line-clamp-2 mt-2 leading-relaxed">
                    {series.description}
                  </p>
                )}
              </div>

              {series.creator && (
                <div className="flex items-center gap-2 mt-4 pt-3 border-t border-border-subtle/50 text-xs text-foreground-muted">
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
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <BidiText>{series.creator.name}</BidiText>
                </div>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
