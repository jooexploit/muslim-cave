'use client';

import React, { useState, useEffect } from 'react';
import {
  adminGetAudioItems,
  adminGetAudioItemById,
  adminCreateAudioItem,
  adminUpdateAudioItem,
  adminPublishAudioItem,
  adminUnpublishAudioItem,
  adminArchiveAudioItem,
  adminDeleteAudioItem,
  adminGetCategories,
  adminGetCreators,
  adminGetSeries,
  adminUploadAudioFile,
  adminValidateExternalUrl,
} from '@/services/admin-api';
import {
  AdminAudioItem,
  Category,
  Creator,
  AudioSeries,
  CreateAudioItemDto,
  UpdateAudioItemDto,
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
  AudioSourceType,
} from '@muslim-cave/types';
import { AdminArtworkManager } from '@/components/admin/AdminArtworkManager';
import { API_BASE_URL } from '@/services/admin-api';

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '--:--';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function AdminAudioItemsPage() {
  const [items, setItems] = useState<AdminAudioItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [creatorFilter, setCreatorFilter] = useState<string>('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [seriesList, setSeriesList] = useState<AudioSeries[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isArtworkManagerOpen, setIsArtworkManagerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminAudioItem | null>(null);
  const [modalTab, setModalTab] = useState<'METADATA' | 'SOURCE'>('METADATA');

  // Form State
  const [formData, setFormData] = useState<CreateAudioItemDto>({
    title: '',
    titleAr: '',
    slug: '',
    description: '',
    descriptionAr: '',
    coverImageUrl: '',
    categoryId: '',
    creatorId: '',
    seriesId: '',
    episodeNumber: undefined,
    seasonNumber: 1,
    surahNumber: undefined,
    rewayah: '',
    recitationStyle: '',
    status: 'DRAFT',
    // Source fields
    sourceType: 'DIRECT_UPLOAD',
    storageKey: '',
    storageProvider: 'LOCAL_DISK',
    externalUrl: '',
    providerName: 'Self-Hosted',
    attributionText: '',
    licenseType: 'Public Domain',
    licenseProofUrl: '',
    isStreamingPermitted: false,
    isDownloadPermitted: false,
    rightsStatus: 'UNVERIFIED',
    technicalStatus: 'UNCHECKED',
  });

  // Source Validation UI state
  const [isUploading, setIsUploading] = useState(false);
  const [isValidatingUrl, setIsValidatingUrl] = useState(false);
  const [sourceValidationResult, setSourceValidationResult] = useState<any>(null);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<AdminAudioItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadSelectOptions();
  }, []);

  useEffect(() => {
    loadItems(page);
  }, [page, statusFilter, categoryFilter, creatorFilter]);

  const loadSelectOptions = async () => {
    const [catsRes, creatorsRes, seriesRes] = await Promise.all([
      adminGetCategories(false),
      adminGetCreators(1, 100),
      adminGetSeries(1, 100),
    ]);
    if (catsRes.data) setCategories(catsRes.data);
    if (creatorsRes.data) setCreators(creatorsRes.data.items);
    if (seriesRes.data) setSeriesList(seriesRes.data.items);
  };

  const loadItems = async (pageNum = 1) => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetAudioItems({
      page: pageNum,
      limit: 20,
      search: search || undefined,
      status: statusFilter || undefined,
      categoryId: categoryFilter || undefined,
      creatorId: creatorFilter || undefined,
    });

    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setItems(res.data.items);
      setTotal(res.data.total);
    }
    setIsLoading(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadItems(1);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setModalTab('METADATA');
    setSourceValidationResult(null);
    setFormData({
      title: '',
      titleAr: '',
      slug: '',
      description: '',
      descriptionAr: '',
      coverImageUrl: '',
      categoryId: categories[0]?.id || '',
      creatorId: creators[0]?.id || '',
      seriesId: '',
      episodeNumber: undefined,
      seasonNumber: 1,
      surahNumber: undefined,
      rewayah: "Hafs 'an 'Asim",
      recitationStyle: 'Murattal',
      status: 'DRAFT',
      sourceType: 'DIRECT_UPLOAD',
      storageKey: '',
      storageProvider: 'LOCAL_DISK',
      externalUrl: '',
      providerName: 'Egyptian Radio 1961 Archive',
      attributionText: 'Public Domain under Egyptian IP Law 82/2002',
      licenseType: 'Public Domain',
      licenseProofUrl: '',
      isStreamingPermitted: true,
      isDownloadPermitted: false,
      rightsStatus: 'VERIFIED_PERMITTED',
      technicalStatus: 'HEALTHY',
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = async (it: AdminAudioItem) => {
    setError(null);
    const fullItemRes = await adminGetAudioItemById(it.id);
    const item = fullItemRes.data || it;

    setEditingItem(item);
    setModalTab('METADATA');
    setSourceValidationResult(null);

    setFormData({
      title: item.title,
      titleAr: item.titleAr || '',
      slug: item.slug,
      description: item.description || '',
      descriptionAr: item.descriptionAr || '',
      coverImageUrl: item.coverImageUrl || '',
      categoryId: item.categoryId,
      creatorId: item.creatorId || '',
      seriesId: item.seriesId || '',
      episodeNumber: item.episodeNumber || undefined,
      seasonNumber: item.seasonNumber || 1,
      surahNumber: item.surahNumber || undefined,
      rewayah: item.rewayah || '',
      recitationStyle: item.recitationStyle || '',
      status: item.status,
      // Source details
      sourceType: item.audioSource?.sourceType || 'DIRECT_UPLOAD',
      storageKey: item.audioSource?.storageKey || '',
      storageProvider: item.audioSource?.storageProvider || 'LOCAL_DISK',
      externalUrl: item.audioSource?.externalUrl || '',
      providerName: item.audioSource?.providerName || '',
      attributionText: item.audioSource?.attributionText || '',
      licenseType: item.audioSource?.licenseType || '',
      licenseProofUrl: item.audioSource?.licenseProofUrl || '',
      isStreamingPermitted: item.audioSource?.isStreamingPermitted ?? false,
      isDownloadPermitted: item.audioSource?.isDownloadPermitted ?? false,
      rightsStatus: item.audioSource?.rightsStatus || 'UNVERIFIED',
      technicalStatus: item.audioSource?.technicalStatus || 'UNCHECKED',
    });

    setIsModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);
    const res = await adminUploadAudioFile(file);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setSourceValidationResult(res.data);
      setFormData((prev) => ({
        ...prev,
        sourceType: 'DIRECT_UPLOAD',
        storageProvider: res.data.storageProvider,
        storageKey: res.data.storageKey,
        technicalStatus: res.data.technicalStatus || 'HEALTHY',
      }));
      setSuccessMsg(`Uploaded and inspected: ${res.data.originalFilename} (${res.data.durationSeconds}s, ${res.data.format})`);
    }
    setIsUploading(false);
  };

  const handleValidateUrl = async () => {
    if (!formData.externalUrl?.trim()) return;
    setIsValidatingUrl(true);
    setError(null);
    const res = await adminValidateExternalUrl(formData.externalUrl.trim());
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setSourceValidationResult(res.data);
      setFormData((prev) => ({
        ...prev,
        technicalStatus: res.data.technicalStatus,
      }));
      setSuccessMsg(`URL Validated: status=${res.data.technicalStatus}, format=${res.data.format || 'unknown'}`);
    }
    setIsValidatingUrl(false);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    // Sanitize empty strings
    const payload: CreateAudioItemDto = {
      ...formData,
      creatorId: formData.creatorId || undefined,
      seriesId: formData.seriesId || undefined,
      episodeNumber: formData.seriesId ? Number(formData.episodeNumber) || 1 : undefined,
      seasonNumber: Number(formData.seasonNumber) || 1,
      surahNumber: formData.surahNumber ? Number(formData.surahNumber) : undefined,
    };

    if (editingItem) {
      const res = await adminUpdateAudioItem(editingItem.id, payload as UpdateAudioItemDto);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Updated audio item "${res.data?.title}".`);
    } else {
      const res = await adminCreateAudioItem(payload);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Created audio item "${res.data?.title}".`);
    }

    setIsModalOpen(false);
    loadItems(page);
  };

  const handlePublish = async (it: AdminAudioItem) => {
    setError(null);
    setSuccessMsg(null);
    const res = await adminPublishAudioItem(it.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Published "${it.title}" to public catalog.`);
      loadItems(page);
    }
  };

  const handleUnpublish = async (it: AdminAudioItem) => {
    setError(null);
    const res = await adminUnpublishAudioItem(it.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Unpublished "${it.title}". Status reverted to DRAFT.`);
      loadItems(page);
    }
  };

  const handleArchive = async (it: AdminAudioItem) => {
    setError(null);
    const res = await adminArchiveAudioItem(it.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Archived "${it.title}".`);
      loadItems(page);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    const res = await adminDeleteAudioItem(deleteTarget.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Deleted track "${deleteTarget.title}".`);
      setDeleteTarget(null);
      loadItems(page);
    }
    setIsDeleting(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Audio Library Management
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Ingest, inspect, catalog, verify rights, and publish audio content.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-3 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90 transition-colors"
        >
          + Ingest New Audio
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded text-emerald-200 text-xs">
          {successMsg}
        </div>
      )}

      {/* Filters Bar */}
      <div className="p-3 bg-neutral-950 border border-white/10 rounded-lg space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Search by title, Arabic title, slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-1.5 bg-black border border-white/10 rounded text-xs text-white placeholder-white/40"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-black border border-white/10 rounded text-xs text-white"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="READY_FOR_REVIEW">Ready for Review</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 bg-black border border-white/10 rounded text-xs text-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={creatorFilter}
            onChange={(e) => setCreatorFilter(e.target.value)}
            className="px-3 py-1.5 bg-black border border-white/10 rounded text-xs text-white"
          >
            <option value="">All Creators</option>
            {creators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-white rounded text-xs font-medium"
          >
            Filter
          </button>
        </form>
      </div>

      {/* Content Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Audio Track</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Creator / Series</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Rights</th>
                <th className="px-4 py-3">Stream</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-white/40">
                    Loading audio library...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-white/40">
                    No audio items match current filters.
                  </td>
                </tr>
              ) : (
                items.map((it) => (
                  <tr key={it.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-medium text-white max-w-[240px]">
                      <div className="truncate">{it.title}</div>
                      {it.titleAr && (
                        <div className="text-[10px] text-white/50 font-arabic truncate">
                          {it.titleAr}
                        </div>
                      )}
                      <div className="text-[10px] font-mono text-white/40 truncate">
                        {it.slug}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-white/80">
                      {it.category?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-white/80">
                      <div>{it.creator?.name || '—'}</div>
                      {it.series && (
                        <div className="text-[10px] text-white/50">
                          {it.series.title} #{it.episodeNumber || 1}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-white/80">
                      {formatDuration(it.audioSource?.durationSeconds)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          it.status === 'PUBLISHED'
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                            : it.status === 'READY_FOR_REVIEW'
                            ? 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
                            : it.status === 'ARCHIVED'
                            ? 'bg-red-950/60 text-red-300 border border-red-800/40'
                            : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {it.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          it.audioSource?.rightsStatus === 'VERIFIED_PERMITTED'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {it.audioSource?.rightsStatus || 'NONE'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          it.audioSource?.isStreamingPermitted
                            ? 'text-emerald-400'
                            : 'text-red-400'
                        }`}
                      >
                        {it.audioSource?.isStreamingPermitted ? 'Permitted' : 'Blocked'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {it.status !== 'PUBLISHED' ? (
                        <button
                          onClick={() => handlePublish(it)}
                          className="text-emerald-400 hover:text-emerald-300 font-medium underline underline-offset-2"
                        >
                          Publish
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUnpublish(it)}
                          className="text-amber-400 hover:text-amber-300 underline underline-offset-2"
                        >
                          Unpublish
                        </button>
                      )}
                      <button
                        onClick={() => openEditModal(it)}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(it)}
                        className="text-red-400/80 hover:text-red-300 underline underline-offset-2"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create / Edit Audio Item */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  {editingItem ? 'Edit Audio Item' : 'Ingest Audio Item'}
                </h2>
                <div className="flex gap-4 mt-2">
                  <button
                    type="button"
                    onClick={() => setModalTab('METADATA')}
                    className={`text-xs pb-1 border-b-2 font-medium ${
                      modalTab === 'METADATA'
                        ? 'border-white text-white'
                        : 'border-transparent text-white/50 hover:text-white/80'
                    }`}
                  >
                    1. Metadata & Classification
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab('SOURCE')}
                    className={`text-xs pb-1 border-b-2 font-medium ${
                      modalTab === 'SOURCE'
                        ? 'border-white text-white'
                        : 'border-transparent text-white/50 hover:text-white/80'
                    }`}
                  >
                    2. Audio Source & Rights
                  </button>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/40 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {modalTab === 'METADATA' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-white/70 mb-1">
                      Track Cover Artwork
                    </label>
                    <div className="flex items-center gap-3 p-3 bg-black border border-white/10 rounded-lg">
                      {formData.coverImageUrl ? (
                        <div className="w-12 h-12 rounded-lg overflow-hidden border border-white/20 bg-neutral-900 flex-shrink-0">
                          <img
                            src={
                              formData.coverImageUrl.startsWith('/api') || formData.coverImageUrl.startsWith('/images')
                                ? `${API_BASE_URL}${formData.coverImageUrl}`
                                : formData.coverImageUrl
                            }
                            alt="Cover"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-lg border border-dashed border-white/20 bg-white/5 flex items-center justify-center text-[10px] text-white/40 flex-shrink-0">
                          No art
                        </div>
                      )}
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setIsArtworkManagerOpen(true)}
                          className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                        >
                          {formData.coverImageUrl ? 'Change Artwork' : 'Select / Upload Artwork'}
                        </button>
                        {formData.coverImageUrl && (
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, coverImageUrl: '' })}
                            className="block text-[11px] text-red-400 hover:text-red-300"
                          >
                            Remove Artwork
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        English Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Arabic Title
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={formData.titleAr || ''}
                        onChange={(e) => setFormData({ ...formData, titleAr: e.target.value })}
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white font-arabic"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Category *
                      </label>
                      <select
                        required
                        value={formData.categoryId}
                        onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                        className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Creator / Reciter
                      </label>
                      <select
                        value={formData.creatorId || ''}
                        onChange={(e) => setFormData({ ...formData, creatorId: e.target.value })}
                        className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      >
                        <option value="">None (Independent)</option>
                        {creators.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Status
                      </label>
                      <select
                        value={formData.status}
                        onChange={(e) =>
                          setFormData({ ...formData, status: e.target.value as ContentStatus })
                        }
                        className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="READY_FOR_REVIEW">Ready for Review</option>
                        <option value="APPROVED">Approved</option>
                        <option value="PUBLISHED">Published</option>
                        <option value="ARCHIVED">Archived</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Series (Optional)
                      </label>
                      <select
                        value={formData.seriesId || ''}
                        onChange={(e) => setFormData({ ...formData, seriesId: e.target.value })}
                        className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      >
                        <option value="">None (Standalone)</option>
                        {seriesList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Episode # (if in Series)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={formData.episodeNumber || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            episodeNumber: e.target.value ? parseInt(e.target.value, 10) : undefined,
                          })
                        }
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Surah # (Quran Only)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="114"
                        placeholder="1-114"
                        value={formData.surahNumber || ''}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            surahNumber: e.target.value ? parseInt(e.target.value, 10) : undefined,
                          })
                        }
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Rewayah (e.g. Hafs &apos;an &apos;Asim)
                      </label>
                      <input
                        type="text"
                        value={formData.rewayah || ''}
                        onChange={(e) => setFormData({ ...formData, rewayah: e.target.value })}
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Recitation Style (Murattal, Mujawwad)
                      </label>
                      <input
                        type="text"
                        value={formData.recitationStyle || ''}
                        onChange={(e) => setFormData({ ...formData, recitationStyle: e.target.value })}
                        className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/70 mb-1">
                      Description (English)
                    </label>
                    <textarea
                      rows={2}
                      value={formData.description || ''}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {modalTab === 'SOURCE' && (
                <div className="space-y-4">
                  {/* Source Type Selector */}
                  <div>
                    <label className="block text-xs font-medium text-white/70 mb-1">
                      Audio Source Ingestion Type
                    </label>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="radio"
                          name="sourceType"
                          value="DIRECT_UPLOAD"
                          checked={formData.sourceType === 'DIRECT_UPLOAD'}
                          onChange={() => setFormData({ ...formData, sourceType: 'DIRECT_UPLOAD' })}
                        />
                        Direct File Upload (Local Disk)
                      </label>
                      <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="radio"
                          name="sourceType"
                          value="EXTERNAL_URL"
                          checked={formData.sourceType === 'EXTERNAL_URL'}
                          onChange={() => setFormData({ ...formData, sourceType: 'EXTERNAL_URL' })}
                        />
                        External Remote Audio URL
                      </label>
                    </div>
                  </div>

                  {/* Direct Upload Section */}
                  {formData.sourceType === 'DIRECT_UPLOAD' && (
                    <div className="p-4 bg-black border border-white/20 rounded-lg space-y-3">
                      <div className="text-xs font-medium text-white/80">
                        Upload MP3 / Audio File
                      </div>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.m4a,.wav"
                        onChange={handleFileUpload}
                        className="text-xs text-white/80 file:mr-4 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:bg-white file:text-black file:font-semibold hover:file:bg-white/90 cursor-pointer"
                      />
                      {isUploading && (
                        <div className="flex items-center gap-2 text-xs text-white/60">
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Uploading & inspecting audio metadata...</span>
                        </div>
                      )}
                      {formData.storageKey && (
                        <div className="text-xs text-emerald-400 font-mono">
                          Attached key: {formData.storageKey}
                        </div>
                      )}
                    </div>
                  )}

                  {/* External URL Section */}
                  {formData.sourceType === 'EXTERNAL_URL' && (
                    <div className="p-4 bg-black border border-white/20 rounded-lg space-y-3">
                      <div className="text-xs font-medium text-white/80">
                        External Audio Stream URL (HTTPS Only)
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          placeholder="https://archive.org/.../audio.mp3"
                          value={formData.externalUrl || ''}
                          onChange={(e) => setFormData({ ...formData, externalUrl: e.target.value })}
                          className="flex-1 px-3 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs font-mono text-white"
                        />
                        <button
                          type="button"
                          disabled={isValidatingUrl || !formData.externalUrl}
                          onClick={handleValidateUrl}
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white rounded text-xs"
                        >
                          {isValidatingUrl ? 'Probing...' : 'Probe SSRF & Inspect'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Rights and Licensing Verification */}
                  <div className="p-4 bg-black border border-white/10 rounded-lg space-y-3">
                    <div className="text-xs font-bold text-white/90 uppercase font-mono tracking-wider">
                      Provenance & Rights Verification
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1">
                          Source Provider Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.providerName || ''}
                          onChange={(e) => setFormData({ ...formData, providerName: e.target.value })}
                          className="w-full px-3 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1">
                          License Type
                        </label>
                        <input
                          type="text"
                          value={formData.licenseType || ''}
                          onChange={(e) => setFormData({ ...formData, licenseType: e.target.value })}
                          className="w-full px-3 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-1">
                        Attribution Text
                      </label>
                      <input
                        type="text"
                        value={formData.attributionText || ''}
                        onChange={(e) => setFormData({ ...formData, attributionText: e.target.value })}
                        className="w-full px-3 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1">
                          Rights Verification Status
                        </label>
                        <select
                          value={formData.rightsStatus || 'UNVERIFIED'}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              rightsStatus: e.target.value as RightsStatus,
                            })
                          }
                          className="w-full px-2 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs text-white"
                        >
                          <option value="UNVERIFIED">Unverified</option>
                          <option value="VERIFIED_PERMITTED">Verified Permitted</option>
                          <option value="FLAGGED">Flagged</option>
                          <option value="TAKEN_DOWN">Taken Down</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1">
                          Technical Status
                        </label>
                        <select
                          value={formData.technicalStatus || 'UNCHECKED'}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              technicalStatus: e.target.value as TechnicalSourceStatus,
                            })
                          }
                          className="w-full px-2 py-1.5 bg-neutral-900 border border-white/20 rounded text-xs text-white"
                        >
                          <option value="UNCHECKED">Unchecked</option>
                          <option value="HEALTHY">Healthy</option>
                          <option value="DEGRADED">Degraded</option>
                          <option value="UNAVAILABLE">Unavailable</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex gap-6 pt-2">
                      <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.isStreamingPermitted}
                          onChange={(e) =>
                            setFormData({ ...formData, isStreamingPermitted: e.target.checked })
                          }
                        />
                        Streaming Legally Permitted
                      </label>
                      <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.isDownloadPermitted}
                          onChange={(e) =>
                            setFormData({ ...formData, isDownloadPermitted: e.target.checked })
                          }
                        />
                        Download Permitted
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-2 text-xs bg-white/5 hover:bg-white/10 text-white rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs bg-white text-black font-semibold rounded hover:bg-white/90"
                >
                  {editingItem ? 'Save Changes' : 'Create & Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-neutral-950 border border-red-800/40 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span className="text-red-400">⚠️</span> Confirm Delete
            </h2>
            <p className="text-xs text-white/70 leading-relaxed">
              Are you sure you want to permanently delete track{' '}
              <strong className="text-white font-mono">&quot;{deleteTarget.title}&quot;</strong>?
              This will remove the catalog record and detached source metadata.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 text-white rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-3 py-1.5 text-xs bg-red-600 hover:bg-red-500 text-white font-semibold rounded"
              >
                {isDeleting ? 'Deleting...' : 'Delete Track'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Artwork Manager Dialog */}
      <AdminArtworkManager
        isOpen={isArtworkManagerOpen}
        onClose={() => setIsArtworkManagerOpen(false)}
        value={formData.coverImageUrl}
        onChange={(url) => setFormData({ ...formData, coverImageUrl: url || '' })}
        title="Track Cover Artwork"
        recommendedAspect="square"
      />
    </div>
  );
}
