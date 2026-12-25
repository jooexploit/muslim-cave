'use client';

import React from 'react';
import Link from 'next/link';
import type { Creator } from '@muslim-cave/types';

export interface RecitersShelfProps {
  creators: Creator[];
  onSeeAll?: () => void;
  showSeeAll?: boolean;
}

export function RecitersShelf({
  creators,
  onSeeAll,
  showSeeAll = true,
}: RecitersShelfProps) {
  if (!creators || creators.length === 0) return null;

  // Limit to top 8 featured reciters on the compact shelf
  const displayCreators = creators.slice(0, 8);

  return (
    <section id="reciters" aria-labelledby="reciters-shelf-heading" className="space-y-3 select-none">
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="reciters-shelf-heading"
            className="text-base sm:text-xl font-bold text-white tracking-tight"
          >
            Featured Reciters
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
                href="/?tab=reciters"
                className="text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1"
              >
                <span>See All</span>
                <span>→</span>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Smooth Horizontal Swipe Row */}
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory overscroll-x-contain touch-auto scrollbar-none">
        {displayCreators.map((creator) => {
          const hasCompleteMushaf = creator.itemsCount !== undefined && creator.itemsCount >= 114;

          return (
            <Link
              key={creator.id}
              href={`/creators/${creator.slug}`}
              className="group flex flex-col items-center text-center p-2.5 rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-[#383838] transition-all duration-200 w-28 sm:w-32 flex-shrink-0 snap-start active:scale-95"
            >
              {/* Circular Avatar */}
              <div className="relative mb-2">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-gradient-to-br from-emerald-950 to-[#121212] border border-brand-green/30 group-hover:border-brand-green flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-105">
                  {creator.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={creator.avatarUrl}
                      alt={creator.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-xl sm:text-2xl font-black text-brand-green">
                      {creator.name.charAt(0)}
                    </span>
                  )}
                </div>

                {/* Verified Small Badge */}
                <div
                  className="absolute bottom-0 end-0 w-4 h-4 rounded-full bg-brand-green text-black flex items-center justify-center shadow"
                  title="Verified Creator"
                >
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </div>

                {hasCompleteMushaf && (
                  <div
                    className="absolute -top-1 -end-1 px-1.5 py-0.2 rounded-full bg-emerald-600 text-black text-[8px] font-extrabold shadow"
                    title="Complete 114 Surahs"
                  >
                    114
                  </div>
                )}
              </div>

              {/* Creator Name & Arabic Name */}
              <h3 className="text-xs font-bold text-white group-hover:text-brand-green transition-colors truncate max-w-full leading-tight">
                {creator.name}
              </h3>
              {creator.nameAr && (
                <p dir="rtl" lang="ar" className="text-[10px] text-[#a3a3a3] font-arabic truncate max-w-full mt-0.5">
                  {creator.nameAr}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
