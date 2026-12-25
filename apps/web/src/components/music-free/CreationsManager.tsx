'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { useLibrary } from '@/contexts/LibraryContext';
import { BidiText } from '@/components/common/BidiText';
import { FavoriteHeartButton } from '@/components/common/FavoriteHeartButton';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';
import {
  listCreations,
  getPlayableCreation,
  renameCreation,
  deleteCreation,
  type CreationRecord,
} from '@/services/creations-storage';
import { shareMediaFile } from '@/services/native-share';
import type { PublicAudioItem } from '@muslim-cave/types';

interface CreationsManagerProps {
  layout?: 'compact' | 'full' | 'sheet';
  isOpen?: boolean;
  onClose?: () => void;
  title?: string;
  className?: string;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDate(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function CreationsManager({
  layout = 'compact',
  isOpen = false,
  onClose,
  title = 'My Creations',
  className = '',
}: CreationsManagerProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = useAudioPlayer();
  const [creations, setCreations] = useState<CreationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Rename dialog state
  const [editingItem, setEditingItem] = useState<CreationRecord | null>(null);
  const [newTitle, setNewTitle] = useState('');

  // Delete confirmation state
  const [itemToDelete, setItemToDelete] = useState<CreationRecord | null>(null);

  // Add to playlist modal state
  const [playlistTrack, setPlaylistTrack] = useState<PublicAudioItem | null>(null);

  // More actions menu sheet state
  const [activeMenuCreation, setActiveMenuCreation] = useState<CreationRecord | null>(null);

  // Feedback toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenuCreation(null);
        setEditingItem(null);
        setItemToDelete(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const list = await listCreations();
      setCreations(list);
    } catch (err) {
      console.warn('Failed to list creations:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshList();

    const handleUpdated = () => refreshList();
    window.addEventListener('mc_creations_updated', handleUpdated);
    return () => window.removeEventListener('mc_creations_updated', handleUpdated);
  }, [refreshList]);

  const handlePlayCreation = async (creation: CreationRecord) => {
    if (currentTrack?.id === creation.playableItem?.id) {
      togglePlayPause();
      return;
    }

    try {
      const playable = await getPlayableCreation(creation.id);
      if (playable && playable.playableItem) {
        playTrack(playable.playableItem);
      } else {
        playTrack(creation.playableItem);
      }
    } catch {
      playTrack(creation.playableItem);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !newTitle.trim()) return;

    await renameCreation(editingItem.id, newTitle.trim());
    setEditingItem(null);
    showToast('Creation renamed');
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    await deleteCreation(itemToDelete.id);
    setItemToDelete(null);
    showToast('Creation deleted');
  };

  const handleShare = async (creation: CreationRecord) => {
    if (sharingId) return;
    setSharingId(creation.id);
    showToast('Preparing media file for sharing…');
    try {
      const stored = await getPlayableCreation(creation.id);
      const isVideo = creation.format === 'video';
      const mimeType = isVideo ? 'video/mp4' : 'audio/mpeg';
      const outcome = await shareMediaFile({
        blob: stored?.record.audioBlob || null,
        url: creation.downloadUrl,
        filename: creation.title,
        mimeType,
        title: creation.title,
        text: `${creation.title} — Music-Free via Muslim Cave`,
      });
      if (outcome.status === 'downloaded_fallback') {
        showToast(outcome.message);
      } else if (outcome.status === 'shared') {
        showToast('Shared successfully');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to share media file');
    } finally {
      setSharingId(null);
    }
  };

  const isCurrentPlaying = (id: string) => currentTrack?.id === id && isPlaying;

  const content = (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-brand-green/10 text-brand-green flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>{title}</span>
              {creations.length > 0 && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#262626] text-[#b3b3b3]">
                  {creations.length}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-[#888]">
              Automatically saved on your device • Works offline
            </p>
          </div>
        </div>

        {layout === 'sheet' && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333] text-white flex items-center justify-center transition-colors min-h-[44px] min-w-[44px]"
            aria-label="Close"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="p-2.5 rounded-lg bg-brand-green/20 border border-brand-green/40 text-brand-green text-xs font-semibold text-center animate-fade-in">
          {toastMsg}
        </div>
      )}

      {/* Empty State */}
      {creations.length === 0 && !loading && (
        <div className="text-center py-10 px-4 rounded-xl border border-dashed border-[#262626] bg-[#141414] space-y-2">
          <div className="w-10 h-10 rounded-full bg-[#222] text-[#777] flex items-center justify-center mx-auto">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </div>
          <p className="text-xs font-semibold text-white">No creations yet</p>
          <p className="text-[11px] text-[#888] max-w-xs mx-auto">
            Upload any audio or video to remove music. Your finished results will automatically be saved here.
          </p>
        </div>
      )}

      {/* List */}
      {creations.length > 0 && (
        <div className="divide-y divide-[#222] overflow-hidden rounded-xl bg-[#141414] border border-[#262626]">
          {creations.map((item) => {
            const isPlayingThis = isCurrentPlaying(item.playableItem.id);
            return (
              <div
                key={item.id}
                className="p-3 sm:p-3.5 flex items-center justify-between gap-3 hover:bg-[#1a1a1a] transition-colors group"
              >
                {/* Left: Play button */}
                <button
                  type="button"
                  onClick={() => handlePlayCreation(item)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 shadow-sm min-h-[44px] min-w-[44px] ${
                    isPlayingThis
                      ? 'bg-brand-green text-black'
                      : 'bg-[#262626] text-white hover:bg-brand-green hover:text-black'
                  }`}
                  aria-label={isPlayingThis ? `Pause ${item.title}` : `Play ${item.title}`}
                >
                  {isPlayingThis ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </button>

                {/* Center: Title & Metadata with ample room and two-line clamping */}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white leading-snug line-clamp-2 break-words">
                    <BidiText>{item.title}</BidiText>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#888]">
                    <span>{formatDuration(item.durationSeconds)}</span>
                    <span>•</span>
                    <span>{formatDate(item.createdAt || item.savedAt)}</span>
                    {item.format === 'video' ? (
                      <span className="px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 text-[10px] font-medium">
                        Video
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 text-[10px] font-medium">
                        Vocals
                      </span>
                    )}
                    {item.hasOfflineBlob && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-teal-400 font-medium">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                        <span>Offline</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Favorite + More Actions Menu */}
                <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
                  <div className="flex items-center justify-center min-h-[44px] min-w-[44px]">
                    <FavoriteHeartButton track={item.playableItem} size="md" />
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveMenuCreation(item)}
                    className="w-10 h-10 rounded-full text-[#888] hover:text-white hover:bg-[#262626] flex items-center justify-center transition-colors min-h-[44px] min-w-[44px]"
                    title="More actions"
                    aria-label={`More actions for ${item.title}`}
                    aria-haspopup="dialog"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="5" r="1.75" />
                      <circle cx="12" cy="12" r="1.75" />
                      <circle cx="12" cy="19" r="1.75" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* More Actions Menu / Action Sheet */}
      {activeMenuCreation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Actions for ${activeMenuCreation.title}`}
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
        >
          {/* Backdrop */}
          <div
            onClick={() => setActiveMenuCreation(null)}
            className="fixed inset-0 -z-10"
            aria-hidden="true"
          />

          <div className="w-full sm:max-w-md bg-[#181818] border-t sm:border border-[#2a2a2a] rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 space-y-4 shadow-heavy pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] max-h-[85vh] overflow-y-auto">
            {/* Pull bar for mobile */}
            <div className="flex justify-center pb-1 sm:hidden" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            {/* Item Preview Header */}
            <div className="flex items-center gap-3 pb-3 border-b border-[#262626]">
              <div className="w-10 h-10 rounded-xl bg-[#262626] text-brand-green flex items-center justify-center flex-shrink-0">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">
                  <BidiText>{activeMenuCreation.title}</BidiText>
                </p>
                <div className="flex items-center gap-2 text-xs text-[#888] mt-0.5">
                  <span>{formatDuration(activeMenuCreation.durationSeconds)}</span>
                  <span>•</span>
                  <span>{formatDate(activeMenuCreation.createdAt || activeMenuCreation.savedAt)}</span>
                  {activeMenuCreation.format === 'video' ? (
                    <span className="px-1.5 py-0.2 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 text-[10px] font-medium">Video</span>
                  ) : (
                    <span className="px-1.5 py-0.2 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 text-[10px] font-medium">Vocals</span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions List */}
            <div className="space-y-1">
              {/* Add to Playlist */}
              <button
                type="button"
                onClick={() => {
                  setPlaylistTrack(activeMenuCreation.playableItem);
                  setActiveMenuCreation(null);
                }}
                className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-[#242424] active:bg-[#282828] text-white text-sm font-semibold transition-colors min-h-[48px] text-start"
              >
                <div className="w-7 h-7 rounded-lg bg-[#262626] text-white flex items-center justify-center flex-shrink-0">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </div>
                <span>Add to Playlist</span>
              </button>

              {/* Download */}
              <a
                href={activeMenuCreation.downloadUrl}
                download
                onClick={() => setActiveMenuCreation(null)}
                className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-[#242424] active:bg-[#282828] text-white text-sm font-semibold transition-colors min-h-[48px] text-start"
              >
                <div className="w-7 h-7 rounded-lg bg-[#262626] text-white flex items-center justify-center flex-shrink-0">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </div>
                <span>Download File</span>
              </a>

              {/* Share */}
              <button
                type="button"
                onClick={() => {
                  const target = activeMenuCreation;
                  setActiveMenuCreation(null);
                  handleShare(target);
                }}
                className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-[#242424] active:bg-[#282828] text-white text-sm font-semibold transition-colors min-h-[48px] text-start"
              >
                <div className="w-7 h-7 rounded-lg bg-[#262626] text-white flex items-center justify-center flex-shrink-0">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                </div>
                <span>{sharingId === activeMenuCreation.id ? 'Preparing File…' : 'Share File'}</span>
              </button>

              {/* Rename */}
              <button
                type="button"
                onClick={() => {
                  setEditingItem(activeMenuCreation);
                  setNewTitle(activeMenuCreation.title);
                  setActiveMenuCreation(null);
                }}
                className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-[#242424] active:bg-[#282828] text-white text-sm font-semibold transition-colors min-h-[48px] text-start"
              >
                <div className="w-7 h-7 rounded-lg bg-[#262626] text-white flex items-center justify-center flex-shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                </div>
                <span>Rename</span>
              </button>

              {/* Delete */}
              <button
                type="button"
                onClick={() => {
                  setItemToDelete(activeMenuCreation);
                  setActiveMenuCreation(null);
                }}
                className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-red-950/30 text-red-400 hover:text-red-300 text-sm font-semibold transition-colors min-h-[48px] text-start"
              >
                <div className="w-7 h-7 rounded-lg bg-red-950/50 text-red-400 flex items-center justify-center flex-shrink-0 border border-red-900/40">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </div>
                <span>Delete Creation</span>
              </button>
            </div>

            {/* Cancel Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveMenuCreation(null)}
                className="w-full py-3 rounded-xl bg-[#222] hover:bg-[#2a2a2a] text-white font-semibold text-xs sm:text-sm min-h-[44px] transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Dialog Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#181818] border border-[#282828] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-heavy">
            <h4 className="text-sm font-bold text-white">Rename Creation</h4>
            <form onSubmit={handleRenameSubmit} className="space-y-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                autoFocus
                className="w-full bg-[#121212] border border-[#333] focus:border-brand-green rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none min-h-[44px]"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#888] hover:text-white bg-[#222] min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-brand-green text-black hover:bg-brand-hover disabled:opacity-40 min-h-[44px]"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#181818] border border-[#282828] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-heavy text-center">
            <div className="w-10 h-10 rounded-full bg-red-950/50 text-red-400 flex items-center justify-center mx-auto border border-red-900/40">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Delete &ldquo;{itemToDelete.title}&rdquo;?</h4>
              <p className="text-xs text-[#888] mt-1">
                This will remove the saved creation from your device.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#888] hover:text-white bg-[#222] min-h-[44px]"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-500 min-h-[44px]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add To Playlist Modal */}
      <AddToPlaylistModal
        isOpen={Boolean(playlistTrack)}
        onClose={() => setPlaylistTrack(null)}
        track={playlistTrack}
      />
    </div>
  );

  if (layout === 'sheet') {
    if (!isOpen) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="My Creations"
        className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      >
        <div
          onClick={onClose}
          className="fixed inset-0 -z-10"
          aria-hidden="true"
        />
        <div className="w-full sm:max-w-xl bg-[#181818] border-t sm:border border-[#282828] rounded-t-3xl sm:rounded-2xl shadow-heavy overflow-hidden max-h-[85vh] flex flex-col p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
          {/* Pull bar */}
          <div className="flex justify-center pb-2 sm:hidden" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-white/20" />
          </div>
          <div className="overflow-y-auto max-h-[75vh] pr-1 scrollbar-none">
            {content}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full ${className}`}>
      {content}
    </div>
  );
}
