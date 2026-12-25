'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import Image from 'next/image';
import { cover } from '@/components/artwork/covers';
import { BidiText } from '@/components/common/BidiText';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';

export interface EditorialHeroBannerProps {
  featuredTrack?: PublicAudioItem | null;
  allTracks?: PublicAudioItem[];
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function EditorialHeroBanner({ featuredTrack, allTracks = [] }: EditorialHeroBannerProps) {
  const { currentTrack, isPlaying, playTrack, addToQueue } = useAudioPlayer();
  const [queuedFeedback, setQueuedFeedback] = useState(false);
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);

  const track = featuredTrack;

  const isCurrentTrackPlaying = track && currentTrack?.id === track.id && isPlaying;

  const handlePlayNow = () => {
    if (!track) return;
    playTrack(track, allTracks.length > 0 ? allTracks : [track]);
  };

  const handleAddToQueue = () => {
    if (!track) return;
    addToQueue(track);
    setQueuedFeedback(true);
    setTimeout(() => setQueuedFeedback(false), 2000);
  };

  if (!track) return null;
  const art =
    track.coverImageUrl && !track.coverImageUrl.startsWith('/artwork/')
      ? cover(track.coverImageUrl)
      : '/artwork/listening/dusk.webp';

  return (
    <section
      aria-label="Featured audio"
      className="relative isolate overflow-hidden rounded-2xl bg-[#10383a]"
    >
      <Image
        src={art}
        alt=""
        fill
        priority
        unoptimized
        className="-z-20 object-cover object-right sm:!left-auto sm:!w-[60%]"
        onError={(e) => {
          if (art !== '/artwork/listening/dusk.webp')
            e.currentTarget.src = '/artwork/listening/dusk.webp';
        }}
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#082725] via-[#082725]/70 to-transparent sm:via-[#082725]" />
      <div
        dir="ltr"
        className="flex min-h-44 sm:min-h-60 flex-col justify-center items-start p-5 sm:p-8"
      >
        <div className="w-[70%] sm:w-3/5 space-y-1">
          {track.titleAr && (
            <p
              lang="ar"
              dir="rtl"
              className="text-left font-arabic text-xl sm:text-3xl font-bold text-amber-100 leading-snug line-clamp-2"
            >
              {track.titleAr}
            </p>
          )}
          <h1 className="text-xl sm:text-3xl font-bold leading-tight line-clamp-2">
            <BidiText>{track.title}</BidiText>
          </h1>
          <p className="text-sm text-neutral-200">
            {track.creator && <Link href={`/creators/${track.creator.slug}`}>{track.creator.name}</Link>}
            {!!track.audioSource?.durationSeconds && (
              <span> · {formatDuration(track.audioSource.durationSeconds)}</span>
            )}
          </p>
        </div>
        <div className="flex gap-2 mt-4 items-center text-sm">
          <button
            onClick={handlePlayNow}
            className="flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-bold text-[#082725]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d={isCurrentTrackPlaying ? 'M5 4h5v16H5z M14 4h5v16h-5z' : 'M6 3v18l15-9Z'} />
            </svg>
            {isCurrentTrackPlaying ? 'Pause' : 'Listen'}
          </button>
          <button
            aria-label="Add to playlist"
            onClick={() => setIsPlaylistModalOpen(true)}
            className="size-11 rounded-full border border-white/50 bg-black/30 text-2xl"
          >
            +
          </button>
          <button onClick={handleAddToQueue} className="hidden sm:block min-h-11 px-3 font-semibold">
            {queuedFeedback ? 'Added to queue' : 'Add to queue'}
          </button>
        </div>
      </div>
      <AddToPlaylistModal
        track={track || null}
        isOpen={isPlaylistModalOpen}
        onClose={() => setIsPlaylistModalOpen(false)}
      />
    </section>
  );
}
