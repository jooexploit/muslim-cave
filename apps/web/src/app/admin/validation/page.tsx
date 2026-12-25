'use client';

import React, { useState } from 'react';
import { adminUploadAudioFile, adminValidateExternalUrl } from '@/services/admin-api';

export default function AdminValidationPage() {
  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [isFileUploading, setIsFileUploading] = useState(false);
  const [fileResult, setFileResult] = useState<any>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // URL Validation State
  const [url, setUrl] = useState('');
  const [isUrlValidating, setIsUrlValidating] = useState(false);
  const [urlResult, setUrlResult] = useState<any>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    setIsFileUploading(true);
    setFileError(null);
    setFileResult(null);

    const res = await adminUploadAudioFile(file);
    if (res.error) {
      setFileError(res.error);
    } else {
      setFileResult(res.data);
    }
    setIsFileUploading(false);
  };

  const handleUrlValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setIsUrlValidating(true);
    setUrlError(null);
    setUrlResult(null);

    const res = await adminValidateExternalUrl(url.trim());
    if (res.error) {
      setUrlError(res.error);
    } else {
      setUrlResult(res.data);
    }
    setIsUrlValidating(false);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Audio Ingestion & Source Validation
        </h1>
        <p className="text-xs text-white/50 mt-1">
          Directly test the Milestone 4 ingestion pipeline, SSRF protections, and audio metadata extraction.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Section 1: Direct File Ingestion Test */}
        <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">📁</span>
            <div>
              <h2 className="text-sm font-bold text-white">Direct File Inspection</h2>
              <p className="text-[11px] text-white/50">
                Upload a raw MP3/audio file to verify container headers, duration, and bitrate.
              </p>
            </div>
          </div>

          <form onSubmit={handleFileUpload} className="space-y-3">
            <input
              type="file"
              accept="audio/*,.mp3,.m4a,.wav"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs text-white/80 file:mr-4 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:bg-white file:text-black file:font-semibold hover:file:bg-white/90 cursor-pointer"
            />

            <button
              type="submit"
              disabled={isFileUploading || !file}
              className="w-full py-2 px-3 bg-white text-black font-semibold rounded text-xs hover:bg-white/90 disabled:opacity-40"
            >
              {isFileUploading ? 'Ingesting & Inspecting...' : 'Upload & Inspect File'}
            </button>
          </form>

          {fileError && (
            <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs">
              {fileError}
            </div>
          )}

          {fileResult && (
            <div className="p-4 bg-black border border-emerald-800/40 rounded space-y-2 font-mono text-xs text-white/90">
              <div className="text-emerald-400 font-semibold">✓ Ingestion Verified Healthy</div>
              <div>Format: {fileResult.format}</div>
              <div>Duration: {fileResult.durationSeconds}s ({Math.floor(fileResult.durationSeconds / 60)}m {fileResult.durationSeconds % 60}s)</div>
              <div>Bitrate: {fileResult.bitrateKbps} kbps</div>
              <div>Size: {fileResult.fileSizeBytes} bytes</div>
              <div>Accepts Ranges: {fileResult.acceptsRanges ? 'true' : 'false'}</div>
              <div className="text-[10px] text-white/40 pt-1">
                Storage Key: {fileResult.storageKey}
              </div>
            </div>
          )}
        </div>

        {/* Section 2: External URL SSRF & Probe */}
        <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">🌐</span>
            <div>
              <h2 className="text-sm font-bold text-white">External URL Probe & SSRF Validation</h2>
              <p className="text-[11px] text-white/50">
                Inspect remote URLs against DNS rebinding, private IPs, and metadata endpoints.
              </p>
            </div>
          </div>

          <form onSubmit={handleUrlValidation} className="space-y-3">
            <input
              type="url"
              required
              placeholder="https://example.com/audio/recitation.mp3"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white placeholder-white/30"
            />

            <button
              type="submit"
              disabled={isUrlValidating || !url.trim()}
              className="w-full py-2 px-3 bg-white text-black font-semibold rounded text-xs hover:bg-white/90 disabled:opacity-40"
            >
              {isUrlValidating ? 'Probing Target...' : 'Validate URL & Probe Headers'}
            </button>
          </form>

          {urlError && (
            <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs">
              {urlError}
            </div>
          )}

          {urlResult && (
            <div
              className={`p-4 bg-black border rounded space-y-2 font-mono text-xs text-white/90 ${
                urlResult.technicalStatus === 'HEALTHY'
                  ? 'border-emerald-800/40 text-emerald-300'
                  : 'border-amber-800/40 text-amber-300'
              }`}
            >
              <div className="font-semibold">
                Status: {urlResult.technicalStatus}
              </div>
              <div>Format: {urlResult.format || 'Unknown'}</div>
              <div>Duration: {urlResult.durationSeconds ? `${urlResult.durationSeconds}s` : 'Unknown'}</div>
              <div>Bitrate: {urlResult.bitrateKbps ? `${urlResult.bitrateKbps} kbps` : 'Unknown'}</div>
              <div>Accepts Ranges: {urlResult.acceptsRanges ? 'true' : 'false'}</div>
              {urlResult.technicalNotes && (
                <div className="text-[11px] text-white/60">
                  Notes: {urlResult.technicalNotes}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
