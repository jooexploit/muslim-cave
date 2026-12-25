import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getCategories } from '@/services/categories';
import { getAudioItems } from '@/services/audio-items';
import { getCreators } from '@/services/creators';
import { getSeriesList } from '@/services/series';
import { getBrowseSections } from '@/services/browse-sections';
import { AppShell } from '@/components/layout/AppShell';
import { ExploreView } from './ExploreView';
import { constructMetadata, generateBreadcrumbSchema } from '@/utils/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = constructMetadata({
  title: 'Explore & Search — Verified Islamic Audio, Quran & Recitations',
  description:
    'Discover and search authentic Quran recitations, verified Islamic lectures, series, podcasts, and daily adhkar in the Muslim Cave audio sanctuary.',
  path: '/explore',
  ogType: 'website',
});

interface ExplorePageProps {
  searchParams?:
    | Promise<{
        category?: string;
        categoryId?: string;
        q?: string;
      }>
    | {
        category?: string;
        categoryId?: string;
        q?: string;
      };
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const params = searchParams ? await searchParams : {};
  const targetCategorySlug = params.category || params.categoryId || null;
  const initialSearchQuery = params.q || null;

  const [
    { data: categories, error: categoryError },
    audioResult,
    creatorsResult,
    seriesResult,
    browseSectionsResult,
  ] = await Promise.all([
    getCategories(),
    getAudioItems({ limit: 12, page: 1 }),
    getCreators(),
    getSeriesList(),
    getBrowseSections(),
  ]);

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Explore', path: '/explore' },
  ]);

  return (
    <AppShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <Suspense
        fallback={
          <div className="max-w-7xl mx-auto px-4 py-12 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-brand-green border-t-transparent animate-spin" />
          </div>
        }
      >
        <ExploreView
          categories={categories || []}
          initialAudioResult={audioResult.data}
          initialAudioError={audioResult.error || categoryError}
          creators={creatorsResult.data || []}
          seriesList={seriesResult.data || []}
          browseSections={browseSectionsResult.data || []}
          initialCategorySlug={targetCategorySlug}
          initialQuery={initialSearchQuery}
        />
      </Suspense>
    </AppShell>
  );
}
