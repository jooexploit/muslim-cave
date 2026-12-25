'use client';

export interface StoredSharedFile {
  name: string;
  type: string;
  size: number;
  blob: Blob;
}

export interface PendingSharePayload {
  title?: string;
  text?: string;
  url?: string;
  files?: StoredSharedFile[];
  receivedAt: number;
}

export type SharedMediaKind = 'video' | 'audio' | 'image';

export interface ValidatedSharedFile {
  file: File;
  kind: SharedMediaKind;
}

export interface RejectedSharedFile {
  name: string;
  reason: string;
}

const SHARE_DB_NAME = 'mc_share_target_db';
const SHARE_STORE_NAME = 'pending';
const MAX_SHARED_FILE_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_SHARED_FILES = 10;

const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', '3gp']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac', 'opus']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif']);

function openShareDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB is unavailable.'));
    }
    const req = window.indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readPendingSharePayload(): Promise<PendingSharePayload | null> {
  try {
    const db = await openShareDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE_NAME, 'readonly');
      const req = tx.objectStore(SHARE_STORE_NAME).get('latest');
      req.onsuccess = () => resolve((req.result as PendingSharePayload) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function savePendingSharePayload(payload: PendingSharePayload): Promise<void> {
  const db = await openShareDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
    tx.objectStore(SHARE_STORE_NAME).put(payload, 'latest');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearPendingSharePayload(): Promise<void> {
  try {
    const db = await openShareDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      tx.objectStore(SHARE_STORE_NAME).delete('latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Extracts the first valid http/https URL from explicit url or embedded inside shared text
 * (e.g. TikTok/Instagram/YouTube share sheets on Android often embed the URL in `text`).
 */
export function extractSharedUrl(url?: string | null, text?: string | null): string | null {
  const candidates = [url, text].filter((v): v is string => Boolean(v && v.trim()));
  for (const candidate of candidates) {
    const match = candidate.match(/https?:\/\/[^\s<>"')]+/i);
    if (match) {
      const cleaned = match[0].replace(/[.,!?;:]+$/, '');
      try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.toString();
        }
      } catch {
        // Continue checking
      }
    }
  }
  return null;
}

function classifyMediaKind(name: string, mimeType: string): SharedMediaKind | null {
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('image/')) return 'image';

  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (IMAGE_EXTS.has(ext)) return 'image';
  return null;
}

export function validateSharedFiles(
  entries: StoredSharedFile[],
): { valid: ValidatedSharedFile[]; rejected: RejectedSharedFile[] } {
  const valid: ValidatedSharedFile[] = [];
  const rejected: RejectedSharedFile[] = [];

  for (const entry of entries.slice(0, MAX_SHARED_FILES)) {
    const name = entry.name || 'shared-file';
    const size = entry.size || entry.blob?.size || 0;

    if (!entry.blob || size <= 0) {
      rejected.push({ name, reason: 'File is empty.' });
      continue;
    }

    if (size > MAX_SHARED_FILE_BYTES) {
      rejected.push({ name, reason: 'Exceeds the 100 MB size limit.' });
      continue;
    }

    const kind = classifyMediaKind(name, entry.type || entry.blob.type);
    if (!kind) {
      rejected.push({ name, reason: `Unsupported file format (${entry.type || 'unknown'}).` });
      continue;
    }

    const mime =
      entry.type && entry.type !== 'application/octet-stream'
        ? entry.type
        : entry.blob.type && entry.blob.type !== 'application/octet-stream'
          ? entry.blob.type
          : kind === 'video'
            ? 'video/mp4'
            : kind === 'audio'
              ? 'audio/mpeg'
              : 'image/jpeg';

    const file = new File([entry.blob], name, {
      type: mime,
      lastModified: Date.now(),
    });
    valid.push({ file, kind });
  }

  if (entries.length > MAX_SHARED_FILES) {
    rejected.push({
      name: `${entries.length - MAX_SHARED_FILES} extra file(s)`,
      reason: `Maximum ${MAX_SHARED_FILES} shared files supported at once.`,
    });
  }

  return { valid, rejected };
}
