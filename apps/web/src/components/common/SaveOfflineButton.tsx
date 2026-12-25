'use client';

import React, { useEffect, useState } from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';
import {
  isTrackSavedOffline,
  removeTrackOffline,
  saveTrackOffline,
  SAVED_TRACKS_EVENT,
} from '@/services/offline-audio';

export interface SaveOfflineButtonProps {
  track: PublicAudioItem;
  size?: 'sm' | 'md';
  className?: string;
}

export function SaveOfflineButton({
  track,
  size = 'sm',
  className = '',
}: SaveOfflineButtonProps) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setSaved(isTrackSavedOffline(track.id));
    sync();
    window.addEventListener(SAVED_TRACKS_EVENT, sync);
    return () => window.removeEventListener(SAVED_TRACKS_EVENT, sync);
  }, [track.id]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (saving) return;

    setErrorMsg(null);
    if (saved) {
      await removeTrackOffline(track.id);
      return;
    }

    setSaving(true);
    try {
      await saveTrackOffline(track);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save offline');
      setTimeout(() => setErrorMsg(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const btnClass =
    size === 'md'
      ? 'w-10 h-10 min-w-[40px] min-h-[40px]'
      : 'w-8 h-8 min-w-[32px] min-h-[32px]';
  const iconSize = size === 'md' ? 18 : 16;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={saving}
      title={
        errorMsg
          ? errorMsg
          : saving
            ? 'Saving for offline...'
            : saved
              ? 'Saved offline (click to remove)'
              : 'Save for offline listening'
      }
      aria-label={
        saved
          ? `Remove ${track.title} from offline downloads`
          : `Save ${track.title} for offline listening`
      }
      aria-pressed={saved}
      className={`rounded-full flex items-center justify-center transition-colors duration-150 active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${btnClass} ${
        errorMsg
          ? 'text-red-400'
          : saved
            ? 'text-brand-green hover:text-brand-hover'
            : 'text-foreground-muted hover:text-white'
      } ${className}`}
    >
      {saving ? (
        <span
          className="border-2 border-brand-green border-t-transparent rounded-full animate-spin"
          style={{ width: iconSize - 2, height: iconSize - 2 }}
        />
      ) : saved ? (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ) : (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      )}
    </button>
  );
}
