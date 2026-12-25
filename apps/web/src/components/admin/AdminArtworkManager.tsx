'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  adminListImages,
  adminUploadImageFile,
  adminDeleteImage,
  API_BASE_URL,
} from '@/services/admin-api';
import type { UploadedImageInfo } from '@muslim-cave/types';

export interface AdminArtworkManagerProps {
  value?: string | null;
  onChange: (url: string | null) => void;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  recommendedAspect?: 'square' | 'banner' | 'avatar';
}

const PRESET_ARTWORKS = [
  { name: 'Quran Recitations', url: '/artwork/categories/quran-recitations.svg', type: 'Category' },
  { name: 'Islamic Lectures', url: '/artwork/categories/islamic-lectures.svg', type: 'Category' },
  { name: 'Islamic Podcasts', url: '/artwork/categories/islamic-podcasts.svg', type: 'Category' },
  { name: 'Quranic Series', url: '/artwork/categories/quranic-series.svg', type: 'Category' },
  { name: 'Adhkar & Duas', url: '/artwork/categories/adhkar-duas.svg', type: 'Category' },
  { name: 'Ruqyah', url: '/artwork/categories/ruqyah.svg', type: 'Category' },
  { name: 'Islamic Nasheeds', url: '/artwork/categories/islamic-nasheeds.svg', type: 'Category' },
  { name: 'Sheikh Al-Husary', url: '/artwork/reciters/al-husary.svg', type: 'Reciter' },
  { name: 'Sheikh Al-Minshawi', url: '/artwork/reciters/al-minshawi.svg', type: 'Reciter' },
  { name: 'Murattal Hafs', url: '/artwork/series/murattal-hafs.svg', type: 'Series' },
];

export function AdminArtworkManager({
  value,
  onChange,
  isOpen,
  onClose,
  title = 'Artwork & Media Manager',
  recommendedAspect = 'square',
}: AdminArtworkManagerProps) {
  const [activeTab, setActiveTab] = useState<'upload' | 'library' | 'ai'>('upload');
  const [selectedUrl, setSelectedUrl] = useState<string | null>(value || null);
  const [libraryImages, setLibraryImages] = useState<UploadedImageInfo[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync initial selection
  useEffect(() => {
    setSelectedUrl(value || null);
  }, [value, isOpen]);

  // Load library images when opening Library tab
  useEffect(() => {
    if (isOpen && activeTab === 'library') {
      loadLibraryImages();
    }
  }, [isOpen, activeTab]);

  const loadLibraryImages = async () => {
    setIsLoadingLibrary(true);
    const res = await adminListImages();
    if (res.data) {
      setLibraryImages(res.data);
    }
    setIsLoadingLibrary(false);
  };

  if (!isOpen) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image size exceeds 10MB limit.');
      return;
    }

    // Validate type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setUploadError('Unsupported format. Please select JPEG, PNG, or WebP.');
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      const res = await adminUploadImageFile(file);
      if (res.error) {
        setUploadError(res.error);
      } else if (res.data?.url) {
        setSelectedUrl(res.data.url);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteLibraryImage = async (filename: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete image "${filename}" from server?`)) return;

    const res = await adminDeleteImage(filename);
    if (!res.error) {
      setLibraryImages((prev) => prev.filter((img) => img.filename !== filename));
      if (selectedUrl?.includes(filename)) {
        setSelectedUrl(null);
      }
    }
  };

  const handleApply = () => {
    onChange(selectedUrl);
    onClose();
  };

  const handleClear = () => {
    setSelectedUrl(null);
    onChange(null);
    onClose();
  };

  // Helper to resolve image src for preview
  const resolveSrc = (url?: string | null) => {
    if (!url) return '';
    if (url.startsWith('/api/images/') || url.startsWith('/images/')) {
      return `${API_BASE_URL}${url}`;
    }
    return url;
  };

  const previewSrc = resolveSrc(selectedUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none"
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-[#141414] border border-[#2e2e2e] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#242424]">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎨</span>
            <h2 id="artwork-manager-title" className="text-base font-bold text-white">
              {title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-foreground-muted hover:text-white rounded-lg transition-colors"
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        {/* Body Grid: Left Manager (60%) + Right Live Preview (40%) */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden divide-y md:divide-y-0 md:divide-x md:divide-[#242424]">
          {/* Left: Tabs & Actions */}
          <div className="md:col-span-7 flex flex-col overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-[#242424] bg-[#111111] px-4 pt-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors ${
                  activeTab === 'upload'
                    ? 'bg-[#181818] text-brand-green border-t border-x border-[#2e2e2e]'
                    : 'text-foreground-muted hover:text-white'
                }`}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors ${
                  activeTab === 'library'
                    ? 'bg-[#181818] text-brand-green border-t border-x border-[#2e2e2e]'
                    : 'text-foreground-muted hover:text-white'
                }`}
              >
                Asset Library
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors ${
                  activeTab === 'ai'
                    ? 'bg-[#181818] text-brand-green border-t border-x border-[#2e2e2e]'
                    : 'text-foreground-muted hover:text-white'
                }`}
              >
                AI Generation
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6 flex-1 overflow-y-auto">
              {/* Tab 1: Upload */}
              {activeTab === 'upload' && (
                <div className="space-y-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#333333] hover:border-brand-green/60 rounded-xl p-8 text-center cursor-pointer transition-colors bg-[#181818]/50 hover:bg-[#181818] space-y-3"
                  >
                    <div className="w-12 h-12 rounded-full bg-surface-elevated text-brand-green flex items-center justify-center mx-auto text-xl">
                      📁
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">Click to select artwork file</p>
                      <p className="text-xs text-foreground-muted mt-1">
                        JPEG, PNG, or WebP up to 10MB. 1:1 or 16:9 ratio recommended.
                      </p>
                    </div>
                    {isUploading && (
                      <p className="text-xs text-brand-green font-semibold animate-pulse">
                        Uploading and registering image...
                      </p>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleFileSelect}
                  />

                  {uploadError && (
                    <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/40 text-red-200 text-xs">
                      {uploadError}
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-[#181818] border border-[#242424] space-y-1.5 text-xs text-foreground-muted">
                    <p className="font-semibold text-white">Production Guidelines:</p>
                    <p>• Album / Category cards render best at 600×600 or 1000×1000 pixels.</p>
                    <p>• Hero banners render best at 1920×1080 (16:9 widescreen).</p>
                    <p>• Keep calligraphy and typography centered to avoid edge trimming.</p>
                  </div>
                </div>
              )}

              {/* Tab 2: Asset Library */}
              {activeTab === 'library' && (
                <div className="space-y-6">
                  {/* Uploaded server images */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted mb-3">
                      Uploaded Server Media ({libraryImages.length})
                    </h3>
                    {isLoadingLibrary ? (
                      <div className="text-center py-8 text-xs text-foreground-muted">
                        Loading server media library...
                      </div>
                    ) : libraryImages.length === 0 ? (
                      <div className="text-center py-6 border border-dashed border-[#282828] rounded-xl text-xs text-foreground-muted">
                        No uploaded images found on server. Upload one in the Upload tab.
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {libraryImages.map((img) => {
                          const isSelected = selectedUrl === img.url;
                          return (
                            <div
                              key={img.filename}
                              onClick={() => setSelectedUrl(img.url)}
                              className={`group relative aspect-square rounded-lg overflow-hidden border cursor-pointer transition-all ${
                                isSelected
                                  ? 'border-brand-green ring-2 ring-brand-green/40'
                                  : 'border-[#282828] hover:border-white/40'
                              }`}
                            >
                              <img
                                src={resolveSrc(img.url)}
                                alt={img.filename}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={(e) => handleDeleteLibraryImage(img.filename, e)}
                                title="Delete image"
                                className="absolute top-1 end-1 w-6 h-6 rounded-full bg-red-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Built-in Presets */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted mb-3">
                      Built-in Islamic SVG Artwork
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {PRESET_ARTWORKS.map((preset) => {
                        const isSelected = selectedUrl === preset.url;
                        return (
                          <div
                            key={preset.url}
                            onClick={() => setSelectedUrl(preset.url)}
                            className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2.5 transition-all ${
                              isSelected
                                ? 'bg-brand-green/10 border-brand-green ring-1 ring-brand-green'
                                : 'bg-[#181818] border-[#282828] hover:border-white/30'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-md overflow-hidden bg-black/60 flex-shrink-0">
                              <img
                                src={preset.url}
                                alt={preset.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-white truncate">{preset.name}</p>
                              <span className="text-[10px] text-brand-green uppercase font-mono">
                                {preset.type}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: AI Generation (Honest Reporting) */}
              {activeTab === 'ai' && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                      <span>⚠️</span>
                      <span>AI Image Generation Offline</span>
                    </div>
                    <p className="leading-relaxed">
                      AI image generation is not configured in this environment (no active AI provider API key found in configuration).
                    </p>
                    <p className="leading-relaxed text-foreground-muted">
                      In accordance with our strict verification standards, Muslim Cave does not fabricate fake synthetic artwork. Please use the <strong>Upload</strong> tab to supply approved photography/calligraphy or pick an authentic vector preset from the <strong>Asset Library</strong> tab.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#181818] border border-[#282828] space-y-2 text-xs">
                    <h4 className="font-bold text-white">Recommended Production Workflow:</h4>
                    <ul className="list-disc list-inside space-y-1 text-foreground-muted">
                      <li>Use authentic high-resolution calligraphy from vetted Islamic repositories.</li>
                      <li>Crop square versions for category badges and playlists.</li>
                      <li>Crop 16:9 landscape versions for featured home showcases.</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Mandatory Live Previews (Square, Banner, Avatar) */}
          <div className="md:col-span-5 p-6 bg-[#111111] flex flex-col justify-between overflow-y-auto space-y-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
                  Multi-Viewport Live Preview
                </h3>
                {selectedUrl && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800/40">
                    Active Choice
                  </span>
                )}
              </div>

              {/* 1. Square 1:1 Preview (Streaming Catalog Card) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-foreground-muted">
                  <span>1:1 Square (Track & Category Card)</span>
                  <span className="font-mono">1:1</span>
                </div>
                <div className="w-28 h-28 mx-auto rounded-xl overflow-hidden border border-[#333333] shadow-md bg-black relative flex items-center justify-center">
                  {previewSrc ? (
                    <img src={previewSrc} alt="Preview 1:1" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs text-foreground-muted">No Image</span>
                  )}
                </div>
              </div>

              {/* 2. Wide 16:9 Banner Preview (Editorial Hero) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-foreground-muted">
                  <span>16:9 Banner (Editorial Hero)</span>
                  <span className="font-mono">16:9</span>
                </div>
                <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#333333] shadow-md bg-black relative flex items-center justify-center">
                  {previewSrc ? (
                    <img src={previewSrc} alt="Preview 16:9" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs text-foreground-muted">No Image</span>
                  )}
                </div>
              </div>

              {/* 3. Avatar Circle Preview (Reciter / Scholar) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-foreground-muted">
                  <span>Avatar Circle (Reciter / Scholar)</span>
                  <span className="font-mono">Round</span>
                </div>
                <div className="w-16 h-16 mx-auto rounded-full overflow-hidden border-2 border-brand-green/60 shadow-md bg-black relative flex items-center justify-center">
                  {previewSrc ? (
                    <img src={previewSrc} alt="Preview Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs text-foreground-muted">No Image</span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-[#242424] flex items-center gap-2">
              <button
                type="button"
                onClick={handleApply}
                disabled={!selectedUrl}
                className={`flex-1 py-2.5 rounded-full text-xs font-bold transition-all ${
                  selectedUrl
                    ? 'bg-brand-green hover:bg-brand-hover text-black shadow-md cursor-pointer'
                    : 'bg-[#282828] text-white/40 cursor-not-allowed'
                }`}
              >
                Apply Artwork
              </button>
              {selectedUrl && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2.5 rounded-full bg-red-950/40 hover:bg-red-900/60 text-red-200 border border-red-800/40 text-xs font-semibold transition-colors"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full bg-surface-elevated hover:bg-surface-hover text-foreground-secondary hover:text-white border border-border-subtle text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
