'use client';

import React, { useState, useEffect } from 'react';
import {
  adminGetBrowseSections,
  adminCreateBrowseSection,
  adminUpdateBrowseSection,
  adminDeleteBrowseSection,
  adminReorderBrowseSections,
  API_BASE_URL,
} from '@/services/admin-api';
import { AdminArtworkManager } from '@/components/admin/AdminArtworkManager';
import type {
  BrowseSection,
  BrowseSectionType,
  CreateBrowseSectionDto,
  UpdateBrowseSectionDto,
} from '@muslim-cave/types';

const SECTION_TYPES: { id: BrowseSectionType; label: string }[] = [
  { id: 'CATEGORY_GRID', label: 'Category Grid (Explore Categories)' },
  { id: 'RECENT_TRACKS', label: 'Recent Tracks Carousel (New in Audio)' },
  { id: 'FEATURED_SERIES', label: 'Featured Series Shelf (Curated Series)' },
  { id: 'RECITERS', label: 'Reciters Shelf (Featured Reciters & Scholars)' },
  { id: 'CURATED_COLLECTION', label: 'Curated Collection' },
];

export default function AdminBrowsePage() {
  const [sections, setSections] = useState<BrowseSection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isArtworkManagerOpen, setIsArtworkManagerOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<BrowseSection | null>(null);
  const [formData, setFormData] = useState<CreateBrowseSectionDto>({
    title: '',
    titleAr: '',
    slug: '',
    description: '',
    descriptionAr: '',
    coverImageUrl: '',
    type: 'CATEGORY_GRID',
    displayOrder: 1,
    isVisible: true,
  });

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<BrowseSection | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadSections();
  }, []);

  const loadSections = async () => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetBrowseSections();
    if (res.error) {
      setError(res.error);
    } else {
      setSections(res.data || []);
    }
    setIsLoading(false);
  };

  const openCreateModal = () => {
    setEditingSection(null);
    setFormData({
      title: '',
      titleAr: '',
      slug: '',
      description: '',
      descriptionAr: '',
      coverImageUrl: '',
      type: 'CATEGORY_GRID',
      displayOrder: sections.length + 1,
      isVisible: true,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (sec: BrowseSection) => {
    setEditingSection(sec);
    setFormData({
      title: sec.title,
      titleAr: sec.titleAr || '',
      slug: sec.slug,
      description: sec.description || '',
      descriptionAr: sec.descriptionAr || '',
      coverImageUrl: sec.coverImageUrl || '',
      type: sec.type,
      displayOrder: sec.displayOrder,
      isVisible: sec.isVisible,
      targetId: sec.targetId || undefined,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (editingSection) {
      const res = await adminUpdateBrowseSection(
        editingSection.id,
        formData as UpdateBrowseSectionDto,
      );
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Browse Section "${res.data?.title}" updated successfully.`);
    } else {
      const res = await adminCreateBrowseSection(formData);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Browse Section "${res.data?.title}" created successfully.`);
    }

    setIsModalOpen(false);
    loadSections();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    setSuccessMsg(null);

    const res = await adminDeleteBrowseSection(deleteTarget.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Browse Section "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      loadSections();
    }
    setIsDeleting(false);
  };

  const handleMove = async (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sections.length) return;

    const newSections = [...sections];
    const temp = newSections[index];
    newSections[index] = newSections[targetIndex];
    newSections[targetIndex] = temp;

    // Assign new sequential display orders
    const itemsToReorder = newSections.map((sec, idx) => ({
      id: sec.id,
      displayOrder: idx + 1,
    }));

    setSections(newSections);

    const res = await adminReorderBrowseSections(itemsToReorder);
    if (res.error) {
      setError(res.error);
      loadSections(); // Rollback on error
    } else {
      setSections(res.data || newSections);
    }
  };

  const handleToggleVisibility = async (sec: BrowseSection) => {
    const res = await adminUpdateBrowseSection(sec.id, {
      isVisible: !sec.isVisible,
    });
    if (res.error) {
      setError(res.error);
    } else {
      setSections((prev) =>
        prev.map((item) => (item.id === sec.id ? { ...item, isVisible: !sec.isVisible } : item)),
      );
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 select-none max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl">🧭</span>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Browse Sections & Curated Shelves
            </h1>
          </div>
          <p className="text-xs text-white/60">
            Control the structure, order, visibility, and presentation of discovery sections on the public Browse page.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-green hover:bg-brand-hover text-black font-semibold text-xs rounded transition-colors"
        >
          <span>+ Add Browse Section</span>
        </button>
      </div>

      {/* Messages */}
      {error && (
        <div className="p-3.5 rounded bg-red-950/40 border border-red-800/40 text-red-200 text-xs">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-xs">
          {successMsg}
        </div>
      )}

      {/* Sections Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3 w-16 text-center">Order</th>
                <th className="px-4 py-3">Section Title</th>
                <th className="px-4 py-3">Arabic Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-white/40">
                    Loading browse sections...
                  </td>
                </tr>
              ) : sections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-white/40">
                    No browse sections configured.
                  </td>
                </tr>
              ) : (
                sections.map((sec, idx) => (
                  <tr key={sec.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, 'UP')}
                          className={`p-1 rounded text-white/40 hover:text-white ${
                            idx === 0 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-white/10'
                          }`}
                          title="Move Up"
                        >
                          ▲
                        </button>
                        <span className="font-mono text-white/70 w-5 text-center">
                          {sec.displayOrder}
                        </span>
                        <button
                          type="button"
                          disabled={idx === sections.length - 1}
                          onClick={() => handleMove(idx, 'DOWN')}
                          className={`p-1 rounded text-white/40 hover:text-white ${
                            idx === sections.length - 1 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-white/10'
                          }`}
                          title="Move Down"
                        >
                          ▼
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-white flex items-center gap-2.5">
                      {sec.coverImageUrl ? (
                        <div className="w-8 h-8 rounded overflow-hidden border border-white/20 bg-black flex-shrink-0">
                          <img
                            src={
                              sec.coverImageUrl.startsWith('/api') || sec.coverImageUrl.startsWith('/images')
                                ? `${API_BASE_URL}${sec.coverImageUrl}`
                                : sec.coverImageUrl
                            }
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded bg-white/5 border border-white/10 flex items-center justify-center text-xs text-white/40 flex-shrink-0">
                          🧭
                        </div>
                      )}
                      <div>
                        <span>{sec.title}</span>
                        <p className="text-[10px] text-white/40 font-mono">{sec.slug}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-white/80 font-arabic text-sm">
                      {sec.titleAr || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-white/60">
                      {sec.type}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(sec)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                          sec.isVisible
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 hover:bg-emerald-900/60'
                            : 'bg-white/10 text-white/50 hover:bg-white/20'
                        }`}
                      >
                        {sec.isVisible ? 'Visible' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        onClick={() => openEditModal(sec)}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(sec)}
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

      {/* Modal: Create / Edit Section */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">
                {editingSection ? 'Edit Browse Section' : 'Create Browse Section'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/40 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {/* Artwork Manager Picker */}
              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Section Banner / Cover Image
                </label>
                <div className="flex items-center gap-3 p-3 bg-black border border-white/10 rounded-lg">
                  {formData.coverImageUrl ? (
                    <div className="w-16 h-10 rounded-md overflow-hidden border border-white/20 bg-neutral-900 flex-shrink-0">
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
                    <div className="w-16 h-10 rounded-md border border-dashed border-white/20 bg-white/5 flex items-center justify-center text-[10px] text-white/40 flex-shrink-0">
                      No banner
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
                    Section Title (English) *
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
                    Section Title (Arabic)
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
                    Section Type *
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value as BrowseSectionType })
                    }
                    className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    {SECTION_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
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

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Description (Arabic)
                </label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={formData.descriptionAr || ''}
                  onChange={(e) => setFormData({ ...formData, descriptionAr: e.target.value })}
                  className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white font-arabic"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formData.displayOrder ?? 0}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        displayOrder: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Visibility
                  </label>
                  <select
                    value={formData.isVisible ? 'true' : 'false'}
                    onChange={(e) =>
                      setFormData({ ...formData, isVisible: e.target.value === 'true' })
                    }
                    className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="true">Visible</option>
                    <option value="false">Hidden</option>
                  </select>
                </div>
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
                  {editingSection ? 'Save Changes' : 'Create Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-neutral-950 border border-red-800/40 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span className="text-red-400">⚠️</span> Confirm Delete
            </h2>
            <p className="text-xs text-white/70 leading-relaxed">
              Are you sure you want to delete Browse Section{' '}
              <strong className="text-white font-mono">&quot;{deleteTarget.title}&quot;</strong>?
              This will remove this shelf from the public discovery page.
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
                {isDeleting ? 'Deleting...' : 'Delete Section'}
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
        title="Browse Section Artwork"
        recommendedAspect="banner"
      />
    </div>
  );
}
