import type { Metadata } from 'next';
import { getCategories } from '@/services/categories';
import { getAudioItems } from '@/services/audio-items';
import { getCreators } from '@/services/creators';
import { getSeriesList } from '@/services/series';
import { AppShell } from '@/components/layout/AppShell';
import { HomeFeedView, type HomeFilterTab } from '@/components/home/HomeFeedView';
import { constructMetadata } from '@/utils/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = constructMetadata({
  title: 'Islamic Audio Sanctuary | Quran, Lectures & Adhkar',
  description:
    'One place. Every meaningful Islamic listen. Stream authentic Quran recitations, verified Islamic lectures, series, podcasts, and daily adhkar in an audio-focused sanctuary.',
  path: '/',
  ogType: 'website',
});

interface HomePageProps {
  searchParams?: Promise<{ tab?: string }> | { tab?: string };
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const initialTab = (resolvedParams?.tab as HomeFilterTab) || 'all';

  const [
    { data: categories },
    audioResult,
    creatorsResult,
    seriesResult,
  ] = await Promise.all([
    getCategories(),
    getAudioItems({ limit: 8, page: 1 }), // Optimized initial load: 8 items with pagination
    getCreators(),
    getSeriesList(),
  ]);

  return (
    <AppShell>
      <HomeFeedView
        initialTab={initialTab}
        categories={categories || []}
        initialAudioResult={audioResult.data}
        initialAudioError={audioResult.error}
        creators={creatorsResult.data || []}
        seriesList={seriesResult.data || []}
      />
    </AppShell>
  );
}
