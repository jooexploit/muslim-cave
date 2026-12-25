'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { AudioArtwork, BidiText, FavoriteHeartButton, SaveOfflineButton } from '@/components/common';
import { RadioArtwork } from '@/components/artwork/RadioArtwork';
import { QueueDrawer } from './QueueDrawer';
import { ExpandedPlayerModal } from './ExpandedPlayerModal';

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

export function AudioPlayerBar() {
  const {
    currentTrack,
    currentStation,
    isRadio,
    isPlaying,
    isLoading,
    isReconnecting,
    currentTime,
    duration,
    volume,
    isMuted,
    error,
    queue,
    hasNext,
    hasPrevious,
    playNext,
    playPrevious,
    stopPlayback,
    dismissMiniPlayer,
    togglePlayPause,
    seek,
    seekRelative,
    setVolume,
    toggleMute,
    retryPlayback,
  } = useAudioPlayer();

  const { isFavorite, recordPlayback } = useLibrary();

  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [miniDragY, setMiniDragY] = useState(0);
  const [isMiniDragging, setIsMiniDragging] = useState(false);
  const miniTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const miniSwipeHandledRef = useRef(false);

  // Record playback progress (throttled to every 4s, plus on pause/track-change) without re-rendering on every tick
  const lastRecordedTimeRef = useRef<number>(0);
  const latestProgressRef = useRef<{ track: typeof currentTrack; time: number; dur: number }>({
    track: null,
    time: 0,
    dur: 0,
  });

  useEffect(() => {
    const effectiveDur = currentTrack
      ? duration || currentTrack.audioSource?.durationSeconds || 0
      : 0;
    latestProgressRef.current = { track: currentTrack, time: currentTime, dur: effectiveDur };

    if (isRadio || !currentTrack || !isPlaying || currentTime <= 0) return;
    if (Math.abs(currentTime - lastRecordedTimeRef.current) >= 4) {
      lastRecordedTimeRef.current = currentTime;
      recordPlayback(currentTrack, currentTime, effectiveDur);
    }
  }, [isRadio, currentTrack, isPlaying, currentTime, duration, recordPlayback]);

  // Flush final playback position when pausing or switching tracks
  useEffect(() => {
    if (isRadio || isPlaying) return;
    const { track, time, dur } = latestProgressRef.current;
    if (track && time > 0) {
      recordPlayback(track, time, dur);
    }
  }, [isRadio, isPlaying, currentTrack?.id, recordPlayback]);

  const handleMiniTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    miniTouchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
    miniSwipeHandledRef.current = false;
    setIsMiniDragging(true);
  };

  const handleMiniTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = miniTouchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // Only engage vertical drag when vertical movement dominates
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
      const clamped = Math.max(-72, Math.min(72, dy));
      setMiniDragY(clamped);
    }
  };

  const handleMiniTouchEnd = () => {
    const start = miniTouchStartRef.current;
    miniTouchStartRef.current = null;
    setIsMiniDragging(false);

    if (start && Math.abs(miniDragY) > 10) {
      const elapsed = Math.max(1, Date.now() - start.time);
      const velocity = miniDragY / elapsed;
      if (miniDragY <= -36 || velocity < -0.35) {
        miniSwipeHandledRef.current = true;
        setMiniDragY(0);
        setIsExpanded(true);
        return;
      }
      if (miniDragY >= 44 || velocity > 0.35) {
        miniSwipeHandledRef.current = true;
        setMiniDragY(0);
        dismissMiniPlayer();
        return;
      }
    }
    setMiniDragY(0);
  };

  const effectiveDuration = currentTrack
    ? duration || currentTrack.audioSource?.durationSeconds || 0
    : 0;

  const progressPercent =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!currentTrack || isRadio) return;
    const nextTime = parseFloat(e.target.value);
    seek(nextTime);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVolume = parseFloat(e.target.value);
    setVolume(nextVolume);
  };

  const isPlayerActive = !!currentTrack || (isRadio && !!currentStation);

  return (
    <>
      {/* ============================================================== */}
      {/* 1. MOBILE COMPACT FLOATING MINIPLAYER (Swipe Up=Expand, Down=Hide) */}
      {/* ============================================================== */}
      <div
        data-testid="mobile-miniplayer"
        onTouchStart={handleMiniTouchStart}
        onTouchMove={handleMiniTouchMove}
        onTouchEnd={handleMiniTouchEnd}
        style={
          isPlayerActive && miniDragY !== 0
            ? { transform: `translateY(${miniDragY}px)` }
            : undefined
        }
        className={`md:hidden fixed bottom-[calc(3.75rem+env(safe-area-inset-bottom,0px))] left-2 right-2 z-40 bg-[#181818]/95 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden shadow-2xl select-none touch-pan-x ${
          isMiniDragging ? 'transition-none' : 'transition-all duration-300 ease-out'
        } motion-reduce:transition-none motion-reduce:transform-none ${
          isPlayerActive ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        {/* Top 2px indicator: Scrubber for tracks, or pulsing emerald bar for live radio */}
        <div
          dir="ltr"
          className="h-[2px] w-full bg-white/10 relative overflow-hidden"
        >
          {isRadio ? (
            <div className="h-full w-full bg-brand-green/80 animate-pulse" />
          ) : (
            <div
              className="h-full bg-brand-green transition-all duration-150"
              style={{ width: `${progressPercent}%` }}
            />
          )}
        </div>

        <div className="h-14 px-3 flex items-center justify-between gap-2.5">
          {/* Tapping or swiping up opens the ExpandedPlayerModal */}
          <div
            onClick={() => {
              if (miniSwipeHandledRef.current) {
                miniSwipeHandledRef.current = false;
                return;
              }
              setIsExpanded(true);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                setIsExpanded(true);
              }
            }}
            className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer focus:outline-none active:scale-[0.99] transition-transform duration-100"
            aria-label="Expand now playing details"
          >
            {isRadio && currentStation ? (
              <RadioArtwork station={currentStation} size="xs" />
            ) : (
              <AudioArtwork track={currentTrack} size="xs" />
            )}

            <div className="min-w-0 flex-1">
              {isRadio && currentStation ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-brand-green uppercase tracking-wider bg-brand-green/10 px-1.5 py-0.2 rounded">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-ping" />
                      <span>Live</span>
                    </span>
                    <h4 className="text-xs font-bold text-white truncate leading-tight">
                      <BidiText>{currentStation.name}</BidiText>
                    </h4>
                  </div>
                  <p className="text-[11px] text-foreground-secondary truncate mt-0.5">
                    {currentStation.broadcasterName}
                  </p>
                </>
              ) : (
                <>
                  <h4 className="text-xs font-bold text-white truncate leading-tight">
                    <BidiText>{currentTrack?.title || 'No track playing'}</BidiText>
                  </h4>
                  <p className="text-[11px] text-foreground-secondary truncate mt-0.5">
                    {currentTrack?.creator?.name || 'Muslim Cave'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Right Action buttons with compliant 44px+ touch targets */}
          <div className="flex items-center gap-1 flex-shrink-0">
            {/* If track: Save Offline & Favorite Heart Button */}
            {!isRadio && currentTrack && (
              <>
                <div className="w-10 h-11 flex items-center justify-center">
                  <SaveOfflineButton track={currentTrack} size="sm" />
                </div>
                <div className="w-11 h-11 flex items-center justify-center">
                  <FavoriteHeartButton track={currentTrack} size="sm" />
                </div>
              </>
            )}

            {/* If radio: Stop / Close Button */}
            {isRadio && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stopPlayback();
                }}
                aria-label="Stop radio broadcast"
                title="Stop radio"
                className="w-10 h-10 rounded-full text-white/50 hover:text-white flex items-center justify-center transition-colors active:scale-95"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}

            {/* Play/Pause Button with 44px hit box */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              disabled={!isPlayerActive || (isLoading && !isPlaying)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-11 h-11 rounded-full bg-white hover:bg-brand-green text-black flex items-center justify-center transition-all duration-150 active:scale-95 mc-button-press shadow-md disabled:opacity-40 focus:outline-none"
            >
              {isPlaying ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="ml-0.5"
                  aria-hidden="true"
                >
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. DESKTOP AUDIO PLAYER BAR (Hidden on mobile) */}
      {/* ============================================================== */}
      <aside
        role="region"
        aria-label="Persistent Audio Player"
        className="hidden md:block fixed bottom-0 left-0 right-0 z-50 bg-[#121212]/95 backdrop-blur-md border-t border-[#282828] shadow-heavy text-foreground select-none"
      >
        {/* Error notification banner if stream fails */}
        {error && (
          <div
            role="alert"
            className="bg-red-950/80 border-b border-red-800/50 px-4 py-1.5 text-xs text-red-200 flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-red-400"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={retryPlayback}
              className="text-[11px] underline font-semibold text-red-300 hover:text-white"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Main Desktop Player Container */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 sm:h-22 flex items-center justify-between gap-4">
          {/* LEFT: Media Artwork Thumbnail, Title, Broadcaster & Attribution */}
          <div className="flex items-center gap-3.5 min-w-0 max-w-[32%] flex-1">
            {isRadio && currentStation ? (
              <RadioArtwork station={currentStation} size="sm" />
            ) : (
              <AudioArtwork track={currentTrack} size="sm" />
            )}

            <div className="min-w-0 flex-1">
              {isRadio && currentStation ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-600/40 text-[9.5px] font-bold text-emerald-400 uppercase tracking-wider flex-shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                      <span>Live Radio</span>
                    </span>
                    <h4 className="text-sm font-bold text-white truncate leading-tight">
                      <BidiText>{currentStation.name}</BidiText>
                    </h4>
                  </div>
                  <div className="flex items-baseline gap-1.5 text-xs text-foreground-secondary truncate mt-1">
                    {currentStation.nameAr && (
                      <span dir="rtl" lang="ar" className="font-arabic font-semibold text-emerald-400">
                        {currentStation.nameAr} •
                      </span>
                    )}
                    <span>{currentStation.broadcasterName}</span>
                    {currentStation.countryName && (
                      <span className="text-foreground-muted">({currentStation.countryName})</span>
                    )}
                  </div>
                </>
              ) : currentTrack ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <h4 className="text-sm font-bold text-white truncate leading-tight">
                      <BidiText>{currentTrack.title}</BidiText>
                    </h4>
                    {currentTrack.titleAr && (
                      <BidiText
                        dir="rtl"
                        lang="ar"
                        className="text-xs font-semibold text-foreground-secondary hidden lg:inline font-arabic"
                      >
                        {currentTrack.titleAr}
                      </BidiText>
                    )}
                  </div>
                  <p className="text-xs text-foreground-secondary truncate mt-0.5">
                    {currentTrack.creator ? (
                      <Link
                        href={`/creators/${currentTrack.creator.slug}`}
                        className="hover:text-brand-green hover:underline"
                      >
                        {currentTrack.creator.name}
                      </Link>
                    ) : (
                      <span>Islamic Audio</span>
                    )}
                    {currentTrack.series && (
                      <Link
                        href={`/series/${currentTrack.series.slug}`}
                        className="text-foreground-muted hover:text-white hover:underline ml-1"
                      >
                        • {currentTrack.series.title}
                      </Link>
                    )}
                  </p>
                </>
              ) : (
                <div>
                  <p className="text-xs font-medium text-white/90">No media playing</p>
                  <p className="text-[11px] text-foreground-muted">Select an audio track or live radio station</p>
                </div>
              )}
            </div>

            {/* Save offline & Favorite buttons for finite tracks */}
            {!isRadio && currentTrack && (
              <div className="flex items-center gap-1">
                <SaveOfflineButton track={currentTrack} size="sm" />
                <FavoriteHeartButton track={currentTrack} size="sm" />
              </div>
            )}

            {/* Stop button for radio */}
            {isRadio && (
              <button
                type="button"
                onClick={stopPlayback}
                title="Stop radio broadcast"
                className="px-2 py-1 text-[10.5px] rounded border border-white/10 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors"
              >
                Stop
              </button>
            )}
          </div>

          {/* CENTER: Transport Controls (DEDICATED RADIO MODE VS FINITE TRACK MODE) */}
          <div className="flex flex-col items-center justify-center gap-1.5 flex-1 max-w-xl">
            {isRadio && currentStation ? (
              /* DEDICATED LIVE RADIO CONTROLS */
              <div className="flex flex-col items-center gap-1.5 w-full">
                <div className="flex items-center gap-4">
                  {/* Play/Pause Button */}
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={isLoading && !isPlaying}
                    aria-label={isPlaying ? 'Pause broadcast' : 'Play broadcast'}
                    className="w-11 h-11 rounded-full bg-white hover:bg-brand-green text-black flex items-center justify-center transition-all duration-150 active:scale-[0.97] mc-button-press shadow-md disabled:opacity-40"
                  >
                    {isPlaying ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <rect x="6" y="4" width="4" height="16" />
                        <rect x="14" y="4" width="4" height="16" />
                      </svg>
                    ) : (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="ml-0.5"
                        aria-hidden="true"
                      >
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    )}
                  </button>
                </div>

                {/* Live Status indicator (No Seek Bar, No Fake Duration) */}
                <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {isReconnecting
                      ? 'Reconnecting to broadcast...'
                      : isPlaying
                      ? 'Continuous Live Broadcast • بث إذاعي متواصل'
                      : 'Live Broadcast Paused'}
                  </span>
                </div>
              </div>
            ) : (
              /* FINITE TRACK CONTROLS & SCRUBBER */
              <>
                <div className="flex items-center gap-4">
                  {/* Previous Track */}
                  <button
                    type="button"
                    onClick={playPrevious}
                    disabled={!hasPrevious}
                    aria-label="Previous track"
                    className="text-foreground-secondary hover:text-white transition-all duration-150 p-1.5 rounded-full active:scale-[0.97] mc-button-press disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polygon points="19 20 9 12 19 4 19 20" />
                      <line x1="5" y1="19" x2="5" y2="5" />
                    </svg>
                  </button>

                  {/* Seek Backward 10s */}
                  <button
                    type="button"
                    onClick={() => seekRelative(-10)}
                    disabled={!currentTrack}
                    aria-label="Rewind 10 seconds"
                    className="text-foreground-secondary hover:text-white transition-all duration-150 p-1.5 rounded-full active:scale-[0.97] mc-button-press disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <div className="relative flex items-center justify-center">
                      <svg
                        width="19"
                        height="19"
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
                      <span className="absolute text-[7px] font-bold font-mono text-white mt-0.5">
                        10
                      </span>
                    </div>
                  </button>

                  {/* Play/Pause Button */}
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={!currentTrack || (isLoading && !isPlaying)}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-10 h-10 rounded-full bg-white hover:bg-brand-green text-black flex items-center justify-center transition-all duration-150 active:scale-[0.97] mc-button-press shadow-md disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    {isPlaying ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <rect x="6" y="4" width="4" height="16" />
                        <rect x="14" y="4" width="4" height="16" />
                      </svg>
                    ) : (
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="ml-0.5"
                        aria-hidden="true"
                      >
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    )}
                  </button>

                  {/* Seek Forward 10s */}
                  <button
                    type="button"
                    onClick={() => seekRelative(10)}
                    disabled={!currentTrack}
                    aria-label="Fast forward 10 seconds"
                    className="text-foreground-secondary hover:text-white transition-all duration-150 p-1.5 rounded-full active:scale-[0.97] mc-button-press disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <div className="relative flex items-center justify-center">
                      <svg
                        width="19"
                        height="19"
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
                      <span className="absolute text-[7px] font-bold font-mono text-white mt-0.5">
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
                    className="text-foreground-secondary hover:text-white transition-all duration-150 p-1.5 rounded-full active:scale-[0.97] mc-button-press disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polygon points="5 4 15 12 5 20 5 4" />
                      <line x1="19" y1="5" x2="19" y2="19" />
                    </svg>
                  </button>
                </div>

                {/* Scrubber Row - explicitly locked to dir="ltr" */}
                <div
                  dir="ltr"
                  className="w-full flex items-center gap-2.5 text-[11px] font-mono text-foreground-secondary"
                >
                  <span className="w-9 text-right tabular-nums">
                    {formatCurrentTime(currentTime)}
                  </span>
                  <div className="relative flex-1 flex items-center group py-1">
                    <input
                      type="range"
                      min="0"
                      max={effectiveDuration || 1}
                      step="0.1"
                      disabled={!currentTrack}
                      value={currentTime}
                      onChange={handleSeekChange}
                      aria-label="Seek track position"
                      aria-valuemin={0}
                      aria-valuemax={effectiveDuration}
                      aria-valuenow={currentTime}
                      aria-valuetext={`${formatCurrentTime(currentTime)} of ${formatDuration(
                        effectiveDuration,
                      )}`}
                      className="w-full h-1 bg-surface-highlight rounded-lg appearance-none cursor-pointer focus:outline-none accent-brand-green disabled:opacity-30 disabled:cursor-not-allowed"
                      style={{
                        background: `linear-gradient(to right, #1ed760 0%, #1ed760 ${progressPercent}%, #282828 ${progressPercent}%, #282828 100%)`,
                      }}
                    />
                  </div>
                  <span className="w-9 tabular-nums">
                    {formatDuration(effectiveDuration)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Volume Slider & Queue Control */}
          <div className="flex items-center justify-end gap-3 min-w-0 max-w-[30%] flex-1">
            {/* Audio Stream Protocol / Bitrate Badge */}
            {isRadio && currentStation ? (
              <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded bg-surface-elevated text-[10px] font-mono text-emerald-400 uppercase border border-emerald-800/40">
                {currentStation.streamProtocol} STREAM
              </span>
            ) : currentTrack?.audioSource?.bitrateKbps ? (
              <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded bg-surface-elevated text-[10.5px] font-mono text-foreground-muted uppercase border border-border-subtle">
                {`${currentTrack.audioSource.bitrateKbps} kbps`}
              </span>
            ) : null}

            {/* Volume Control - locked to dir="ltr" */}
            <div dir="ltr" className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute volume' : 'Mute volume'}
                className="text-foreground-secondary hover:text-white transition-all duration-150 p-1.5 rounded-full active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green"
              >
                {isMuted || volume === 0 ? (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : volume < 0.5 ? (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  </svg>
                ) : (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                  </svg>
                )}
              </button>

              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                aria-label="Adjust player volume"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((isMuted ? 0 : volume) * 100)}
                className="w-16 sm:w-20 h-1 bg-surface-highlight rounded-lg appearance-none cursor-pointer focus:outline-none accent-brand-green hidden sm:inline-block"
                style={{
                  background: `linear-gradient(to right, #ffffff 0%, #ffffff ${
                    (isMuted ? 0 : volume) * 100
                  }%, #282828 ${(isMuted ? 0 : volume) * 100}%, #282828 100%)`,
                }}
              />
            </div>

            {/* Queue Toggle Button (only when tracks exist) */}
            {!isRadio && (
              <button
                type="button"
                onClick={() => setIsQueueOpen(!isQueueOpen)}
                title="Toggle Playback Queue"
                aria-label="Toggle Playback Queue"
                className={`relative p-2 rounded-lg transition-all duration-150 active:scale-[0.97] mc-button-press flex items-center justify-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-green ${
                  isQueueOpen
                    ? 'bg-brand-green text-black font-bold'
                    : 'text-foreground-secondary hover:text-white hover:bg-surface-elevated'
                }`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>

                {queue.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-brand-green text-black font-bold text-[9px] w-4 h-4 rounded-full flex items-center justify-center shadow-sm">
                    {queue.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Expanded Player Modal */}
      <ExpandedPlayerModal
        isOpen={isExpanded}
        onClose={() => setIsExpanded(false)}
        onOpenQueue={() => {
          setIsExpanded(false);
          setIsQueueOpen(true);
        }}
      />

      {/* Queue Drawer */}
      <QueueDrawer isOpen={isQueueOpen} onClose={() => setIsQueueOpen(false)} />
    </>
  );
}
