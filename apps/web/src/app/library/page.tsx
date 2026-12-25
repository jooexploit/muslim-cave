import React from 'react';
import type { Metadata } from 'next';
import { LibraryClient } from './LibraryClient';
import { constructMetadata } from '@/utils/seo';

export const metadata: Metadata = constructMetadata({
  title: 'Your Library — Playlists & Favorites',
  description: 'Manage and listen to your personal Quran playlists, bookmarked recitations, and listening history on Muslim Cave.',
  path: '/library',
  noIndex: true,
});

export default function LibraryPage() {
  return <LibraryClient />;
}
