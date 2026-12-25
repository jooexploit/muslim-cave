import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CANONICAL_SURAHS } from '@muslim-cave/types';
import { SurahRecordingsView } from './SurahRecordingsView';
import {
  constructMetadata,
  generateBreadcrumbSchema,
  getSiteUrl,
} from '@/utils/seo';

interface SurahPageProps {
  params: Promise<{ number: string }> | { number: string };
}

export function generateStaticParams() {
  return CANONICAL_SURAHS.map((surah) => ({
    number: String(surah.number),
  }));
}

export async function generateMetadata({
  params,
}: SurahPageProps): Promise<Metadata> {
  const resolved = await params;
  const num = parseInt(resolved.number, 10);
  const surah = CANONICAL_SURAHS.find((s) => s.number === num);

  if (!surah) {
    return constructMetadata({
      title: 'Surah Not Found',
      path: `/surahs/${resolved.number}`,
      noIndex: true,
    });
  }

  return constructMetadata({
    title: `Surah ${surah.name} (${surah.nameAr}) — Quran Recitations`,
    description: `Listen to Surah ${surah.name} (${surah.englishTranslation}) — ${surah.ayahTotal} Ayahs (${surah.makkia ? 'Meccan' : 'Medinan'}). Stream authentic recitations by renowned Qaris across multiple Riwayat on Muslim Cave.`,
    path: `/surahs/${surah.number}`,
    ogType: 'music.playlist',
  });
}

export default async function SurahPage({ params }: SurahPageProps) {
  const resolved = await params;
  const num = parseInt(resolved.number, 10);
  const surah = CANONICAL_SURAHS.find((s) => s.number === num);

  if (!surah) {
    notFound();
  }

  const siteUrl = getSiteUrl();

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Surah Index', path: '/surahs' },
    { name: `Surah ${surah.name}`, path: `/surahs/${surah.number}` },
  ]);

  const itemPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemPage',
    name: `Surah ${surah.name} (${surah.nameAr}) - ${surah.englishTranslation}`,
    description: `Complete authentic audio recitations for Surah ${surah.name} (${surah.ayahTotal} Ayahs, ${surah.makkia ? 'Meccan' : 'Medinan'}).`,
    url: `${siteUrl}/surahs/${surah.number}`,
    mainEntity: {
      '@type': 'MusicPlaylist',
      name: `Surah ${surah.name} (${surah.nameAr}) Recitations`,
      numTracks: surah.ayahTotal,
      inLanguage: 'ar',
      provider: {
        '@type': 'Organization',
        name: 'Muslim Cave',
        url: siteUrl,
      },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemPageSchema) }}
      />
      <SurahRecordingsView />
    </>
  );
}
