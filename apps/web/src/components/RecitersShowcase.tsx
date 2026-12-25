import React from 'react';
import Link from 'next/link';
import type { Creator } from '@muslim-cave/types';
import { BidiText, CarouselScroller } from '@/components/common';
import { CreatorArtwork } from '@/components/artwork';

export interface RecitersShowcaseProps {
  creators: Creator[];
}

/**
 * RecitersShowcase
 * Showcases verified Quran reciters, scholars, and speakers in an Emil Kowalski-styled smooth carousel:
 * 1. Hardware-accelerated scroll snapping (`snap-x snap-mandatory`, `overscroll-x-contain`).
 * 2. Left/right chevron navigation disabling at bounds.
 * 3. Edge gradient fade masks indicating scrollable overflow.
 * 4. Micro-interactions with card-lift and active:scale-[0.97].
 */
export function RecitersShowcase({ creators }: RecitersShowcaseProps) {
  if (!creators || creators.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="creators-heading" className="w-full">
      <CarouselScroller
        ariaLabel="Verified Reciters and Scholars Carousel"
        title={
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-surface-elevated text-brand-green text-[10.5px] font-bold tracking-wider uppercase mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
              Verified Voices
            </div>
            <h2
              id="creators-heading"
              className="text-xl md:text-2xl font-bold tracking-tight text-white"
            >
              Reciters & Scholars
            </h2>
          </div>
        }
        subtitle="Profiles, biographies, and comprehensive catalogs of authentic recitations."
        headerAction={
          <span className="text-xs text-foreground-muted font-mono hidden sm:inline-block mr-2">
            {creators.length} {creators.length === 1 ? 'Scholar / Reciter' : 'Scholars & Reciters'}
          </span>
        }
        chevronPlacement="header"
        showFadeMasks={true}
        gap="gap-4"
      >
        {creators.map((creator) => (
          <Link
            key={creator.id}
            href={`/creators/${creator.slug}`}
            className="group p-5 bg-surface hover:bg-surface-elevated border border-border-subtle hover:border-brand-green/60 rounded-xl transition-all duration-150 flex items-center gap-4 shadow-sm hover:shadow-md card-lift active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base min-h-[96px] w-64 sm:w-72 flex-shrink-0 snap-start"
          >
            {/* 1:1 Circular Portrait with Calligraphic Medallion & Verified Checkmark */}
            <CreatorArtwork
              creator={creator}
              size="md"
              showBadge={true}
            />

            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-white group-hover:text-brand-green transition-colors truncate">
                <BidiText>{creator.name}</BidiText>
              </h3>
              {creator.nameAr && (
                <BidiText
                  dir="rtl"
                  lang="ar"
                  className="block text-xs font-semibold text-foreground-secondary truncate mt-0.5 font-arabic"
                >
                  {creator.nameAr}
                </BidiText>
              )}
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                {creator.roles.map((role) => (
                  <span
                    key={role}
                    className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-elevated text-foreground-muted group-hover:text-foreground-secondary"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </div>
          </Link>
        ))}
      </CarouselScroller>
    </section>
  );
}
