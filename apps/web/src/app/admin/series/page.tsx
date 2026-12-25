'use client';

import React, { useState, useEffect } from 'react';
import {
  adminGetSeries,
  adminGetSeriesById,
  adminCreateSeries,
  adminUpdateSeries,
  adminDeleteSeries,
  adminReorderEpisodes,
  adminGetCreators,
} from '@/services/admin-api';
import { AudioSeries, CreateSeriesDto, UpdateSeriesDto, Creator, SeriesType } from '@muslim-cave/types';
import { AdminArtworkManager } from '@/components/admin/AdminArtworkManager';
import { API_BASE_URL } from '@/services/admin-api';

export default function AdminSeriesPage() {
  const [seriesList, setSeriesList] = useState<AudioSeries[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isArtworkManagerOpen, setIsArtworkManagerOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<AudioSeries | null>(null);
  const [formData, setFormData] = useState<CreateSeriesDto>({
    title: '',
    titleAr: '',
    slug: '',
    description: '',
    descriptionAr: '',
    coverImageUrl: '',
    type: 'LECTURE_SERIES',
    creatorId: '',
  });

  // Episode Management Modal
  const [isEpisodesModalOpen, setIsEpisodesModalOpen] = useState(false);
  const [selectedSeriesDetails, setSelectedSeriesDetails] = useState<any>(null);
  const [isReordering, setIsReordering] = useState(false);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<AudioSeries | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadSeries(page, search);
    loadCreatorsList();
  }, [page]);

  const loadCreatorsList = async () => {
    const res = await adminGetCreators(1, 100);
    if (res.data) {
      setCreators(res.data.items);
    }
  };

  const loadSeries = async (pageNum = 1, searchQuery = '') => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetSeries(pageNum, 20, searchQuery);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setSeriesList(res.data.items);
      setTotal(res.data.total);
    }
    setIsLoading(false);
  };

  const openCreateModal = () => {
    setEditingSeries(null);
    setFormData({
      title: '',
      titleAr: '',
      slug: '',
      description: '',
      descriptionAr: '',
      coverImageUrl: '',
      type: 'LECTURE_SERIES',
      creatorId: creators[0]?.id || '',
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (s: AudioSeries) => {
    setEditingSeries(s);
    setFormData({
      title: s.title,
      titleAr: s.titleAr || '',
      slug: s.slug,
      description: s.description || '',
      descriptionAr: s.descriptionAr || '',
      coverImageUrl: s.coverImageUrl || '',
      type: s.type,
      creatorId: s.creatorId || '',
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEpisodesModal = async (s: AudioSeries) => {
    setError(null);
    const res = await adminGetSeriesById(s.id);
    if (res.data) {
      setSelectedSeriesDetails(res.data);
      setIsEpisodesModalOpen(true);
    } else {
      setError(res.error || 'Failed to load series episodes');
    }
  };

  const moveEpisode = (index: number, direction: 'UP' | 'DOWN') => {
    if (!selectedSeriesDetails?.items) return;
    const items = [...selectedSeriesDetails.items];
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;

    // Renumber episodeNumbers sequentially
    const renumbered = items.map((item, idx) => ({
      ...item,
      episodeNumber: idx + 1,
    }));

    setSelectedSeriesDetails({
      ...selectedSeriesDetails,
      items: renumbered,
    });
  };

  const handleSaveEpisodeOrder = async () => {
    if (!selectedSeriesDetails?.items) return;
    setIsReordering(true);
    setError(null);

    const payload = selectedSeriesDetails.items.map((it: any) => ({
      id: it.id,
      seasonNumber: it.seasonNumber || 1,
      episodeNumber: it.episodeNumber,
    }));

    const res = await adminReorderEpisodes(selectedSeriesDetails.id, payload);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Episode order updated for "${selectedSeriesDetails.title}".`);
      setIsEpisodesModalOpen(false);
      loadSeries(page, search);
    }
    setIsReordering(false);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (editingSeries) {
      const res = await adminUpdateSeries(editingSeries.id, formData as UpdateSeriesDto);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Series "${res.data?.title}" updated successfully.`);
    } else {
      const res = await adminCreateSeries(formData);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Series "${res.data?.title}" created successfully.`);
    }

    setIsModalOpen(false);
    loadSeries(page, search);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    const res = await adminDeleteSeries(deleteTarget.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Series "${deleteTarget.title}" deleted successfully.`);
      setDeleteTarget(null);
      loadSeries(page, search);
    }
    setIsDeleting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Audio Series Management
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Create and organize lecture series, podcasts, and ordered Quranic recitation playlists.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-3 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90 transition-colors"
        >
          + Add Series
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

      {/* Series Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Series Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Creator</th>
                <th className="px-4 py-3">Episodes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-white/40">
                    Loading series...
                  </td>
                </tr>
              ) : seriesList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-white/40">
                    No audio series created yet.
                  </td>
                </tr>
              ) : (
                seriesList.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-medium text-white max-w-[280px]">
                      <div>{s.title}</div>
                      {s.titleAr && (
                        <div className="text-[10px] text-white/50 font-arabic">
                          {s.titleAr}
                        </div>
                      )}
                      <div className="text-[10px] font-mono text-white/40">{s.slug}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white/70">
                        {s.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-white/80">
                      {s.creator?.name || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-white/80">
                      {s.itemsCount ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        onClick={() => openEpisodesModal(s)}
                        className="text-white/80 hover:text-white underline underline-offset-2"
                      >
                        Episodes ({s.itemsCount ?? 0})
                      </button>
                      <button
                        onClick={() => openEditModal(s)}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(s)}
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

      {/* Modal: Create / Edit Series */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">
                {editingSeries ? 'Edit Series' : 'Create Audio Series'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/40 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Series Cover Artwork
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Series Type
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as SeriesType })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="LECTURE_SERIES">Lecture Series</option>
                    <option value="QURANIC_SERIES">Quranic Series</option>
                    <option value="PODCAST">Podcast</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Assigned Creator
                  </label>
                  <select
                    value={formData.creatorId || ''}
                    onChange={(e) => setFormData({ ...formData, creatorId: e.target.value || undefined })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="">None (Independent)</option>
                    {creators.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Slug (URL Identifier)
                </label>
                <input
                  type="text"
                  placeholder="auto-generated from title"
                  value={formData.slug || ''}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white"
                />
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
                  {editingSeries ? 'Save Changes' : 'Create Series'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage & Reorder Episodes */}
      {isEpisodesModalOpen && selectedSeriesDetails && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Manage Series Episodes
                </h2>
                <p className="text-xs text-white/50">{selectedSeriesDetails.title}</p>
              </div>
              <button
                onClick={() => setIsEpisodesModalOpen(false)}
                className="text-white/40 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {selectedSeriesDetails.items?.length === 0 ? (
              <p className="text-xs text-white/50 py-6 text-center">
                No episodes attached to this series yet. Assign tracks from the Audio Library.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-white/50">
                  Use the arrows to reorder episodes sequentially:
                </p>
                <div className="space-y-1.5 max-h-[50vh] overflow-y-auto pr-1">
                  {selectedSeriesDetails.items.map((ep: any, index: number) => (
                    <div
                      key={ep.id}
                      className="flex items-center justify-between p-2.5 bg-black border border-white/10 rounded text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-white/40 w-6">
                          #{ep.episodeNumber || index + 1}
                        </span>
                        <div>
                          <div className="font-medium text-white">{ep.title}</div>
                          <div className="text-[10px] text-white/40 font-mono">
                            Status: {ep.status}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveEpisode(index, 'UP')}
                          className="px-2 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-30 rounded text-xs"
                          title="Move up"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          disabled={index === selectedSeriesDetails.items.length - 1}
                          onClick={() => moveEpisode(index, 'DOWN')}
                          className="px-2 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-30 rounded text-xs"
                          title="Move down"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEpisodesModalOpen(false)}
                className="px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 text-white rounded"
              >
                Close
              </button>
              {selectedSeriesDetails.items?.length > 0 && (
                <button
                  type="button"
                  disabled={isReordering}
                  onClick={handleSaveEpisodeOrder}
                  className="px-4 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90"
                >
                  {isReordering ? 'Saving Order...' : 'Save Sequence'}
                </button>
              )}
            </div>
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
              Are you sure you want to delete series{' '}
              <strong className="text-white font-mono">&quot;{deleteTarget.title}&quot;</strong>?
              {deleteTarget.itemsCount && deleteTarget.itemsCount > 0 ? (
                <span className="block mt-2 text-red-300 font-semibold">
                  Warning: This series contains {deleteTarget.itemsCount} episode(s).
                  The server will reject deletion until episodes are reassigned or removed.
                </span>
              ) : null}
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
                {isDeleting ? 'Deleting...' : 'Delete Series'}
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
        title="Series Cover Artwork"
        recommendedAspect="square"
      />
    </div>
  );
}
