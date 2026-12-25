'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { CanonicalSurah } from '@muslim-cave/types';
import { CANONICAL_SURAHS } from '@muslim-cave/types';
import { AppShell } from '@/components/layout/AppShell';

export function SurahsDirectoryView() {
  const [search, setSearch] = useState('');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'meccan' | 'medinan'>('all');

  const filteredSurahs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CANONICAL_SURAHS.filter((s) => {
      // Period filter
      if (filterPeriod === 'meccan' && !s.makkia) return false;
      if (filterPeriod === 'medinan' && s.makkia) return false;

      // Text query match
      if (!q) return true;
      const matchNum = String(s.number) === q;
      const matchName = s.name.toLowerCase().includes(q);
      const matchTranslation = s.englishTranslation.toLowerCase().includes(q);
      const matchAr = s.nameAr.includes(q);
      return matchNum || matchName || matchTranslation || matchAr;
    });
  }, [search, filterPeriod]);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6 select-none text-foreground">
        {/* Header */}
        <div className="space-y-2.5 border-b border-[#282828] pb-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5">
            <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
              Surah Index
            </h1>
            <p dir="rtl" lang="ar" className="font-arabic text-emerald-400 font-bold text-base sm:text-xl">
              فهرس سور القرآن الكريم
            </p>
          </div>
          <p className="text-xs sm:text-sm text-foreground-secondary max-w-2xl leading-relaxed">
            Browse all 114 Surahs of the Noble Quran. Select any Surah to discover recitations across renowned reciters and authentic Riwayat.
          </p>

          {/* Search & Filters */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-md w-full">
              <div className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none text-foreground-muted">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Surah name, number, or Arabic..."
                className="w-full h-9 ps-9 pe-3 bg-[#181818] hover:bg-[#202020] focus:bg-[#202020] border border-[#282828] focus:border-brand-green text-xs sm:text-sm text-white placeholder-foreground-muted rounded-xl outline-none transition-all"
              />
            </div>

            {/* Period Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {[
                { id: 'all', label: `All (114)` },
                { id: 'meccan', label: `Meccan (86)` },
                { id: 'medinan', label: `Medinan (28)` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterPeriod(pill.id as typeof filterPeriod)}
                  className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                    filterPeriod === pill.id
                      ? 'bg-brand-green text-black'
                      : 'bg-[#181818] text-[#a3a3a3] hover:text-white border border-[#282828]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Surahs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
          {filteredSurahs.map((surah) => (
            <Link
              key={surah.number}
              href={`/surahs/${surah.number}`}
              className="group flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-surface hover:bg-surface-elevated border border-border-subtle hover:border-emerald-600/50 transition-all duration-200 shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-emerald-600/30 text-emerald-400 flex items-center justify-center font-mono font-extrabold text-xs sm:text-sm group-hover:bg-emerald-600 group-hover:text-black transition-colors flex-shrink-0">
                  {String(surah.number).padStart(3, '0')}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-emerald-400 transition-colors truncate">
                    {surah.name}
                  </h3>
                  <p className="text-[11px] text-foreground-secondary truncate mt-0.5">
                    {surah.englishTranslation}
                  </p>
                  <span className="text-[10px] text-foreground-muted">
                    {surah.ayahTotal} ayahs • {surah.makkia ? 'Meccan' : 'Medinan'}
                  </span>
                </div>
              </div>

              <div className="text-end ps-2 flex-shrink-0">
                <span dir="rtl" lang="ar" className="text-base sm:text-lg font-bold text-emerald-400 font-arabic block leading-tight">
                  {surah.nameAr}
                </span>
                <span className="text-[10px] text-foreground-muted group-hover:text-white transition-colors inline-block mt-0.5">
                  Listen →
                </span>
              </div>
            </Link>
          ))}
        </div>

        {filteredSurahs.length === 0 && (
          <div className="text-center py-16 border border-dashed border-[#282828] rounded-2xl space-y-2">
            <p className="text-base font-bold text-white">No Surah found matching &ldquo;{search}&rdquo;</p>
            <p className="text-xs text-foreground-muted">Try searching with a number (e.g. 55) or transliteration (e.g. Kahf).</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
