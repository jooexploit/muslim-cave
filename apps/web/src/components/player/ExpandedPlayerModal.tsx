'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { AudioArtwork, BidiText, FavoriteHeartButton, SaveOfflineButton } from '@/components/common';
import { RadioArtwork } from '@/components/artwork/RadioArtwork';

export interface ExpandedPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenQueue?: () => void;
}

function formatCurrentTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDuration(seconds: number): string {
  if (isNaN(seconds) || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * ExpandedPlayerModal
 * Supports both continuous Islamic Live Radio broadcasts and standard finite AudioTracks.
 */
export function ExpandedPlayerModal({
  isOpen,
  onClose,
  onOpenQueue,
}: ExpandedPlayerModalProps) {
  const {
    currentTrack,
    currentStation,
    isRadio,
    isPlaying,
    isLoading,
    isReconnecting,
    currentTime,
    duration,
    hasNext,
    hasPrevious,
    repeatMode,
    isShuffle,
    toggleRepeat,
    toggleShuffle,
    playNext,
    playPrevious,
    stopPlayback,
    togglePlayPause,
    seek,
    seekRelative,
  } = useAudioPlayer();

  const sheetRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number; scrollTop: number } | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const scrollTop = sheetRef.current?.scrollTop ?? 0;
    touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now(), scrollTop };
    setIsDragging(true);
  };

  const handleSheetTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    if (start.scrollTop > 4) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dy > 6 && dy > Math.abs(dx)) {
      setDragOffsetY(Math.min(320, dy));
    }
  };

  const handleSheetTouchEnd = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setIsDragging(false);
    if (start && dragOffsetY > 0) {
      const elapsed = Math.max(1, Date.now() - start.time);
      const velocity = dragOffsetY / elapsed;
      if (dragOffsetY > 85 || velocity > 0.45) {
        setDragOffsetY(0);
        onClose();
        return;
      }
    }
    setDragOffsetY(0);
  };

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

  if (!currentTrack && (!isRadio || !currentStation)) return null;

  const effectiveDuration = duration || currentTrack?.audioSource?.durationSeconds || 0;
  const progressPercent =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isRadio) return;
    const nextTime = parseFloat(e.target.value);
    seek(nextTime);
  };

  return (
    <div
      data-testid="expanded-player-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Expanded Audio Player"
      className={`fixed inset-0 z-50 select-none transition-opacity duration-250 ease-[var(--ease-out)] ${
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* 1. Backdrop Scrim */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
      />

      {/* 2. Slide-up Sheet Panel (Swipe Down to Collapse) */}
      <div
        ref={sheetRef}
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        style={
          isOpen && dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)` }
            : undefined
        }
        className={`absolute inset-x-0 bottom-0 top-6 sm:top-10 max-h-[100dvh] bg-gradient-to-b ${
          isRadio
            ? 'from-[#0d2218] via-[#121212] to-[#121212]'
            : 'from-[#1b2b21] via-[#121212] to-[#121212]'
        } text-foreground flex flex-col justify-between px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:p-8 rounded-t-3xl border-t border-brand-green/20 shadow-heavy overflow-y-auto transform ${
          isDragging ? 'transition-none' : 'transition-transform duration-300 ease-out'
        } motion-reduce:transition-none motion-reduce:transform-none ${
          isOpen ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* Top Header Bar */}
        <div>
          {/* Mobile pull handle */}
          <div className="flex justify-center -mt-2 mb-3 sm:hidden" aria-hidden="true">
            <span className="w-12 h-1.5 rounded-full bg-white/25" />
          </div>

          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={onClose}
              aria-label="Collapse player"
              className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-all duration-150 active:scale-[0.97] mc-button-press focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {/* Context Title / Live Badge */}
            <div className="text-center px-4">
              {isRadio && currentStation ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Islamic Live Radio • إذاعة مباشرة</span>
                </div>
              ) : (
                <span className="text-[11px] font-bold tracking-widest uppercase text-foreground-secondary">
                  {currentTrack?.series?.title || 'Now Playing'}
                </span>
              )}
            </div>

            {/* Top Right: Stop button for Radio or Close for Modal */}
            {isRadio ? (
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onClose();
                }}
                title="Stop Radio Broadcast"
                aria-label="Stop Radio Broadcast"
                className="w-10 h-10 rounded-full bg-red-950/40 hover:bg-red-900/60 border border-red-800/40 text-red-300 flex items-center justify-center transition-all duration-150 active:scale-[0.97]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            ) : (
              <div className="w-10" />
            )}
          </div>
        </div>

        {/* Center Artwork Area */}
        <div className="my-auto py-6 sm:py-8 flex flex-col items-center justify-center">
          <div className="relative group max-w-[280px] sm:max-w-[340px] md:max-w-[380px] w-full">
            {isRadio && currentStation ? (
              <RadioArtwork
                station={currentStation}
                size="full"
                aspectRatio="square"
                priority={true}
                className="shadow-2xl ring-1 ring-white/10"
              />
            ) : (
              <AudioArtwork
                track={currentTrack}
                size="full"
                aspectRatio="square"
                priority={true}
                className="shadow-2xl ring-1 ring-white/10"
              />
            )}
          </div>

          {/* Titles & Metadata */}
          <div className="w-full max-w-[380px] mt-6 text-center space-y-1.5">
            {isRadio && currentStation ? (
              <>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug">
                  <BidiText>{currentStation.name}</BidiText>
                </h2>
                {currentStation.nameAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-base sm:text-lg font-bold font-arabic text-emerald-400 mt-1"
                  >
                    {currentStation.nameAr}
                  </p>
                )}
                <p className="text-xs sm:text-sm text-foreground-secondary mt-1">
                  {currentStation.broadcasterName}
                  {currentStation.countryName ? ` • ${currentStation.countryName}` : ''}
                </p>
                {currentStation.publicAttribution && (
                  <p className="text-[11px] text-foreground-muted mt-2 leading-relaxed px-4">
                    {currentStation.publicAttribution}
                  </p>
                )}
              </>
            ) : currentTrack ? (
              <>
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug">
                    <BidiText>{currentTrack.title}</BidiText>
                  </h2>
                  <SaveOfflineButton track={currentTrack} size="md" />
                  <FavoriteHeartButton track={currentTrack} size="md" />
                </div>
                {currentTrack.titleAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-base sm:text-lg font-bold font-arabic text-emerald-400"
                  >
                    {currentTrack.titleAr}
                  </p>
                )}
                <p className="text-xs sm:text-sm text-foreground-secondary">
                  {currentTrack.creator?.name || 'Muslim Cave'}
                </p>
              </>
            ) : null}
          </div>
        </div>

        {/* Bottom Playback Transport Section */}
        <div className="w-full max-w-lg mx-auto space-y-4">
          {isRadio && currentStation ? (
            /* DEDICATED RADIO TRANSPORT: NO SEEK SLIDER, NO FAKE DURATION */
            <div className="space-y-4">
              <div className="flex flex-col items-center justify-center py-2 space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-semibold uppercase tracking-wider">
                    {isReconnecting
                      ? 'Reconnecting to stream...'
                      : isPlaying
                      ? 'Continuous Live Broadcast'
                      : 'Live Broadcast Paused'}
                  </span>
                </div>
                <p className="text-[11px] text-foreground-muted">
                  Continuous 24/7 official radio streaming • لا يوجد حد زمني للبث
                </p>
              </div>

              {/* Main Circular Play Button */}
              <div className="flex items-center justify-center gap-6 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    onClose();
                  }}
                  title="Stop Radio Broadcast"
                  className="w-12 h-12 rounded-full bg-surface-elevated hover:bg-surface-hover border border-border-subtle text-white/70 hover:text-white flex items-center justify-center active:scale-95 transition-all"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="6" y="6" width="12" height="12" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={isLoading && !isPlaying}
                  aria-label={isPlaying ? 'Pause broadcast' : 'Play broadcast'}
                  className="w-16 h-16 rounded-full bg-brand-green hover:scale-105 active:scale-95 text-black flex items-center justify-center shadow-heavy transition-transform focus:outline-none"
                >
                  {isPlaying ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </svg>
                  ) : (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </button>

                <div className="w-12 h-12" />
              </div>
            </div>
          ) : (
            /* FINITE TRACK TRANSPORT: COMPLETE SCRUBBER & CONTROLS */
            <>
              {/* Scrubber Progress Bar */}
              <div dir="ltr" className="space-y-1.5">
                <div className="relative flex items-center py-1 group">
                  <input
                    type="range"
                    min="0"
                    max={effectiveDuration || 1}
                    step="0.1"
                    value={currentTime}
                    onChange={handleSeekChange}
                    aria-label="Seek track position"
                    aria-valuemin={0}
                    aria-valuemax={effectiveDuration}
                    aria-valuenow={currentTime}
                    aria-valuetext={`${formatCurrentTime(currentTime)} of ${formatDuration(
                      effectiveDuration,
                    )}`}
                    className="w-full h-1.5 bg-surface-highlight rounded-lg appearance-none cursor-pointer focus:outline-none accent-brand-green"
                    style={{
                      background: `linear-gradient(to right, #1ed760 0%, #1ed760 ${progressPercent}%, #282828 ${progressPercent}%, #282828 100%)`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-foreground-secondary">
                  <span>{formatCurrentTime(currentTime)}</span>
                  <span>{formatDuration(effectiveDuration)}</span>
                </div>
              </div>

              {/* Main Transport Controls */}
              <div className="flex items-center justify-center gap-3 sm:gap-5 pt-2">
                {/* Shuffle */}
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
                  aria-pressed={isShuffle}
                  title={isShuffle ? 'Shuffle On' : 'Shuffle Off'}
                  className={`p-2 rounded-full transition-colors duration-150 active:scale-[0.95] ${
                    isShuffle ? 'text-brand-green' : 'text-foreground-muted hover:text-white'
                  }`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="16 3 21 3 21 8" />
                    <line x1="4" y1="20" x2="21" y2="3" />
                    <polyline points="21 16 21 21 16 21" />
                    <line x1="15" y1="15" x2="21" y2="21" />
                    <line x1="4" y1="4" x2="9" y2="9" />
                  </svg>
                </button>

                {/* Previous Track */}
                <button
                  type="button"
                  onClick={playPrevious}
                  disabled={!hasPrevious}
                  aria-label="Previous track"
                  className="text-foreground-secondary hover:text-white disabled:opacity-30 disabled:cursor-not-allowed p-2 rounded-full transition-all duration-150 active:scale-[0.97] mc-button-press"
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="19 20 9 12 19 4 19 20" />
                    <line x1="5" y1="19" x2="5" y2="5" />
                  </svg>
                </button>

                {/* Rewind 10 seconds */}
                <button
                  type="button"
                  onClick={() => seekRelative(-10)}
                  aria-label="Rewind 10 seconds"
                  className="text-foreground-secondary hover:text-white p-2 rounded-full transition-all duration-150 active:scale-[0.97] mc-button-press"
                >
                  <div className="relative flex items-center justify-center">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                      <path d="M3 3v5h5" />
                    </svg>
                    <span className="absolute text-[8px] font-bold font-mono text-white mt-0.5">
                      10
                    </span>
                  </div>
                </button>

                {/* Big Center Play/Pause Button */}
                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={isLoading && !isPlaying}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-white hover:bg-brand-green text-black flex items-center justify-center shadow-heavy transition-all duration-150 active:scale-[0.97] mc-button-press disabled:opacity-40 focus:outline-none"
                >
                  {isPlaying ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </svg>
                  ) : (
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="ml-1"
                      aria-hidden="true"
                    >
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </button>

                {/* Forward 10 seconds */}
                <button
                  type="button"
                  onClick={() => seekRelative(10)}
                  aria-label="Fast forward 10 seconds"
                  className="text-foreground-secondary hover:text-white p-2 rounded-full transition-all duration-150 active:scale-[0.97] mc-button-press"
                >
                  <div className="relative flex items-center justify-center">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                    </svg>
                    <span className="absolute text-[8px] font-bold font-mono text-white mt-0.5">
                      10
                    </span>
                  </div>
                </button>

                {/* Next Track */}
                <button
                  type="button"
                  onClick={playNext}
                  disabled={!hasNext}
                  aria-label="Next track"
                  className="text-foreground-secondary hover:text-white disabled:opacity-30 disabled:cursor-not-allowed p-2 rounded-full transition-all duration-150 active:scale-[0.97] mc-button-press"
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="5 4 15 12 5 20 5 4" />
                    <line x1="19" y1="5" x2="19" y2="19" />
                  </svg>
                </button>

                {/* Repeat */}
                <button
                  type="button"
                  onClick={toggleRepeat}
                  aria-label={`Repeat: ${repeatMode}`}
                  title={repeatMode === 'off' ? 'Repeat Off' : repeatMode === 'all' ? 'Repeat All' : 'Repeat One'}
                  className={`relative p-2 rounded-full transition-colors duration-150 active:scale-[0.95] ${
                    repeatMode !== 'off' ? 'text-brand-green' : 'text-foreground-muted hover:text-white'
                  }`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="17 1 21 5 17 9" />
                    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                    <polyline points="7 23 3 19 7 15" />
                    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                  </svg>
                  {repeatMode === 'one' && (
                    <span className="absolute -top-0.5 -right-0.5 text-[9px] font-bold bg-brand-green text-black rounded-full w-3.5 h-3.5 flex items-center justify-center">
                      1
                    </span>
                  )}
                </button>
              </div>

              {/* Queue Button for finite tracks */}
              {onOpenQueue && (
                <div className="flex items-center justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQueue();
                    }}
                    className="flex items-center gap-1.5 text-xs text-foreground-secondary hover:text-white py-1.5 px-3.5 rounded-full bg-surface-elevated border border-border-subtle active:scale-[0.97] mc-button-press transition-all"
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
                      <line x1="8" y1="6" x2="21" y2="6" />
                      <line x1="8" y1="12" x2="21" y2="12" />
                      <line x1="8" y1="18" x2="21" y2="18" />
                    </svg>
                    <span>Queue</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
