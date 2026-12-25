import type { MusicFreeAsset, PublicAudioItem } from '@muslim-cave/types';

export interface CreationRecord {
  id: string; // assetId
  title: string;
  originalTitle: string;
  creatorName?: string | null;
  durationSeconds: number;
  format: 'audio' | 'video';
  createdAt: string; // ISO date
  savedAt: string; // ISO date
  streamUrl: string;
  downloadUrl: string;
  hasOfflineBlob: boolean;
  playableItem: PublicAudioItem;
  audioBlob?: Blob;
}

const DB_NAME = 'muslim_cave_creations_db';
const STORE_NAME = 'creations';
const DB_VERSION = 1;
const META_STORAGE_KEY = 'muslim_cave_creations_meta_v1';

// Open / init IndexedDB with legacy database migration support
function openCreationsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment.'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Synchronous metadata read from localStorage cache for immediate render
export function getCreationsSync(): CreationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort(
        (a, b) => new Date(b.createdAt || b.savedAt).getTime() - new Date(a.createdAt || a.savedAt).getTime(),
      );
    }
  } catch {
    // Ignore parse error
  }
  return [];
}

function updateMetaCache(records: CreationRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const metaList = records.map((r) => {
      // Exclude audioBlob from localStorage
      const { audioBlob, ...meta } = r;
      return meta as CreationRecord;
    });
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(metaList));
  } catch (err) {
    console.warn('[CreationsStorage] Failed to update localStorage metadata cache:', err);
  }
}

function notifyCreationsUpdated(id?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('mc_creations_updated', {
      detail: { id, timestamp: Date.now() },
    }),
  );
}

/**
 * Automatically persists a completed vocal or video separation result.
 * Stores metadata and fetches the playable stream blob for true offline retention.
 */
export async function autoSaveCreation(
  asset: MusicFreeAsset,
  playableItem: PublicAudioItem,
  providedBlob?: Blob | null,
): Promise<CreationRecord> {
  const isVideo = asset.format === 'video/mp4' || Boolean(asset.isVideo);
  const streamUrl = playableItem.audioSource?.streamUrl || `/api/music-free/stream/${encodeURIComponent(asset.id)}`;
  const downloadUrl = `/api/music-free/download/${encodeURIComponent(asset.id)}`;

  // Determine existing title if already saved previously
  const existingList = getCreationsSync();
  const existingRecord = existingList.find((r) => r.id === asset.id);

  let audioBlob: Blob | undefined = providedBlob || undefined;

  // If no blob provided and running in browser, try downloading stream for offline resilience
  if (!audioBlob && typeof window !== 'undefined') {
    try {
      const res = await fetch(streamUrl);
      if (res.ok) {
        audioBlob = await res.blob();
      }
    } catch {
      // Stream blob download may fail on high-latency/metered connection;
      // record is still safely persisted with playable streamUrl!
    }
  }

  const record: CreationRecord = {
    id: asset.id,
    title: existingRecord ? existingRecord.title : (asset.sourceTitle || playableItem.title || 'Music-Free Audio'),
    originalTitle: asset.sourceTitle || playableItem.title || 'Original Audio',
    creatorName: asset.creatorName || playableItem.creator?.name || 'Muslim Cave Vocals',
    durationSeconds: asset.durationSeconds || playableItem.audioSource?.durationSeconds || 0,
    format: isVideo ? 'video' : 'audio',
    createdAt: asset.createdAt || new Date().toISOString(),
    savedAt: new Date().toISOString(),
    streamUrl,
    downloadUrl,
    hasOfflineBlob: Boolean(audioBlob),
    playableItem: {
      ...playableItem,
      title: existingRecord ? existingRecord.title : (asset.sourceTitle || playableItem.title),
    },
    audioBlob,
  };

  // 1. Save to IndexedDB
  try {
    const db = await openCreationsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[CreationsStorage] IndexedDB put failed:', err);
  }

  // 2. Update localStorage meta cache
  const updatedList = [record, ...existingList.filter((r) => r.id !== record.id)];
  updateMetaCache(updatedList);

  // 3. Notify listeners
  notifyCreationsUpdated(record.id);

  return record;
}

/**
 * Lists all creations, sorted with newest first.
 */
export async function listCreations(): Promise<CreationRecord[]> {
  try {
    const db = await openCreationsDB();
    const records = await new Promise<CreationRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as CreationRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    if (records.length > 0) {
      records.sort(
        (a, b) => new Date(b.createdAt || b.savedAt).getTime() - new Date(a.createdAt || a.savedAt).getTime(),
      );
      updateMetaCache(records);
      return records;
    }
  } catch {
    // Fall back to localStorage
  }

  return getCreationsSync();
}

/**
 * Retrieves a playable item for a creation.
 * If an offline audio blob is stored, converts it into a local object URL for offline playback.
 */
export async function getPlayableCreation(
  id: string,
): Promise<{ record: CreationRecord; playableItem: PublicAudioItem; objectUrl?: string } | null> {
  try {
    const db = await openCreationsDB();
    const record = await new Promise<CreationRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as CreationRecord | undefined);
      req.onerror = () => reject(req.error);
    });

    if (!record) {
      // Check localStorage cache
      const cached = getCreationsSync().find((c) => c.id === id);
      if (!cached) return null;
      return { record: cached, playableItem: cached.playableItem };
    }

    if (record.audioBlob) {
      const objectUrl = URL.createObjectURL(record.audioBlob);
      const persistentStreamUrl = `/api/music-free/stream/${encodeURIComponent(record.id)}`;
      const offlineItem: PublicAudioItem = {
        ...record.playableItem,
        title: record.title,
        audioSource: record.playableItem.audioSource
          ? {
              ...record.playableItem.audioSource,
              streamUrl: persistentStreamUrl,
            }
          : {
              id: `source-${record.id}`,
              sourceType: 'DIRECT_UPLOAD',
              streamUrl: persistentStreamUrl,
              durationSeconds: record.durationSeconds,
              format: record.format === 'video' ? 'video/mp4' : 'audio/mpeg',
              providerName: 'Muslim Cave Offline Storage',
              downloadUrl: record.downloadUrl,
            },
      };

      return {
        record,
        playableItem: offlineItem,
        objectUrl,
      };
    }

    return {
      record,
      playableItem: {
        ...record.playableItem,
        title: record.title,
      },
    };
  } catch (err) {
    console.error('[CreationsStorage] Error loading creation:', err);
    return null;
  }
}

/**
 * Renames a creation.
 */
export async function renameCreation(id: string, newTitle: string): Promise<void> {
  const trimmed = newTitle.trim();
  if (!trimmed) return;

  try {
    const db = await openCreationsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);

      getReq.onsuccess = () => {
        const record = getReq.result as CreationRecord | undefined;
        if (record) {
          record.title = trimmed;
          record.playableItem = {
            ...record.playableItem,
            title: trimmed,
          };
          const putReq = store.put(record);
          putReq.onsuccess = () => resolve();
          putReq.onerror = () => reject(putReq.error);
        } else {
          resolve();
        }
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch (err) {
    console.warn('[CreationsStorage] IndexedDB rename failed:', err);
  }

  // Update localStorage
  const list = getCreationsSync().map((r) => {
    if (r.id === id) {
      return {
        ...r,
        title: trimmed,
        playableItem: { ...r.playableItem, title: trimmed },
      };
    }
    return r;
  });
  updateMetaCache(list);
  notifyCreationsUpdated(id);
}

/**
 * Deletes a creation from local storage.
 */
export async function deleteCreation(id: string): Promise<void> {
  try {
    const db = await openCreationsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[CreationsStorage] IndexedDB delete failed:', err);
  }

  const filtered = getCreationsSync().filter((r) => r.id !== id);
  updateMetaCache(filtered);
  notifyCreationsUpdated(id);
}

/**
 * Checks if a creation is already saved.
 */
export async function isCreationSaved(id: string): Promise<boolean> {
  const cached = getCreationsSync().some((r) => r.id === id);
  if (cached) return true;

  try {
    const db = await openCreationsDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}
