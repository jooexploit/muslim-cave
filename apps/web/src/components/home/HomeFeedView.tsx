'use client';

import React, { useState } from 'react';
import type {
  Category,
  Creator,
  AudioSeries,
  PaginatedResponse,
  PublicAudioItem,
} from '@muslim-cave/types';
import {
  EditorialHeroBanner,
  ContinueListeningShelf,
  RecentlyAddedCarousel,
  CategoryBrowseGrid,
  CuratedSeriesShelf,
  SeriesGrid,
  RecitersShelf,
  RecitersGrid,
  EditorialFooter,
} from '@/components/home';
import { AudioTrackList } from '@/components/audio/AudioTrackList';

export type HomeFilterTab = 'all' | 'quran' | 'lectures' | 'series' | 'reciters';

export interface HomeFeedViewProps {
  initialTab?: HomeFilterTab;
  categories: Category[];
  initialAudioResult: PaginatedResponse<PublicAudioItem> | null;
  initialAudioError: string | null;
  creators: Creator[];
  seriesList: AudioSeries[];
}

export function HomeFeedView({
  initialTab = 'all',
  categories,
  initialAudioResult,
  initialAudioError,
  creators,
  seriesList,
}: HomeFeedViewProps) {
  const [activeTab, setActiveTab] = useState<HomeFilterTab>(initialTab);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const initialTracks = initialAudioResult?.items ?? [];
  const spotlightTrack = initialTracks[0] ?? null;

  // Find relevant category IDs
  const quranCategory = categories.find((c) => c.slug === 'quran-recitations');
  const lecturesCategory = categories.find((c) => c.slug === 'islamic-lectures');

  const handleTabChange = (tab: HomeFilterTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = tab === 'all' ? '/' : `/?tab=${tab}`;
      window.history.pushState(null, '', url);
    }
    if (tab === 'quran' && quranCategory) {
      setSelectedCategoryId(quranCategory.id);
    } else if (tab === 'lectures' && lecturesCategory) {
      setSelectedCategoryId(lecturesCategory.id);
    } else {
      setSelectedCategoryId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto select-none">
      {/* ============================================================== */}
      {/* 1. MOBILE-FIRST TOP QUICK FILTER PILLS                         */}
      {/* Sits flush directly under TopBar with 0 gap (sticky top-0)     */}
      {/* ============================================================== */}
      <nav
        aria-label="Home content filters"
        className="sticky top-0 z-20 w-full px-3 sm:px-6 py-2 sm:py-2.5 bg-[#121212]/95 backdrop-blur-md border-b border-[#242424]/80 flex items-center gap-2 overflow-x-auto scrollbar-none [&>button]:min-h-11 [&>button]:text-sm max-sm:[&>button]:px-3 max-sm:[&_[lang=ar]]:hidden"
      >
        <button
          type="button"
          onClick={() => handleTabChange('all')}
          className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 ${
            activeTab === 'all'
              ? 'bg-brand-green text-black shadow-md'
              : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white hover:bg-[#282828] border border-[#2e2e2e]'
          }`}
        >
          All
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('quran')}
          className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${
            activeTab === 'quran'
              ? 'bg-brand-green text-black shadow-md'
              : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white hover:bg-[#282828] border border-[#2e2e2e]'
          }`}
        >
          <span>Quran<span className="hidden sm:inline"> Recitations</span></span>
          <span dir="rtl" lang="ar" className="font-arabic text-[11px] opacity-80">
            القرآن الكريم
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('lectures')}
          className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${
            activeTab === 'lectures'
              ? 'bg-brand-green text-black shadow-md'
              : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white hover:bg-[#282828] border border-[#2e2e2e]'
          }`}
        >
          <span>Lectures</span>
          <span dir="rtl" lang="ar" className="font-arabic text-[11px] opacity-80">
            دروس ومواعظ
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('series')}
          className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${
            activeTab === 'series'
              ? 'bg-brand-green text-black shadow-md'
              : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white hover:bg-[#282828] border border-[#2e2e2e]'
          }`}
        >
          <span>Series</span>
          <span dir="rtl" lang="ar" className="font-arabic text-[11px] opacity-80">
            سلاسل وبرامج
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('reciters')}
          className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${
            activeTab === 'reciters'
              ? 'bg-brand-green text-black shadow-md'
              : 'bg-[#1e1e1e] text-[#a3a3a3] hover:text-white hover:bg-[#282828] border border-[#2e2e2e]'
          }`}
        >
          <span>Reciters</span>
          <span dir="rtl" lang="ar" className="font-arabic text-[11px] opacity-80">
            القراء
          </span>
        </button>
      </nav>

      {/* ============================================================== */}
      {/* 2. BODY CONTENT: Close, compact top padding (pt-2.5 sm:pt-4)   */}
      {/* ============================================================== */}
      <div className="px-3 sm:px-6 pt-2.5 pb-8 sm:pt-4 sm:pb-12 space-y-5 sm:space-y-7">
        {/* TAB A: ALL (Curated Overview + Paginated Catalog) */}
        {activeTab === 'all' && (
          <>
            {/* Shelf 1: Compact Mobile-First Spotlight Hero */}
            {initialAudioError && <p role="alert" className="text-sm">Audio couldn’t load. <button onClick={() => window.location.reload()} className="min-h-11 text-brand-green">Try again</button></p>}
            <EditorialHeroBanner
              featuredTrack={spotlightTrack}
              allTracks={initialTracks}
            />

            {/* Shelf 2: Continue Listening (Compact 2-col tiles on mobile) */}
            <ContinueListeningShelf />

            {/* Shelf 3: Compact Image-Based Categories */}
            <CategoryBrowseGrid
              categories={categories}
            />

            {/* Shelf 4: Fresh Recitations (Horizontal snap carousel with peek) */}
            <RecentlyAddedCarousel tracks={initialTracks} />

            {/* Shelf 5: Curated Series with See All switching to Series tab */}
            <CuratedSeriesShelf
              seriesList={seriesList}
              onSeeAll={() => handleTabChange('series')}
            />

            {/* Shelf 6: Featured Reciters with See All switching to Reciters Grid */}
            <RecitersShelf
              creators={creators}
              onSeeAll={() => handleTabChange('reciters')}
            />
          </>
        )}

        {/* TAB B: QURAN RECITATIONS */}
        {activeTab === 'quran' && (
          <div className="space-y-6">
            {/* Quran Reciters Row with See All switching to full Reciters Grid */}
            <RecitersShelf
              creators={creators.filter(
                (c) =>
                  c.roles?.includes('RECITER') ||
                  (c.itemsCount !== undefined && c.itemsCount > 0),
              )}
              onSeeAll={() => handleTabChange('reciters')}
            />

            {/* Paginated Quran Recitations */}
            <div className="pt-2 border-t border-[#242424] space-y-3">
              <div>
                <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
                  Noble Quran Recitations
                </h2>
                <p className="text-xs text-[#a3a3a3] mt-0.5">
                  Authentic recitations categorized by Surah and verified reciter.
                </p>
              </div>

              <AudioTrackList
                categoryId={quranCategory?.id}
                pageSize={8}
              />
            </div>
          </div>
        )}

        {/* TAB C: ISLAMIC LECTURES */}
        {activeTab === 'lectures' && (
          <div className="space-y-6">
            <div className="pt-2 space-y-3">
              <div>
                <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
                  Scholarly Lectures & Lessons
                </h2>
                <p className="text-xs text-[#a3a3a3] mt-0.5">
                  Authentic scholarly discourses, fiqh lessons, and heart-softening reminders.
                </p>
              </div>

              <AudioTrackList
                categoryId={lecturesCategory?.id}
                pageSize={8}
              />
            </div>
          </div>
        )}

        {/* TAB D: SERIES & PODCASTS (Dedicated Full Series Grid View) */}
        {activeTab === 'series' && (
          <SeriesGrid seriesList={seriesList} />
        )}

        {/* TAB E: RECITERS DIRECTORY (Full Grid View with NO See All button) */}
        {activeTab === 'reciters' && (
          <RecitersGrid creators={creators} />
        )}

        {/* Minimalist Editorial Footer */}
        <EditorialFooter />
      </div>
    </div>
  );
}
