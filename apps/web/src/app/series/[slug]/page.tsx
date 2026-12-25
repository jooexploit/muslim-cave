import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSeriesBySlug } from '@/services/series';
import { SeriesPlaylistView } from '@/components/series/SeriesPlaylistView';
import { AppShell } from '@/components/layout/AppShell';
import {
  constructMetadata,
  generateBreadcrumbSchema,
  getSiteUrl,
} from '@/utils/seo';

interface SeriesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: SeriesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getSeriesBySlug(slug);
  const series = result.data;

  if (!series) {
    return constructMetadata({
      title: 'Series Not Found',
      path: `/series/${slug}`,
      noIndex: true,
    });
  }

  const title = series.titleAr
    ? `${series.title} (${series.titleAr}) — Audio Series`
    : `${series.title} — Audio Series`;
  const description =
    series.description ||
    `Listen to "${series.title}" by ${series.creator?.name || 'Muslim Cave'} on Muslim Cave. Verified Islamic audio series and lectures.`;

  return constructMetadata({
    title,
    description,
    path: `/series/${slug}`,
    ogType: 'music.playlist',
    ogImage: series.coverImageUrl || undefined,
  });
}

export default async function SeriesPage({ params }: SeriesPageProps) {
  const { slug } = await params;
  const result = await getSeriesBySlug(slug);

  if (result.error && !result.data) {
    if (result.error === 'Series not found') {
      notFound();
    }
  }

  const series = result.data;
  if (!series) {
    notFound();
  }

  const siteUrl = getSiteUrl();

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Explore', path: '/explore' },
    { name: series.title, path: `/series/${slug}` },
  ]);

  const playlistSchema = {
    '@context': 'https://schema.org',
    '@type': 'MusicPlaylist',
    name: series.title,
    alternateName: series.titleAr || undefined,
    description: series.description || undefined,
    url: `${siteUrl}/series/${slug}`,
    numTracks: series.itemsCount || 0,
    creator: {
      '@type': 'Organization',
      name: series.creator?.name || 'Muslim Cave',
    },
    image: series.coverImageUrl || `${siteUrl}/brand/symbol-green-badge.png`,
  };

  return (
    <AppShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(playlistSchema) }}
      />
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:py-5 space-y-3 sm:space-y-4 select-none text-foreground">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a3a3a3] hover:text-white transition-colors py-0.5 active:scale-95"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="rtl:rotate-180"
              aria-hidden="true"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Back</span>
          </Link>
        </div>

        <SeriesPlaylistView series={series} />
      </div>
    </AppShell>
  );
}
