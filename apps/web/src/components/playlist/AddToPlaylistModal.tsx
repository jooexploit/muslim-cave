'use client';

import React, { useState, useEffect } from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';
import { useLibrary, Playlist } from '@/contexts/LibraryContext';
import { AudioArtwork } from '@/components/common/AudioArtwork';
import { BidiText } from '@/components/common/BidiText';

export interface AddToPlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  track: PublicAudioItem | null;
}

export function AddToPlaylistModal({
  isOpen,
  onClose,
  track,
}: AddToPlaylistModalProps) {
  const { playlists, createPlaylist, addToPlaylist, removeFromPlaylist } =
    useLibrary();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: 'add' | 'remove';
  } | null>(null);
  const [isCreatingInline, setIsCreatingInline] = useState(false);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Reset states when opened with a new track
  useEffect(() => {
    if (isOpen) {
      setFeedbackMsg(null);
      setIsCreatingInline(false);
      setNewPlaylistName('');
    }
  }, [isOpen, track]);

  if (!isOpen || !track) return null;

  const showFeedback = (text: string, type: 'add' | 'remove') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => {
      setFeedbackMsg(null);
    }, 2500);
  };

  const handleTogglePlaylist = (playlist: Playlist) => {
    const isAlreadyIn = playlist.items.some((item) => item.id === track.id);
    if (isAlreadyIn) {
      removeFromPlaylist(playlist.id, track.id);
      showFeedback(`Removed from "${playlist.name}"`, 'remove');
    } else {
      addToPlaylist(playlist.id, track);
      showFeedback(`Added to "${playlist.name}" ✓`, 'add');
    }
  };

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name) return;

    const created = createPlaylist(name);
    addToPlaylist(created.id, track);
    setNewPlaylistName('');
    setIsCreatingInline(false);
    showFeedback(`Created "${created.name}" and added track ✓`, 'add');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-to-playlist-title"
      data-testid="add-to-playlist-modal"
      className="fixed inset-0 z-50 select-none flex items-end sm:items-center justify-center p-0 sm:p-4 transition-opacity duration-200"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-black/80 backdrop-blur-sm"
      />

      {/* Modal / Sheet Container */}
      <div className="relative z-10 w-full sm:max-w-md bg-[#181818] border-t sm:border border-[#282828] rounded-t-3xl sm:rounded-2xl shadow-heavy overflow-hidden flex flex-col max-h-[85vh] text-foreground pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:pb-5">
        {/* Mobile Pull Handle Indicator */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#282828] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="add-to-playlist-title"
              className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug"
            >
              Add to Playlist
            </h2>
            <p className="text-xs text-foreground-secondary truncate mt-0.5">
              Select one or more playlists to store this recitation.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white flex items-center justify-center transition-colors focus:outline-none"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Selected Track Preview Strip */}
        <div className="px-5 py-3 bg-[#141414] border-b border-[#242424] flex items-center gap-3">
          <AudioArtwork track={track} size="xs" />
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-bold text-white truncate leading-tight">
              <BidiText>{track.title}</BidiText>
            </h4>
            <p className="text-[11px] text-foreground-secondary truncate mt-0.5">
              {track.creator?.name || 'Islamic Recitation'}
            </p>
          </div>
        </div>

        {/* Feedback Alert Toast */}
        {feedbackMsg && (
          <div
            role="status"
            className={`mx-5 mt-3 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-all duration-150 ${
              feedbackMsg.type === 'add'
                ? 'bg-emerald-950/80 text-brand-green border border-brand-green/30'
                : 'bg-surface-elevated text-foreground-secondary border border-border-subtle'
            }`}
          >
            <span>{feedbackMsg.text}</span>
            <span className="text-[10px] uppercase tracking-wider font-mono opacity-75">
              Synced
            </span>
          </div>
        )}

        {/* Playlists List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2 max-h-[300px] scrollbar-thin scrollbar-thumb-surface-elevated">
          {playlists.length === 0 ? (
            <div className="text-center py-6 px-3 border border-dashed border-[#282828] rounded-xl space-y-2">
              <div className="w-10 h-10 rounded-full bg-surface-elevated text-brand-green flex items-center justify-center mx-auto">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                </svg>
              </div>
              <h3 className="text-xs font-bold text-white">No playlists yet</h3>
              <p className="text-[11px] text-foreground-secondary leading-relaxed max-w-xs mx-auto">
                Create your first playlist below to organize this track for continuous listening.
              </p>
            </div>
          ) : (
            playlists.map((pl) => {
              const inPlaylist = pl.items.some((item) => item.id === track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleTogglePlaylist(pl)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left group active:scale-[0.98] ${
                    inPlaylist
                      ? 'bg-brand-green/10 border-brand-green/40 hover:bg-brand-green/15'
                      : 'bg-surface hover:bg-surface-elevated border-border-subtle'
                  }`}
                >
                  <div className="min-w-0 flex-1 pe-3">
                    <h3
                      className={`text-sm font-bold truncate ${
                        inPlaylist ? 'text-brand-green' : 'text-white'
                      }`}
                    >
                      {pl.name}
                    </h3>
                    <p className="text-[11px] text-foreground-muted font-mono mt-0.5">
                      {pl.items.length} {pl.items.length === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>

                  {/* Status Indicator */}
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                      inPlaylist
                        ? 'bg-brand-green text-black font-bold'
                        : 'border border-border-subtle group-hover:border-white text-transparent'
                    }`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer: Create Playlist Action */}
        <div className="px-5 pt-3 border-t border-[#282828] space-y-2">
          {isCreatingInline ? (
            <form onSubmit={handleCreateAndAdd} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="e.g. Fajr Recitations..."
                  autoFocus
                  required
                  className="flex-1 px-3 py-2 bg-surface-elevated border border-brand-green rounded-lg text-sm text-white placeholder-foreground-muted outline-none"
                />
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim()}
                  className="px-4 py-2 bg-brand-green hover:bg-brand-hover text-black font-bold text-xs uppercase rounded-lg transition-all disabled:opacity-40"
                >
                  Create & Add
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsCreatingInline(false)}
                className="text-xs text-foreground-muted hover:text-white"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsCreatingInline(true)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-border-subtle hover:border-brand-green/50 text-foreground-secondary hover:text-brand-green text-xs font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Create New Playlist</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
