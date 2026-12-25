'use client';

import { record } from '@/services/insights';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import type { PublicAudioItem } from '@muslim-cave/types';

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  items: PublicAudioItem[];
}

export interface RecentlyPlayedItem {
  track: PublicAudioItem;
  progressSeconds: number;
  durationSeconds: number;
  lastPlayedAt: string;
  completed: boolean;
}

export interface LibraryState {
  favorites: PublicAudioItem[];
  playlists: Playlist[];
  recentlyPlayed: RecentlyPlayedItem[];
}

export interface LibraryContextType {
  isLoaded: boolean;
  favorites: PublicAudioItem[];
  playlists: Playlist[];
  recentlyPlayed: RecentlyPlayedItem[];
  isFavorite: (id: string) => boolean;
  toggleFavorite: (track: PublicAudioItem) => void;
  createPlaylist: (name: string, description?: string) => Playlist;
  deletePlaylist: (id: string) => void;
  renamePlaylist: (id: string, name: string, description?: string) => void;
  addToPlaylist: (playlistId: string, track: PublicAudioItem) => void;
  removeFromPlaylist: (playlistId: string, trackId: string) => void;
  reorderPlaylistTracks: (
    playlistId: string,
    startIndex: number,
    endIndex: number,
  ) => void;
  recordPlayback: (
    track: PublicAudioItem,
    currentTime: number,
    duration: number,
  ) => void;
  getContinueListening: () => RecentlyPlayedItem[];
  clearRecentlyPlayed?: () => void;
}

const STORAGE_KEY = 'muslim_cave_library_v1';

const defaultState: LibraryState = {
  favorites: [],
  playlists: [],
  recentlyPlayed: [],
};

const LibraryContext = createContext<LibraryContextType | null>(null);

export function useLibrary(): LibraryContextType {
  const context = useContext(LibraryContext);
  if (!context) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return context;
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<PublicAudioItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<RecentlyPlayedItem[]>([]);

  // Safe hydration from localStorage upon mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: Partial<LibraryState> = JSON.parse(stored);
        if (Array.isArray(parsed.favorites)) {
          setFavorites(parsed.favorites);
        }
        if (Array.isArray(parsed.playlists)) {
          setPlaylists(parsed.playlists);
        }
        if (Array.isArray(parsed.recentlyPlayed)) {
          setRecentlyPlayed(parsed.recentlyPlayed);
        }
      }
    } catch (err) {
      console.warn('[LibraryContext] Failed to load library from localStorage:', err);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Persist to localStorage whenever state changes after initial hydration
  useEffect(() => {
    if (!isLoaded || typeof window === 'undefined') return;

    try {
      const payload: LibraryState = {
        favorites,
        playlists,
        recentlyPlayed,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn('[LibraryContext] Failed to persist library to localStorage:', err);
    }
  }, [isLoaded, favorites, playlists, recentlyPlayed]);

  // Favorites
  const isFavorite = useCallback(
    (id: string): boolean => {
      return favorites.some((item) => item.id === id);
    },
    [favorites],
  );

  const toggleFavorite = useCallback((track: PublicAudioItem) => {
    if (!isFavorite(track.id)) record('favorite_added');
    setFavorites((prev) => {
      const exists = prev.some((item) => item.id === track.id);
      if (exists) {
        return prev.filter((item) => item.id !== track.id);
      }
      return [track, ...prev];
    });
  }, [isFavorite]);

  // Playlists
  const createPlaylist = useCallback(
    (name: string, description?: string): Playlist => {
      const trimmed = name.trim() || 'My Playlist';
      const newPlaylist: Playlist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        description: description?.trim() || undefined,
        createdAt: new Date().toISOString(),
        items: [],
      };

      setPlaylists((prev) => [newPlaylist, ...prev]);
      return newPlaylist;
    },
    [],
  );

  const deletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const renamePlaylist = useCallback(
    (id: string, name: string, description?: string) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          return {
            ...p,
            name: name.trim() || p.name,
            description:
              description !== undefined ? description.trim() : p.description,
          };
        }),
      );
    },
    [],
  );

  const addToPlaylist = useCallback((playlistId: string, track: PublicAudioItem) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        // Avoid duplicate items in same playlist
        if (p.items.some((item) => item.id === track.id)) return p;
        return {
          ...p,
          items: [...p.items, track],
        };
      }),
    );
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        return {
          ...p,
          items: p.items.filter((item) => item.id !== trackId),
        };
      }),
    );
  }, []);

  const reorderPlaylistTracks = useCallback(
    (playlistId: string, startIndex: number, endIndex: number) => {
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          if (
            startIndex < 0 ||
            startIndex >= p.items.length ||
            endIndex < 0 ||
            endIndex >= p.items.length
          ) {
            return p;
          }
          const newItems = Array.from(p.items);
          const [removed] = newItems.splice(startIndex, 1);
          newItems.splice(endIndex, 0, removed);
          return {
            ...p,
            items: newItems,
          };
        }),
      );
    },
    [],
  );

  // Recently Played & Playback Progress Recording
  const recordPlayback = useCallback(
    (track: PublicAudioItem, currentTime: number, duration: number) => {
      if (!track || isNaN(currentTime) || currentTime < 0) return;

      const effectiveDuration = duration > 0 ? duration : (track.audioSource?.durationSeconds ?? 0);
      const isCompleted =
        effectiveDuration > 0 && currentTime / effectiveDuration >= 0.95;

      setRecentlyPlayed((prev) => {
        const filtered = prev.filter((item) => item.track.id !== track.id);
        const newItem: RecentlyPlayedItem = {
          track,
          progressSeconds: Math.floor(currentTime),
          durationSeconds: Math.floor(effectiveDuration),
          lastPlayedAt: new Date().toISOString(),
          completed: isCompleted,
        };
        // Keep up to 50 recent items
        return [newItem, ...filtered].slice(0, 50);
      });
    },
    [],
  );

  // Return items with >= 5s progress and !completed
  const getContinueListening = useCallback((): RecentlyPlayedItem[] => {
    return recentlyPlayed.filter(
      (item) => item.progressSeconds >= 5 && !item.completed,
    );
  }, [recentlyPlayed]);

  const clearRecentlyPlayed = useCallback(() => {
    setRecentlyPlayed([]);
  }, []);

  const value = useMemo<LibraryContextType>(
    () => ({
      isLoaded,
      favorites,
      playlists,
      recentlyPlayed,
      isFavorite,
      toggleFavorite,
      createPlaylist,
      deletePlaylist,
      renamePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      reorderPlaylistTracks,
      recordPlayback,
      getContinueListening,
      clearRecentlyPlayed,
    }),
    [
      isLoaded,
      favorites,
      playlists,
      recentlyPlayed,
      isFavorite,
      toggleFavorite,
      createPlaylist,
      deletePlaylist,
      renamePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      reorderPlaylistTracks,
      recordPlayback,
      getContinueListening,
      clearRecentlyPlayed,
    ],
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}
