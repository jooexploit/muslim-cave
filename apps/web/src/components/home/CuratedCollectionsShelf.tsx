'use client';

import { cover } from '@/components/artwork/covers';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { BrowseSection } from '@muslim-cave/types';
import { IslamicMedallion, type MedallionPalette } from '@/components/artwork/IslamicMedallion';

export interface ThemedCollection {
  id: string;
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  categorySlug: string;
  tag: string;
  artworkPath: string;
}

const THEME_PALETTES: Record<string, MedallionPalette> = {
  'adhkar-duas': 'ruby',
  'quran-recitations': 'emerald',
  'islamic-lectures': 'sapphire',
  'ruqyah': 'amethyst',
};

const DEFAULT_THEMED_COLLECTIONS: ThemedCollection[] = [
  {
    id: 'morning-evening-adhkar',
    title: 'Daily Adhkar & Remembrance',
    titleAr: 'أذكار الصباح والمساء واليوم والليلة',
    description: 'Serene recitations of morning, evening, and bedtime adhkar from authentic Sunnah.',
    descriptionAr: 'حصن المسلم وأذكار الصباح والمساء بصوت ندي وخاشع.',
    categorySlug: 'adhkar-duas',
    tag: 'Daily Routine',
    artworkPath: '/artwork/categories/adhkar-duas.svg',
  },
  {
    id: 'peaceful-night-recitations',
    title: 'Nocturnal Recitations',
    titleAr: 'تلاوات خاشعة لليل والتهجد',
    description: 'Calm and reflective Quranic recitations for tranquility, reflection, and night prayers.',
    descriptionAr: 'تلاوات هادئة وخاشعة تعين على السكينة والتدبر.',
    categorySlug: 'quran-recitations',
    tag: 'Deep Devotion',
    artworkPath: '/artwork/categories/quran-recitations.svg',
  },
  {
    id: 'scholarly-lectures',
    title: 'Foundational Knowledge',
    titleAr: 'دروس ومحاضرات علمية موثوقة',
    description: 'Thematic lectures by renowned scholars on faith, seerah, and spiritual purification.',
    descriptionAr: 'دروس ومحاضرات منهجية في العقيدة والسيرة النبوية.',
    categorySlug: 'islamic-lectures',
    tag: 'Learning',
    artworkPath: '/artwork/categories/islamic-lectures.svg',
  },
  {
    id: 'prophetic-duas',
    title: 'Authentic Supplications',
    titleAr: 'الأدعية المأثورة والرقية الشرعية',
    description: 'Prophetic invocations and protective ruqyah directly from the Quran and Sunnah.',
    descriptionAr: 'أدعية مستجابة ورقية شرعية ثابتة وموثوقة.',
    categorySlug: 'ruqyah',
    tag: 'Spiritual Shield',
    artworkPath: '/artwork/categories/ruqyah.svg',
  },
];

export interface CuratedCollectionsShelfProps {
  adminSections?: BrowseSection[];
}

function ThemedCollectionCard({ collection }: { collection: ThemedCollection }) {
  const [imageError, setImageError] = useState(false);
  const palette = THEME_PALETTES[collection.categorySlug] || 'emerald';

  return (
    <Link
      href={`/explore?category=${encodeURIComponent(collection.categorySlug)}`}
      className="group relative overflow-hidden rounded-xl bg-[#181818] hover:bg-[#202020] border border-[#262626] hover:border-[#383838] transition-all duration-200 shadow-sm flex flex-col justify-between active:scale-[0.98]"
    >
      {/* Visual Artwork Thumbnail / Banner */}
      <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#141414]">
        {!imageError && collection.artworkPath ? (
          <Image
            src={cover(collection.artworkPath)}
            alt={collection.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            unoptimized
            onError={() => setImageError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <IslamicMedallion
            title={collection.title}
            arabicTitle={collection.titleAr}
            palette={palette}
            aspectRatio="wide"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-black/20" />

        {/* Floating Tag */}
        <div className="absolute top-2.5 left-2.5 z-10">
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-brand-green border border-white/10">
            {collection.tag}
          </span>
        </div>
      </div>

      {/* Content: Dual Titles & Description */}
      <div className="p-3.5 flex flex-col justify-between flex-1 space-y-2">
        <div className="space-y-1">
          {collection.titleAr && (
            <div
              dir="rtl"
              lang="ar"
              className="font-arabic text-xs font-semibold text-emerald-400/90 truncate"
            >
              {collection.titleAr}
            </div>
          )}
          <h3 className="text-sm font-bold text-white group-hover:text-brand-green transition-colors leading-snug line-clamp-1">
            {collection.title}
          </h3>
          <p className="text-[11px] text-[#a3a3a3] line-clamp-2 leading-relaxed">
            {collection.description}
          </p>
        </div>

        {/* Bottom: Explore action */}
        <div className="pt-2 border-t border-[#262626] flex items-center justify-between text-[11px] font-semibold text-brand-green">
          <span>Explore Theme</span>
          <span className="transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1 transition-transform">
            →
          </span>
        </div>
      </div>
    </Link>
  );
}

export function CuratedCollectionsShelf({ adminSections }: CuratedCollectionsShelfProps) {
  // If admin has configured CURATED_COLLECTION sections, map them
  const curatedFromAdmin: ThemedCollection[] = (adminSections || [])
    .filter((sec) => sec.type === 'CURATED_COLLECTION' && sec.isVisible)
    .map((sec) => ({
      id: sec.id,
      title: sec.title,
      titleAr: sec.titleAr || '',
      description: sec.description || '',
      descriptionAr: sec.descriptionAr || '',
      categorySlug: sec.slug || 'quran-recitations',
      tag: 'Curated',
      artworkPath: sec.coverImageUrl || '/artwork/categories/quran-recitations.svg',
    }));

  const collections = curatedFromAdmin.length > 0 ? curatedFromAdmin : DEFAULT_THEMED_COLLECTIONS;

  return (
    <section id="curated-collections" aria-labelledby="curated-collections-heading" className="space-y-3.5 select-none">
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="curated-collections-heading"
            className="text-base sm:text-xl font-bold text-white tracking-tight"
          >
            Curated Devotional Themes
          </h2>
          <p className="text-xs text-[#a3a3a3] mt-0.5">
            Handpicked listening collections designed for moments throughout your day.
          </p>
        </div>
      </div>

      {/* Responsive Grid: 1 column on mobile, 2 on tablet, 4 on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {collections.map((collection) => (
          <ThemedCollectionCard key={collection.id} collection={collection} />
        ))}
      </div>
    </section>
  );
}
