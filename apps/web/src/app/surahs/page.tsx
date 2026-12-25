import React from 'react';
import type { Metadata } from 'next';
import { SurahsDirectoryView } from './SurahsDirectoryView';
import {
  constructMetadata,
  generateBreadcrumbSchema,
  getSiteUrl,
} from '@/utils/seo';
import { CANONICAL_SURAHS } from '@muslim-cave/types';

export const metadata: Metadata = constructMetadata({
  title: 'Surah Index (فهرس السور) — All 114 Surahs of the Noble Quran',
  description:
    'Browse all 114 Surahs of the Holy Quran on Muslim Cave. Listen to verified recitations by renowned Qaris across authentic Riwayat including Hafs, Warsh, and Qalun.',
  path: '/surahs',
  ogType: 'website',
});

export default function SurahsDirectoryPage() {
  const siteUrl = getSiteUrl();

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Surah Index', path: '/surahs' },
  ]);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '114 Surahs of the Holy Quran',
    description: 'Complete directory of canonical Surahs with authentic recitations.',
    numberOfItems: CANONICAL_SURAHS.length,
    itemListElement: CANONICAL_SURAHS.map((surah) => ({
      '@type': 'ListItem',
      position: surah.number,
      name: `Surah ${surah.name} (${surah.nameAr})`,
      url: `${siteUrl}/surahs/${surah.number}`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <SurahsDirectoryView />
    </>
  );
}
