'use client';

import type { PublicAudioItem } from '@muslim-cave/types';

export const OFFLINE_AUDIO_CACHE_NAME = 'mc-offline-audio-v1';
const SAVED_TRACKS_STORAGE_KEY = 'mc_saved_tracks_v1';
export const SAVED_TRACKS_EVENT = 'mc_saved_tracks_updated';

export interface SavedOfflineTrack {
  id: string;
  track: PublicAudioItem;
  sizeBytes: number;
  savedAt: string;
  streamPath: string;
}

function readIndex(): SavedOfflineTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndex(items: SavedOfflineTrack[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SAVED_TRACKS_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(SAVED_TRACKS_EVENT));
  } catch (err) {
    console.warn('[OfflineAudio] Failed to persist saved tracks index:', err);
  }
}

export function getSavedOfflineTracks(): SavedOfflineTrack[] {
  return readIndex();
}

export function isTrackSavedOffline(trackId: string): boolean {
  return readIndex().some((entry) => entry.id === trackId);
}

export function getSavedOfflineBytesTotal(): number {
  return readIndex().reduce((acc, item) => acc + (item.sizeBytes || 0), 0);
}

function getCacheKeyForTrack(track: PublicAudioItem): string {
  const raw = track.audioSource?.streamUrl;
  if (raw && raw.startsWith('/')) return raw;
  return `/api/stream/${track.id}`;
}

/**
 * Downloads and persists an audio track in Cache Storage + localStorage metadata
 * so it can be played completely offline.
 */
export async function saveTrackOffline(track: PublicAudioItem): Promise<SavedOfflineTrack> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Offline audio caching is not supported in this browser.');
  }

  const streamPath = getCacheKeyForTrack(track);
  const res = await fetch(streamPath, { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`Failed to download audio (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  if (!blob || blob.size < 100) {
    throw new Error('Downloaded audio file is empty or invalid.');
  }

  const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
  const cachedResponse = new Response(blob, {
    status: 200,
    headers: {
      'Content-Type': blob.type || 'audio/mpeg',
      'Content-Length': String(blob.size),
    },
  });
  await cache.put(streamPath, cachedResponse);

  const entry: SavedOfflineTrack = {
    id: track.id,
    track,
    sizeBytes: blob.size,
    savedAt: new Date().toISOString(),
    streamPath,
  };

  const existing = readIndex().filter((item) => item.id !== track.id);
  writeIndex([entry, ...existing]);
  return entry;
}

/**
 * Removes a saved track from Cache Storage and the local index.
 */
export async function removeTrackOffline(trackId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const items = readIndex();
  const target = items.find((item) => item.id === trackId);
  const next = items.filter((item) => item.id !== trackId);
  writeIndex(next);

  if ('caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
      if (target?.streamPath) {
        await cache.delete(target.streamPath);
      }
      await cache.delete(`/api/stream/${trackId}`);
    } catch (err) {
      console.warn('[OfflineAudio] Failed to delete cached audio:', err);
    }
  }
}

/**
 * Resolves a local blob: URL if the track was saved offline, or null otherwise.
 */
export async function getOfflineAudioUrl(track: PublicAudioItem): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const streamPath = getCacheKeyForTrack(track);
    const match = (await cache.match(streamPath)) || (await cache.match(`/api/stream/${track.id}`));
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
