'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useLibrary, Playlist } from '@/contexts/LibraryContext';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { AppShell } from '@/components/layout/AppShell';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { BidiText } from '@/components/common/BidiText';
import { CreationsManager } from '@/components/music-free/CreationsManager';
import { getCreationsSync } from '@/services/creations-storage';
import {
  getSavedOfflineTracks,
  removeTrackOffline,
  SAVED_TRACKS_EVENT,
  type SavedOfflineTrack,
} from '@/services/offline-audio';

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentTab = searchParams.get('tab') || 'favorites';
  const selectedPlaylistId = searchParams.get('id');

  const {
    isLoaded,
    favorites,
    playlists,
    recentlyPlayed,
    toggleFavorite,
    createPlaylist,
    deletePlaylist,
    renamePlaylist,
    removeFromPlaylist,
    reorderPlaylistTracks,
    clearRecentlyPlayed,
  } = useLibrary();

  const { currentTrack, isPlaying, playTrack, seek } = useAudioPlayer();

  // Create playlist modal / form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');

  // Rename playlist state
  const [isEditingPlaylist, setIsEditingPlaylist] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Active playlist
  const activePlaylist: Playlist | undefined =
    playlists.find((p) => p.id === selectedPlaylistId) || playlists[0];

  useEffect(() => {
    if (activePlaylist) {
      setEditName(activePlaylist.name);
      setEditDesc(activePlaylist.description || '');
    }
  }, [activePlaylist]);

  const [creationsCount, setCreationsCount] = useState<number>(0);
  const [savedOffline, setSavedOffline] = useState<SavedOfflineTrack[]>([]);

  useEffect(() => {
    const updateCount = () => {
      setCreationsCount(getCreationsSync().length);
    };
    updateCount();
    window.addEventListener('mc_creations_updated', updateCount);
    return () => window.removeEventListener('mc_creations_updated', updateCount);
  }, []);

  useEffect(() => {
    const syncOffline = () => setSavedOffline(getSavedOfflineTracks());
    syncOffline();
    window.addEventListener(SAVED_TRACKS_EVENT, syncOffline);
    return () => window.removeEventListener(SAVED_TRACKS_EVENT, syncOffline);
  }, []);

  const setTab = (tab: 'favorites' | 'playlists' | 'creations' | 'offline' | 'history') => {
    router.push(`/library?tab=${tab}`);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setShowCreateModal(false);
    router.push(`/library?tab=playlists&id=${pl.id}`);
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist || !editName.trim()) return;
    renamePlaylist(activePlaylist.id, editName.trim(), editDesc.trim());
    setIsEditingPlaylist(false);
  };

  const handleDeleteActivePlaylist = () => {
    if (!activePlaylist) return;
    if (confirm(`Are you sure you want to delete "${activePlaylist.name}"?`)) {
      deletePlaylist(activePlaylist.id);
      router.push('/library?tab=playlists');
    }
  };

  const handlePlayAllFavorites = () => {
    if (favorites.length > 0) {
      playTrack(favorites[0], favorites);
    }
  };

  const handlePlayAllPlaylist = () => {
    if (activePlaylist && activePlaylist.items.length > 0) {
      playTrack(activePlaylist.items[0], activePlaylist.items);
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 select-none text-foreground">
        {/* Header & Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#282828] pb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Your Library
            </h1>
            <p className="text-xs text-foreground-secondary mt-0.5">
              Personalized collections, favorite recitations, and listening progress.
            </p>
          </div>

          {/* Tab Navigation Pills */}
          <div className="grid grid-cols-2 gap-2 pb-1 w-full lg:flex lg:flex-wrap lg:w-auto">
            <button
              type="button"
              onClick={() => setTab('favorites')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                currentTab === 'favorites'
                  ? 'bg-white text-black shadow'
                  : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-hover'
              }`}
            >
              Liked Tracks ({favorites.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('playlists')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                currentTab === 'playlists'
                  ? 'bg-white text-black shadow'
                  : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-hover'
              }`}
            >
              Playlists ({playlists.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('creations')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                currentTab === 'creations'
                  ? 'bg-white text-black shadow'
                  : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-hover'
              }`}
            >
              Creations ({creationsCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('offline')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                currentTab === 'offline'
                  ? 'bg-white text-black shadow'
                  : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-hover'
              }`}
            >
              Saved Offline ({savedOffline.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                currentTab === 'history'
                  ? 'bg-white text-black shadow'
                  : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-hover'
              }`}
            >
              History ({recentlyPlayed.length})
            </button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* TAB 4.5: SAVED OFFLINE SONGS */}
        {/* ============================================================== */}
        {currentTab === 'offline' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Saved Offline Songs</h2>
                <p className="text-xs text-foreground-muted mt-0.5">
                  Cached directly on your device ({(savedOffline.reduce((acc, s) => acc + (s.sizeBytes || 0), 0) / (1024 * 1024)).toFixed(1)} MB) — plays even without internet.
                </p>
              </div>
              {savedOffline.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const tracks = savedOffline.map((s) => s.track);
                    if (tracks.length > 0) playTrack(tracks[0], tracks);
                  }}
                  className="px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black text-xs font-bold transition-colors min-h-[40px]"
                >
                  Play All Offline
                </button>
              )}
            </div>

            {savedOffline.length === 0 ? (
              <div className="bg-surface-elevated border border-white/5 rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-white">No songs saved offline yet</p>
                <p className="text-xs text-foreground-muted">
                  Tap the download icon on any track or in the audio player to save it for offline listening.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {savedOffline.map((entry) => {
                  const isCurrent = currentTrack?.id === entry.track.id;
                  const tracks = savedOffline.map((s) => s.track);
                  return (
                    <div
                      key={entry.id}
                      onClick={() => playTrack(entry.track, tracks)}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-white/5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AudioArtwork
                          track={entry.track}
                          size="sm"
                          className="rounded-lg flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p className={`text-sm font-semibold truncate ${isCurrent ? 'text-brand-green' : 'text-white'}`}>
                            <BidiText>{entry.track.title}</BidiText>
                          </p>
                          <p className="text-xs text-foreground-muted truncate">
                            {entry.track.creator?.name || 'Muslim Cave'} • {(entry.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void removeTrackOffline(entry.id);
                          }}
                          className="px-3 py-1.5 rounded-full text-xs text-red-300 hover:text-red-200 bg-red-950/40 border border-red-900/60 transition-colors min-h-[36px]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: MY CREATIONS / أعمالي */}
        {/* ============================================================== */}
        {currentTab === 'creations' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">My Creations / أعمالي</h2>
                <p className="text-xs text-foreground-secondary mt-0.5">
                  Your music-free audio and video creations saved on this device.
                </p>
              </div>

              <Link
                href="/music-free"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs uppercase tracking-wider transition-transform active:scale-95 shadow"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>New Creation</span>
              </Link>
            </div>

            <CreationsManager layout="full" title="Saved Creations" />
          </div>
        )}
        {/* ============================================================== */}
        {currentTab === 'favorites' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Liked Tracks</h2>
                <span className="text-xs text-foreground-muted font-mono">
                  {favorites.length} {favorites.length === 1 ? 'track' : 'tracks'} saved
                </span>
              </div>

              {favorites.length > 0 && (
                <button
                  type="button"
                  onClick={handlePlayAllFavorites}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs uppercase tracking-wider transition-transform active:scale-95 shadow"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  <span>Play All</span>
                </button>
              )}
            </div>

            {favorites.length === 0 ? (
              <div className="text-center py-16 px-4 border border-dashed border-[#282828] rounded-2xl max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-full bg-surface-elevated text-foreground-muted flex items-center justify-center mx-auto">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-white">No liked tracks yet</h3>
                <p className="text-xs text-foreground-secondary leading-relaxed">
                  Tap the heart icon on any track to save it here for quick access.
                </p>
                <Link
                  href="/explore"
                  className="inline-block mt-2 px-5 py-2.5 min-h-[44px] rounded-full bg-surface-elevated hover:bg-surface-hover text-xs font-semibold text-white border border-border-subtle active:scale-95 transition-all"
                >
                  Explore Catalog
                </Link>
              </div>
            ) : (
              <div className="space-y-1.5">
                {favorites.map((track, idx) => {
                  const isCurrent = currentTrack?.id === track.id && isPlaying;
                  return (
                    <div
                      key={track.id}
                      onClick={() => playTrack(track, favorites)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          playTrack(track, favorites);
                        }
                      }}
                      className="group flex items-center justify-between gap-3 p-3 rounded-xl hover:bg-surface-elevated transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-5 text-center text-xs font-mono text-foreground-muted">
                          {idx + 1}
                        </span>
                        <AudioArtwork track={track} size="sm" />
                        <div className="min-w-0 flex-1">
                          <h4
                            className={`text-sm font-bold truncate ${
                              isCurrent ? 'text-brand-green' : 'text-white group-hover:text-brand-green'
                            }`}
                          >
                            <BidiText>{track.title}</BidiText>
                          </h4>
                          <p className="text-xs text-foreground-secondary truncate mt-0.5">
                            {track.creator?.name || 'Islamic Recitation'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-xs font-mono text-foreground-muted">
                          {formatDuration(track.audioSource?.durationSeconds)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(track);
                          }}
                          title="Remove from favorites"
                          aria-label="Remove from favorites"
                          className="p-1.5 rounded-full text-brand-green hover:text-status-negative transition-colors"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: PLAYLISTS */}
        {/* ============================================================== */}
        {currentTab === 'playlists' && (
          <div className="space-y-6">
            {/* Playlists Bar: Create Button + Horizontal Selector */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 overflow-x-auto pb-2 flex-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs uppercase tracking-wider flex-shrink-0 transition-transform active:scale-95"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>New Playlist</span>
                </button>

                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => router.push(`/library?tab=playlists&id=${pl.id}`)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold flex-shrink-0 transition-colors ${
                      activePlaylist?.id === pl.id
                        ? 'bg-white text-black'
                        : 'bg-surface-elevated text-foreground-secondary hover:text-white'
                    }`}
                  >
                    {pl.name} ({pl.items.length})
                  </button>
                ))}
              </div>
            </div>

            {/* Active Playlist Detail */}
            {activePlaylist ? (
              <div className="bg-surface rounded-2xl p-6 border border-border-subtle space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    {isEditingPlaylist ? (
                      <form onSubmit={handleSaveRename} className="space-y-2 max-w-md">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3 py-1.5 bg-surface-elevated border border-brand-green text-sm text-white rounded outline-none"
                          placeholder="Playlist title"
                          autoFocus
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full px-3 py-1 bg-surface-elevated border border-border-subtle text-xs text-white rounded outline-none"
                          placeholder="Description (optional)"
                        />
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="submit"
                            className="px-3 py-1 bg-brand-green text-black font-bold text-xs rounded"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingPlaylist(false)}
                            className="px-3 py-1 text-xs text-foreground-secondary hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                            {activePlaylist.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => setIsEditingPlaylist(true)}
                            className="p-1 rounded text-foreground-muted hover:text-white"
                            title="Rename playlist"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                            </svg>
                          </button>
                        </div>
                        {activePlaylist.description && (
                          <p className="text-xs text-foreground-secondary">
                            {activePlaylist.description}
                          </p>
                        )}
                        <span className="text-[11px] text-foreground-muted font-mono block pt-1">
                          {activePlaylist.items.length} {activePlaylist.items.length === 1 ? 'track' : 'tracks'}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {activePlaylist.items.length > 0 && (
                      <button
                        type="button"
                        onClick={handlePlayAllPlaylist}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-green hover:bg-brand-hover text-black font-extrabold text-xs uppercase tracking-wider"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                        <span>Play All</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDeleteActivePlaylist}
                      className="px-3 py-2 rounded-full bg-red-950/40 hover:bg-red-900/60 text-red-200 border border-red-800/40 text-xs font-semibold transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Playlist Tracks Table */}
                {activePlaylist.items.length === 0 ? (
                  <div className="text-center py-12 px-4 border border-dashed border-[#282828] rounded-xl space-y-2">
                    <p className="text-xs font-semibold text-white/80">This playlist is empty</p>
                    <p className="text-[11px] text-foreground-muted">
                      Add tracks from the catalog or search results to build your personalized playlist.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activePlaylist.items.map((track, idx) => {
                      const isCurrent = currentTrack?.id === track.id && isPlaying;
                      return (
                        <div
                          key={`${track.id}-${idx}`}
                          onClick={() => playTrack(track, activePlaylist.items)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              playTrack(track, activePlaylist.items);
                            }
                          }}
                          className="group flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-surface-elevated transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="w-5 text-center text-xs font-mono text-foreground-muted">
                              {idx + 1}
                            </span>
                            <AudioArtwork track={track} size="xs" />
                            <div className="min-w-0 flex-1">
                              <h4
                                className={`text-sm font-bold truncate ${
                                  isCurrent ? 'text-brand-green' : 'text-white group-hover:text-brand-green'
                                }`}
                              >
                                <BidiText>{track.title}</BidiText>
                              </h4>
                              <p className="text-xs text-foreground-secondary truncate mt-0.5">
                                {track.creator?.name || 'Islamic Recitation'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                            {/* Reorder Buttons */}
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (idx > 0) reorderPlaylistTracks(activePlaylist.id, idx, idx - 1);
                              }}
                              title="Move track up"
                              aria-label="Move track up"
                              className={`p-1 rounded text-foreground-muted hover:text-white transition-colors ${
                                idx === 0 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-surface'
                              }`}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="18 15 12 9 6 15" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              disabled={idx === activePlaylist.items.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (idx < activePlaylist.items.length - 1) reorderPlaylistTracks(activePlaylist.id, idx, idx + 1);
                              }}
                              title="Move track down"
                              aria-label="Move track down"
                              className={`p-1 rounded text-foreground-muted hover:text-white transition-colors ${
                                idx === activePlaylist.items.length - 1 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-surface'
                              }`}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="6 9 12 15 18 9" />
                              </svg>
                            </button>

                            <span className="text-xs font-mono text-foreground-muted ms-1">
                              {formatDuration(track.audioSource?.durationSeconds)}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFromPlaylist(activePlaylist.id, track.id);
                              }}
                              title="Remove from playlist"
                              aria-label="Remove from playlist"
                              className="p-1 rounded text-foreground-muted hover:text-status-negative transition-colors ms-1"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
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
            ) : (
              <div className="text-center py-16 px-4 border border-dashed border-[#282828] rounded-2xl max-w-md mx-auto space-y-3">
                <h3 className="text-base font-bold text-white">Create your first playlist</h3>
                <p className="text-xs text-foreground-secondary">
                  Organize your favorite Quranic chapters, tafsir lectures, or morning remembrance.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-5 py-2.5 rounded-full bg-brand-green text-black font-extrabold text-xs uppercase tracking-wider"
                >
                  Create Playlist
                </button>
              </div>
            )}

            {/* Modal: Create Playlist */}
            {showCreateModal && (
              <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-[#181818] border border-[#282828] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-heavy">
                  <h3 className="text-base font-bold text-white">New Custom Playlist</h3>
                  <form onSubmit={handleCreatePlaylist} className="space-y-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground-secondary block mb-1">
                        Playlist Name
                      </label>
                      <input
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="e.g. Fajr Recitations, Night Reflections"
                        required
                        autoFocus
                        className="w-full px-3 py-2 bg-surface-elevated border border-border-subtle focus:border-brand-green rounded-lg text-sm text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground-secondary block mb-1">
                        Description (Optional)
                      </label>
                      <textarea
                        value={newPlaylistDesc}
                        onChange={(e) => setNewPlaylistDesc(e.target.value)}
                        placeholder="Brief summary of this audio collection..."
                        rows={2}
                        className="w-full px-3 py-2 bg-surface-elevated border border-border-subtle focus:border-brand-green rounded-lg text-xs text-white outline-none resize-none"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowCreateModal(false)}
                        className="px-4 py-2 rounded-full text-xs font-semibold text-foreground-secondary hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-full bg-brand-green text-black font-extrabold text-xs uppercase"
                      >
                        Create
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: RECENTLY PLAYED HISTORY */}
        {/* ============================================================== */}
        {currentTab === 'history' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Listening History</h2>
                <span className="text-xs text-foreground-muted font-mono">
                  {recentlyPlayed.length} {recentlyPlayed.length === 1 ? 'item' : 'items'} tracked
                </span>
              </div>

              {recentlyPlayed.length > 0 && clearRecentlyPlayed && (
                <button
                  type="button"
                  onClick={clearRecentlyPlayed}
                  className="text-xs text-foreground-muted hover:text-white hover:underline"
                >
                  Clear History
                </button>
              )}
            </div>

            {recentlyPlayed.length === 0 ? (
              <div className="text-center py-16 px-4 border border-dashed border-[#282828] rounded-2xl max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-full bg-surface-elevated text-foreground-muted flex items-center justify-center mx-auto">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-white">No listening history yet</h3>
                <p className="text-xs text-foreground-secondary leading-relaxed">
                  As you listen to recitations and lectures, your progress will automatically appear here so you can pick up anytime.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentlyPlayed.map((item) => {
                  const progressPct =
                    item.durationSeconds > 0
                      ? Math.min(
                          100,
                          Math.max(0, (item.progressSeconds / item.durationSeconds) * 100),
                        )
                      : 0;

                  return (
                    <div
                      key={item.track.id}
                      onClick={() => {
                        playTrack(item.track);
                        setTimeout(() => seek(item.progressSeconds), 150);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          playTrack(item.track);
                          setTimeout(() => seek(item.progressSeconds), 150);
                        }
                      }}
                      className="group flex items-center justify-between gap-4 p-3 rounded-xl bg-surface hover:bg-surface-elevated border border-border-subtle transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <AudioArtwork track={item.track} size="sm" />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-white group-hover:text-brand-green truncate">
                            <BidiText>{item.track.title}</BidiText>
                          </h4>
                          <p className="text-xs text-foreground-secondary truncate mt-0.5">
                            {item.track.creator?.name || 'Islamic Recitation'}
                          </p>

                          {/* Mini Progress Indicator */}
                          <div className="mt-2 flex items-center gap-3 max-w-xs">
                            <div dir="ltr" className="h-1 flex-1 bg-surface-highlight rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  item.completed ? 'bg-status-operational' : 'bg-brand-green'
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-foreground-muted font-mono flex-shrink-0">
                              {item.completed
                                ? 'Completed'
                                : `${formatDuration(item.progressSeconds)} / ${formatDuration(item.durationSeconds)}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Resume Button */}
                      <button
                        type="button"
                        aria-label="Resume playback"
                        className="w-9 h-9 rounded-full bg-white group-hover:bg-brand-green text-black flex items-center justify-center transition-all flex-shrink-0 shadow"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function LibraryClient() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-background-base p-8 text-foreground-secondary flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-brand-green border-t-transparent animate-spin" />
        </div>
      }
    >
      <LibraryContent />
    </React.Suspense>
  );
}
