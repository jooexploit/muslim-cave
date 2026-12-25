import React from 'react';
import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { MusicFreeView } from '@/components/music-free/MusicFreeView';
import { constructMetadata } from '@/utils/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = constructMetadata({
  title: 'Music-Free — Vocals-Only Audio Sanctuary | Muslim Cave',
  description:
    'Separate and stream pure human vocals without musical accompaniment. Discover eligible nasheeds or upload audio for local AI vocal extraction.',
  path: '/music-free',
  ogType: 'website',
});

export default function MusicFreePage() {
  return (
    <AppShell>
      <main className="min-h-full">
        <MusicFreeView />
      </main>
    </AppShell>
  );
}
