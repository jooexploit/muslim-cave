'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import {
  clearPendingSharePayload,
  extractSharedUrl,
  readPendingSharePayload,
  savePendingSharePayload,
  validateSharedFiles,
  type RejectedSharedFile,
  type ValidatedSharedFile,
} from '@/services/share-target';
import { shareMultipleMediaFiles, triggerBlobDownload } from '@/services/native-share';

function ShareTargetContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [status, setStatus] = useState<'loading' | 'images' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sharedTitle, setSharedTitle] = useState<string>('');
  const [sharedImages, setSharedImages] = useState<ValidatedSharedFile[]>([]);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedSharedFile[]>([]);
  const [isSharing, setIsSharing] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  const imagePreviews = useMemo(() => {
    return sharedImages.map((entry) => ({
      name: entry.file.name,
      sizeMb: (entry.file.size / (1024 * 1024)).toFixed(2),
      url: URL.createObjectURL(entry.file),
      file: entry.file,
    }));
  }, [sharedImages]);

  useEffect(() => {
    return () => {
      for (const preview of imagePreviews) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [imagePreviews]);

  useEffect(() => {
    let active = true;

    async function processIncomingShare() {
      const errParam = searchParams.get('error');
      if (errParam) {
        if (!active) return;
        setErrorMsg('Could not read the shared content. Please try sharing again.');
        setStatus('error');
        return;
      }

      const pending = await readPendingSharePayload();

      // Fallback: GET query params if launched directly via ?url=...&text=...
      const queryUrl = searchParams.get('url');
      const queryText = searchParams.get('text');
      const queryTitle = searchParams.get('title');

      const rawUrl = pending?.url || queryUrl || '';
      const rawText = pending?.text || queryText || '';
      const title = pending?.title || queryTitle || '';
      if (active) setSharedTitle(title);

      // 1. Check files first (video, audio, image)
      if (pending?.files && pending.files.length > 0) {
        const { valid, rejected } = validateSharedFiles(pending.files);
        if (active) setRejectedFiles(rejected);

        const mediaForProcessing = valid.filter((v) => v.kind === 'video' || v.kind === 'audio');
        const images = valid.filter((v) => v.kind === 'image');

        if (mediaForProcessing.length > 0) {
          // Keep only validated audio/video files in pending store for MusicFreeView
          await savePendingSharePayload({
            title,
            text: rawText,
            url: rawUrl,
            files: mediaForProcessing.map((m) => ({
              name: m.file.name,
              type: m.file.type,
              size: m.file.size,
              blob: m.file,
            })),
            receivedAt: Date.now(),
          });
          router.replace('/music-free?shared=1');
          return;
        }

        if (images.length > 0) {
          await clearPendingSharePayload();
          if (!active) return;
          setSharedImages(images);
          setStatus('images');
          return;
        }

        await clearPendingSharePayload();
        if (!active) return;
        setErrorMsg(
          rejected[0]?.reason || 'None of the shared files are in a supported video, audio, or image format.',
        );
        setStatus('error');
        return;
      }

      // 2. Check URL (explicit or embedded in shared text, e.g. TikTok/Instagram/YouTube)
      const extractedUrl = extractSharedUrl(rawUrl, rawText);
      if (extractedUrl) {
        await savePendingSharePayload({
          title,
          text: rawText,
          url: extractedUrl,
          files: [],
          receivedAt: Date.now(),
        });
        router.replace('/music-free?shared=1');
        return;
      }

      if (!active) return;
      setErrorMsg('No supported URL, video, audio, or image was found in the shared payload.');
      setStatus('error');
    }

    void processIncomingShare();
    return () => {
      active = false;
    };
  }, [router, searchParams]);

  const handleShareImages = async () => {
    if (isSharing || sharedImages.length === 0) return;
    setIsSharing(true);
    setShareNotice(null);
    try {
      const outcome = await shareMultipleMediaFiles(
        sharedImages.map((s) => s.file),
        sharedTitle || 'Shared from Muslim Cave',
      );
      if (outcome.status === 'downloaded_fallback') {
        setShareNotice(outcome.message);
      }
    } catch (err: any) {
      setShareNotice(err?.message || 'Unable to share image(s).');
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-6 text-foreground">
        {status === 'loading' && (
          <div className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-8 text-center space-y-3">
            <div className="w-8 h-8 mx-auto rounded-full border-2 border-brand-green border-t-transparent animate-spin" />
            <h1 className="text-base font-bold text-white">Opening shared content…</h1>
            <p className="text-xs text-foreground-muted">
              Preparing your media or link for Muslim Cave.
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="bg-[#181818] border border-red-900/60 rounded-2xl p-6 space-y-4 text-center">
            <h1 className="text-lg font-bold text-white">Could not process shared item</h1>
            <p className="text-sm text-red-300">{errorMsg}</p>
            {rejectedFiles.length > 0 && (
              <ul className="text-xs text-red-200/80 space-y-1 bg-red-950/30 rounded-xl p-3 text-left">
                {rejectedFiles.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    <span className="font-semibold">{f.name}:</span> {f.reason}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/music-free"
                className="px-5 py-2.5 rounded-full bg-brand-green hover:bg-brand-hover text-black text-xs font-bold transition-colors"
              >
                Open Music-Free Studio
              </Link>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-full bg-[#242424] hover:bg-[#303030] text-white text-xs font-semibold transition-colors"
              >
                Go Home
              </Link>
            </div>
          </div>
        )}

        {status === 'images' && (
          <div className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white">
                  Shared {sharedImages.length > 1 ? `${sharedImages.length} Images` : 'Image'}
                </h1>
                {sharedTitle && (
                  <p className="text-xs text-foreground-muted mt-0.5">{sharedTitle}</p>
                )}
              </div>
              <Link
                href="/music-free"
                className="text-xs text-brand-green hover:underline font-semibold"
              >
                Go to Studio
              </Link>
            </div>

            {rejectedFiles.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/50 text-xs text-amber-200 space-y-1">
                <p className="font-semibold">Some files were skipped:</p>
                {rejectedFiles.map((f, i) => (
                  <p key={`${f.name}-${i}`}>• {f.name}: {f.reason}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {imagePreviews.map((img, i) => (
                <div
                  key={`${img.name}-${i}`}
                  className="rounded-xl overflow-hidden bg-[#121212] border border-[#282828] flex flex-col"
                >
                  <img
                    src={img.url}
                    alt={img.name}
                    className="w-full max-h-64 object-contain bg-black"
                  />
                  <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-white font-medium">{img.name}</span>
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(img.file, img.name)}
                      className="text-brand-green hover:underline flex-shrink-0 font-semibold"
                    >
                      Save ({img.sizeMb} MB)
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {shareNotice && (
              <div className="p-3 rounded-xl bg-[#222] border border-[#333] text-xs text-foreground-secondary">
                {shareNotice}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleShareImages}
                disabled={isSharing}
                className="flex-1 min-w-[160px] py-3 px-5 rounded-xl bg-brand-green hover:bg-brand-hover text-black text-sm font-bold transition-colors disabled:opacity-60 min-h-[46px]"
              >
                {isSharing ? 'Preparing…' : `Share ${sharedImages.length > 1 ? 'Images' : 'Image'}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  for (const img of imagePreviews) {
                    triggerBlobDownload(img.file, img.name);
                  }
                }}
                className="py-3 px-5 rounded-xl bg-[#242424] hover:bg-[#303030] text-white text-sm font-semibold border border-[#333] transition-colors min-h-[46px]"
              >
                Download
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function ShareTargetPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background-base flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-brand-green border-t-transparent animate-spin" />
        </div>
      }
    >
      <ShareTargetContent />
    </Suspense>
  );
}
