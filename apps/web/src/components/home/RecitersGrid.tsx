'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { Creator } from '@muslim-cave/types';

export interface RecitersGridProps {
  creators: Creator[];
}

export function RecitersGrid({ creators }: RecitersGridProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'MUSHAF' | 'RECITER' | 'SCHOLAR'>('ALL');

  const filteredCreators = useMemo(() => {
    return creators.filter((creator) => {
      // Role filter
      if (roleFilter === 'MUSHAF') {
        const has114 = creator.itemsCount !== undefined && creator.itemsCount >= 114;
        if (!has114) return false;
      } else if (roleFilter === 'RECITER') {
        if (!creator.roles?.includes('RECITER')) return false;
      } else if (roleFilter === 'SCHOLAR') {
        const isScholar =
          creator.roles?.includes('SCHOLAR') ||
          creator.roles?.includes('SPEAKER') ||
          creator.roles?.includes('AUTHOR');
        if (!isScholar) return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = creator.name.toLowerCase().includes(q);
        const matchesNameAr = creator.nameAr ? creator.nameAr.includes(q) : false;
        const matchesAlias = creator.searchAliases
          ? creator.searchAliases.some((alias) => alias.toLowerCase().includes(q))
          : false;

        return matchesName || matchesNameAr || matchesAlias;
      }

      return true;
    });
  }, [creators, searchQuery, roleFilter]);

  const completeMushafCount = useMemo(() => {
    return creators.filter((c) => (c.itemsCount ?? 0) >= 114).length;
  }, [creators]);

  return (
    <section aria-labelledby="all-reciters-heading" className="space-y-4 select-none">
      {/* 1. Header (No See All Button) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#242424] pb-3">
        <div>
          <h2
            id="all-reciters-heading"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            All Reciters & Scholars
          </h2>
          <p className="text-xs text-[#a3a3a3] mt-0.5">
            Verified reciters and scholars with complete mushafs and authentic recordings.
          </p>
        </div>

        <div className="text-xs font-mono text-emerald-400">
          Showing {filteredCreators.length} of {creators.length}
        </div>
      </div>

      {/* 2. Search & Role Filter Bar */}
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
            placeholder="Search reciter by name... / ابحث باسم القارئ"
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

        {/* Quick Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              roleFilter === 'ALL'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            All ({creators.length})
          </button>

          {completeMushafCount > 0 && (
            <button
              type="button"
              onClick={() => setRoleFilter('MUSHAF')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap flex items-center gap-1 ${
                roleFilter === 'MUSHAF'
                  ? 'bg-brand-green text-black shadow-sm'
                  : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
              }`}
            >
              <span>114 Surahs</span>
              <span className="text-[10px] opacity-75">({completeMushafCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRoleFilter('RECITER')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              roleFilter === 'RECITER'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            Reciters
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('SCHOLAR')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
              roleFilter === 'SCHOLAR'
                ? 'bg-brand-green text-black shadow-sm'
                : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white border border-[#2e2e2e]'
            }`}
          >
            Scholars
          </button>
        </div>
      </div>

      {/* 3. Empty State */}
      {filteredCreators.length === 0 && (
        <div className="p-8 text-center bg-[#181818] border border-[#282828] rounded-2xl space-y-2">
          <p className="text-sm font-semibold text-white">No reciters found matching your search</p>
          <p className="text-xs text-[#a3a3a3]">Try searching with a different name or clearing the filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setRoleFilter('ALL');
            }}
            className="mt-2 px-4 py-1.5 rounded-full bg-[#242424] hover:bg-[#2c2c2c] text-xs font-bold text-white border border-[#383838]"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* 4. Full Responsive Grid */}
      {filteredCreators.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5">
          {filteredCreators.map((creator) => {
            const hasCompleteMushaf =
              creator.itemsCount !== undefined && creator.itemsCount >= 114;

            return (
              <Link
                key={creator.id}
                href={`/creators/${creator.slug}`}
                className="group flex flex-col items-center text-center p-3 sm:p-3.5 rounded-2xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-brand-green/40 transition-all duration-200 shadow-sm active:scale-[0.98]"
              >
                {/* Circular Avatar */}
                <div className="relative mb-2.5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-gradient-to-br from-emerald-950 to-[#121212] border-2 border-brand-green/30 group-hover:border-brand-green flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-105">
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

                  {/* 114 Complete Mushaf Badge */}
                  {hasCompleteMushaf && (
                    <div
                      className="absolute -top-1 -end-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-black text-[8px] font-extrabold shadow"
                      title="Complete 114 Surahs Mushaf"
                    >
                      114
                    </div>
                  )}
                </div>

                {/* Creator Names */}
                <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-brand-green transition-colors truncate max-w-full leading-tight">
                  {creator.name}
                </h3>
                {creator.nameAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-[11px] sm:text-xs text-amber-200/90 font-arabic font-semibold truncate max-w-full mt-0.5"
                  >
                    {creator.nameAr}
                  </p>
                )}

                {/* Subtitle / Item Count */}
                <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#737373] font-mono">
                  {hasCompleteMushaf ? (
                    <span className="text-emerald-400 font-semibold">114 Surahs</span>
                  ) : creator.itemsCount !== undefined ? (
                    <span>{creator.itemsCount} tracks</span>
                  ) : (
                    <span>Reciter</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
