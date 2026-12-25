'use client';

export interface ShareMediaFileOptions {
  blob?: Blob | null;
  url?: string;
  filename: string;
  mimeType: string;
  title?: string;
  text?: string;
}

export type ShareMediaOutcome =
  | { status: 'shared' }
  | { status: 'cancelled' }
  | { status: 'downloaded_fallback'; message: string };

function sanitizeFilename(raw: string, ext: string): string {
  const base = (raw || 'muslim-cave-media')
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const safeBase = base || 'muslim-cave-media';
  return safeBase.toLowerCase().endsWith(`.${ext}`) ? safeBase : `${safeBase}.${ext}`;
}

export function extensionForMime(mimeType: string): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('quicktime')) return 'mov';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('flac')) return 'flac';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  return 'mp3';
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

export function canNativeShareFiles(files: File[]): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

/**
 * Shares an actual media File (video, audio, or image) via Android/iOS native Web Share API.
 * Falls back honestly to downloading the actual file when native file sharing is unsupported.
 */
export async function shareMediaFile(
  options: ShareMediaFileOptions,
): Promise<ShareMediaOutcome> {
  let blob = options.blob || null;

  if (!blob && options.url) {
    const res = await fetch(options.url, { credentials: 'include' });
    if (!res.ok) {
      throw new Error(`Could not fetch media file for sharing (HTTP ${res.status}).`);
    }
    blob = await res.blob();
  }

  if (!blob || blob.size === 0) {
    throw new Error('Media file is empty or unavailable.');
  }

  const mimeType = options.mimeType || blob.type || 'application/octet-stream';
  const ext = extensionForMime(mimeType);
  const safeFilename = sanitizeFilename(options.filename, ext);
  const typedBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });
  const file = new File([typedBlob], safeFilename, {
    type: mimeType,
    lastModified: Date.now(),
  });

  if (canNativeShareFiles([file])) {
    try {
      await navigator.share({
        files: [file],
        title: options.title || safeFilename,
        text: options.text,
      });
      return { status: 'shared' };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { status: 'cancelled' };
      }
      // If browser rejects file sharing at runtime (e.g. unsupported MIME on platform), fall back to download
      triggerBlobDownload(typedBlob, safeFilename);
      return {
        status: 'downloaded_fallback',
        message: 'Native file sharing could not open on this browser — downloaded the file instead.',
      };
    }
  }

  triggerBlobDownload(typedBlob, safeFilename);
  return {
    status: 'downloaded_fallback',
    message: 'Native file sharing is not supported in this browser — downloaded the file to your device instead.',
  };
}

/**
 * Shares multiple File objects natively (e.g. multiple Gallery images),
 * or downloads them as fallback if native file sharing is unsupported.
 */
export async function shareMultipleMediaFiles(
  files: File[],
  title?: string,
  text?: string,
): Promise<ShareMediaOutcome> {
  if (!files.length) {
    throw new Error('No files to share.');
  }

  if (canNativeShareFiles(files)) {
    try {
      await navigator.share({
        files,
        title: title || 'Muslim Cave Media',
        text,
      });
      return { status: 'shared' };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }

  for (const f of files) {
    triggerBlobDownload(f, f.name);
  }
  return {
    status: 'downloaded_fallback',
    message: 'Native file sharing is not supported in this browser — downloaded the file(s) instead.',
  };
}
