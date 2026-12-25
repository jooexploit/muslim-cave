import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCreatorBySlug } from '@/services/creators';
import { getQuranReciterBySlug } from '@/services/quran';
import { AudioTrackList } from '@/components/audio/AudioTrackList';
import { AppShell } from '@/components/layout/AppShell';
import { ReciterDetailView } from '@/components/reciters/ReciterDetailView';
import {
  constructMetadata,
  generateBreadcrumbSchema,
  getSiteUrl,
} from '@/utils/seo';

interface CreatorPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CreatorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [creatorResult, quranResult] = await Promise.all([
    getCreatorBySlug(slug),
    getQuranReciterBySlug(slug),
  ]);

  const creator = creatorResult.data;
  const quranData = quranResult.data;
  const name = creator?.name || quranData?.name || slug;
  const nameAr = creator?.nameAr || quranData?.nameAr;
  const bio =
    creator?.bio ||
    (quranData
      ? `Listen to authentic Quran recitations and complete mushafs by ${name} on Muslim Cave.`
      : undefined);

  if (!creator && !quranData) {
    return constructMetadata({
      title: 'Reciter Not Found',
      path: `/creators/${slug}`,
      noIndex: true,
    });
  }

  const title = nameAr
    ? `${name} (${nameAr}) — Recitations & Audio`
    : `${name} — Recitations & Audio`;
  const description =
    bio ||
    `Listen to verified audio recitations, lectures, and series by ${name} on Muslim Cave.`;

  return constructMetadata({
    title,
    description,
    path: `/creators/${slug}`,
    ogType: 'profile',
    ogImage: creator?.avatarUrl || undefined,
  });
}

export default async function CreatorPage({ params }: CreatorPageProps) {
  const { slug } = await params;
  const [creatorResult, quranResult] = await Promise.all([
    getCreatorBySlug(slug),
    getQuranReciterBySlug(slug),
  ]);

  if (creatorResult.error && !creatorResult.data && quranResult.error && !quranResult.data) {
    notFound();
  }

  const creator = creatorResult.data;
  const quranData = quranResult.data;

  if (!creator && !quranData) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const displayName = creator?.name || quranData?.name || slug;
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Explore', path: '/explore' },
    { name: displayName, path: `/creators/${slug}` },
  ]);

  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: displayName,
    alternateName: creator?.nameAr || quranData?.nameAr || undefined,
    url: `${siteUrl}/creators/${slug}`,
    image: creator?.avatarUrl || `${siteUrl}/brand/symbol-green-badge.png`,
    description:
      creator?.bio || (quranData ? `Quran reciter on Muslim Cave` : undefined),
  };

  // If this creator is a Quran reciter with structured mushafs, render the rich Quran Reciter experience
  if (quranData && quranData.mushafs && quranData.mushafs.length > 0) {
    return (
      <AppShell>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
        />
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-5 space-y-3 sm:space-y-4 select-none text-foreground">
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

          <ReciterDetailView reciter={quranData} />
        </div>
      </AppShell>
    );
  }

  if (!creator) notFound();

  return (
    <AppShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-5 space-y-4 sm:space-y-6 select-none text-foreground">
        {/* Breadcrumb / Back Link */}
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

        {/* Creator Profile Hero */}
        <section
          aria-labelledby="creator-name-heading"
          className="bg-gradient-to-br from-[#181818] via-[#141414] to-[#121212] border border-[#282828] rounded-2xl p-3.5 sm:p-5 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-3 sm:gap-5">
            {/* Avatar Letter */}
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#242424] text-brand-green flex items-center justify-center font-black text-2xl sm:text-3xl border border-brand-green/30 shadow-md flex-shrink-0">
              {creator.name.charAt(0)}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {creator.roles.map((role) => (
                  <span
                    key={role}
                    className="px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-brand-green/10 text-brand-green border border-brand-green/25"
                  >
                    {role}
                  </span>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
                <h1
                  id="creator-name-heading"
                  className="text-base sm:text-2xl font-extrabold text-white tracking-tight"
                >
                  {creator.name}
                </h1>
                {creator.nameAr && (
                  <span
                    dir="rtl"
                    lang="ar"
                    className="text-xs sm:text-lg font-bold text-amber-200/90 font-arabic"
                  >
                    {creator.nameAr}
                  </span>
                )}
              </div>

              {/* Biographies */}
              {creator.bio && (
                <p className="text-xs text-[#a3a3a3] leading-relaxed line-clamp-2">
                  {creator.bio}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1 text-[11px] font-mono text-[#737373]">
                <span>{creator.itemsCount} {creator.itemsCount === 1 ? 'Track' : 'Tracks'}</span>
                <span>•</span>
                <span>{creator.seriesCount} {creator.seriesCount === 1 ? 'Series' : 'Series'}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Series by this creator */}
        {creator.series.length > 0 && (
          <section aria-labelledby="creator-series-heading" className="space-y-3">
            <h2 id="creator-series-heading" className="text-sm sm:text-base font-bold text-white tracking-tight">
              Audio Series & Collections
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {creator.series.map((s) => (
                <Link
                  key={s.id}
                  href={`/series/${s.slug}`}
                  className="p-3.5 bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-brand-green/40 rounded-xl transition-all shadow-sm block active:scale-[0.98]"
                >
                  <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-[#242424] text-brand-green border border-brand-green/20">
                    {s.type.replace('_', ' ')}
                  </span>
                  <h3 className="text-sm font-bold text-white mt-1.5 hover:text-brand-green transition-colors">
                    {s.title}
                  </h3>
                  {s.titleAr && (
                    <p dir="rtl" lang="ar" className="text-xs text-[#a3a3a3] mt-0.5 font-arabic">
                      {s.titleAr}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Tracks by this creator */}
        <section aria-labelledby="creator-tracks-heading" className="space-y-3">
          <div>
            <h2 id="creator-tracks-heading" className="text-sm sm:text-base font-bold text-white tracking-tight">
              Audio Tracks
            </h2>
          </div>

          <AudioTrackList
            initialData={{
              items: creator.items,
              total: creator.items.length,
              page: 1,
              limit: 100,
              totalPages: 1,
            }}
            disableAutoFetch
          />
        </section>
      </div>
    </AppShell>
  );
}
