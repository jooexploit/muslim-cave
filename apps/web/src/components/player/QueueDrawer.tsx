'use client';

import React, { useEffect } from 'react';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { AudioArtwork, BidiText, AudioEqualizer } from '@/components/common';

export interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * QueueDrawer
 * Emil Kowalski-inspired sliding queue drawer:
 * 1. Smooth hardware-accelerated drawer transition using --ease-drawer.
 * 2. Backdrop scrim with --ease-out opacity fade.
 * 3. 3-bar GPU-composited AudioEqualizer on currently active track.
 * 4. Strict prefers-reduced-motion compliance.
 * 5. Keyboard ESC accessibility and tactile button presses.
 */
export function QueueDrawer({ isOpen, onClose }: QueueDrawerProps) {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    playFromQueue,
    removeFromQueue,
    moveInQueue,
    clearQueue,
  } = useAudioPlayer();

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const nextUpTracks = queue.map((track, index) => ({ track, index }));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio Playback Queue"
      className={`fixed inset-0 z-50 select-none transition-opacity duration-250 ease-[var(--ease-out)] ${
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* 1. Backdrop scrim */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      {/* 2. Slide-over panel */}
      <div
        className={`absolute inset-y-0 end-0 z-10 w-full sm:w-96 bg-[#181818]/98 backdrop-blur-xl border-s border-[#282828] shadow-heavy flex flex-col text-foreground transform transition-transform duration-350 ease-[var(--ease-drawer)] motion-reduce:transition-opacity motion-reduce:transform-none ${
          isOpen ? 'translate-x-0' : 'ltr:translate-x-full rtl:-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="p-4 border-b border-[#282828] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-brand-green"
              aria-hidden="true"
            >
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
            <h2 className="font-bold text-base text-white">Playback Queue</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-brand-green font-mono font-semibold">
              {queue.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {queue.length > 1 && (
              <button
                type="button"
                onClick={clearQueue}
                className="text-xs text-foreground-muted hover:text-white hover:underline px-2 py-1 rounded transition-colors active:scale-[0.97] mc-button-press"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close queue"
              className="p-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white transition-all duration-150 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6 scrollbar-none">
          {/* Section 1: Now Playing */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted mb-2.5">
              Now Playing
            </h3>
            {currentTrack ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-elevated border border-brand-green/30 shadow-sm">
                <AudioArtwork track={currentTrack} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <h4 className="text-sm font-bold text-brand-green truncate">
                      <BidiText>{currentTrack.title}</BidiText>
                    </h4>
                    {/* GPU-Composited Equalizer */}
                    <AudioEqualizer size="sm" barColorClass="bg-brand-green" isPlaying={isPlaying} />
                  </div>
                  <p className="text-xs text-foreground-secondary truncate mt-0.5">
                    {currentTrack.creator?.name || 'Islamic Audio'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-foreground-muted italic">Nothing currently playing</p>
            )}
          </div>

          {/* Section 2: Next Up */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
                Next In Queue
              </h3>
              {queue.length > 0 && (
                <span className="text-[11px] font-mono text-foreground-muted">
                  {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
                </span>
              )}
            </div>

            {queue.length === 0 ? (
              <div className="text-center py-8 text-foreground-muted text-xs bg-surface-elevated/40 rounded-xl border border-dashed border-border-subtle p-4">
                <p>Queue is empty.</p>
                <p className="text-[11px] mt-1 text-foreground-muted/80">
                  Select a track or series to populate the continuous queue.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5" role="list">
                {nextUpTracks.map(({ track, index }) => {
                  const isCurrent = queueIndex === index;
                  const duration = formatDuration(track.audioSource?.durationSeconds);

                  return (
                    <div
                      key={`${track.id}-${index}`}
                      role="listitem"
                      onClick={() => playFromQueue(index)}
                      className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all duration-150 active:scale-[0.98] ${
                        isCurrent
                          ? 'bg-brand-green/10 text-brand-green border border-brand-green/30'
                          : 'hover:bg-surface-elevated text-foreground-secondary hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-5 text-center text-xs font-mono text-foreground-muted group-hover:text-white">
                          {isCurrent ? (
                            <AudioEqualizer size="xs" isPlaying={isPlaying} />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <AudioArtwork track={track} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-semibold truncate ${isCurrent ? 'text-brand-green' : 'text-white'}`}>
                            <BidiText>{track.title}</BidiText>
                          </p>
                          <p className="text-[10px] text-foreground-muted truncate">
                            {track.creator?.name || 'Reciter'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-[11px] font-mono text-foreground-muted tabular-nums">
                          {duration}
                        </span>

                        {/* Remove item button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFromQueue(index);
                          }}
                          aria-label={`Remove ${track.title} from queue`}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-surface-highlight text-foreground-muted hover:text-white transition-opacity active:scale-[0.92]"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
