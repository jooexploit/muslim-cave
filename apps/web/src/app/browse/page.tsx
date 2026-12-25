import type { Metadata } from 'next';
import ExplorePage from '../explore/page';
import { constructMetadata } from '@/utils/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = constructMetadata({
  title: 'Browse Audio Sanctuary — Muslim Cave',
  description:
    'Browse the complete collection of verified Quran reciters, educational Islamic series, and authentic spiritual audio on Muslim Cave.',
  path: '/browse',
  ogType: 'website',
});

export default ExplorePage;
