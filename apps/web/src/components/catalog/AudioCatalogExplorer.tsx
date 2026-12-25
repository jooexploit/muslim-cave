'use client';

import React, { useState } from 'react';
import type { Category, Creator, AudioSeries, PaginatedResponse, PublicAudioItem } from '@muslim-cave/types';
import { CategoryFilterBar } from '@/components/category/CategoryFilterBar';
import { AudioTrackList } from '@/components/audio/AudioTrackList';
import { RadioStationCatalogView } from '@/components/radio/RadioStationCatalogView';

export interface AudioCatalogExplorerProps {
  categories: Category[];
  initialAudioResult: PaginatedResponse<PublicAudioItem> | null;
  initialAudioError: string | null;
  initialCategoryId?: string | null;
  creators?: Creator[];
  seriesList?: AudioSeries[];
}

/**
 * AudioCatalogExplorer (Client Component)
 * Single Unified Category & Track Discovery: Dynamic category pills + high-performance track list or radio station catalog.
 * Curated Series and Reciters are extracted as Server Components.
 */
export function AudioCatalogExplorer({
  categories,
  initialAudioResult,
  initialAudioError,
  initialCategoryId = null,
}: AudioCatalogExplorerProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(initialCategoryId);

  const selectedCategory = categories.find(
    (c) => c.id === selectedCategoryId || c.slug === selectedCategoryId
  );

  const isRadioCategory =
    selectedCategory?.contentKind === 'RADIO_STATIONS' ||
    selectedCategory?.layoutType === 'RADIO_STATIONS' ||
    selectedCategory?.slug === 'islamic-radio';

  return (
    <section id="catalog-explorer" aria-labelledby="catalog-tracks-heading" className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-surface-elevated text-brand-green text-[10.5px] font-bold tracking-wider uppercase mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
            {isRadioCategory ? 'Live Islamic Radio' : 'Unified Catalog'}
          </div>
          <h2
            id="catalog-tracks-heading"
            className="text-xl md:text-2xl font-bold tracking-tight text-white"
          >
            {isRadioCategory ? 'Continuous Islamic Radio Broadcasts' : 'Verified Audio Library'}
          </h2>
          <p className="text-xs md:text-sm text-foreground-secondary mt-1">
            {isRadioCategory
              ? 'Listen to verified, 24/7 continuous Islamic radio stations from official broadcasting authorities.'
              : 'Browse authentic Quran recitations, lessons, and spiritual audio across categories.'}
          </p>
        </div>
      </div>

      {/* Dynamic Category Filter Pills */}
      <div className="mb-6">
        <CategoryFilterBar
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
        />
      </div>

      {/* Dynamic View: Radio Stations or Audio Track List */}
      {isRadioCategory ? (
        <RadioStationCatalogView categorySlug={selectedCategory?.slug} />
      ) : (
        <AudioTrackList
          initialData={initialAudioResult}
          initialError={initialAudioError}
          categoryId={selectedCategoryId ?? undefined}
        />
      )}
    </section>
  );
}
