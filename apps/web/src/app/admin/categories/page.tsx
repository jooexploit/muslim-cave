'use client';

import React, { useState, useEffect } from 'react';
import {
  adminGetCategories,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
} from '@/services/admin-api';
import { Category, CreateCategoryDto, UpdateCategoryDto } from '@muslim-cave/types';
import { AdminArtworkManager } from '@/components/admin/AdminArtworkManager';
import { API_BASE_URL } from '@/services/admin-api';

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isArtworkManagerOpen, setIsArtworkManagerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState<CreateCategoryDto>({
    name: '',
    nameAr: '',
    slug: '',
    description: '',
    descriptionAr: '',
    icon: 'folder',
    coverImageUrl: null,
    displayOrder: 0,
    isVisible: true,
    isActive: true,
  });

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetCategories(true);
    if (res.error) {
      setError(res.error);
    } else {
      setCategories(res.data || []);
    }
    setIsLoading(false);
  };

  const openCreateModal = () => {
    setEditingCategory(null);
    setFormData({
      name: '',
      nameAr: '',
      slug: '',
      description: '',
      descriptionAr: '',
      icon: 'folder',
      coverImageUrl: null,
      displayOrder: categories.length + 1,
      isVisible: true,
      isActive: true,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name,
      nameAr: cat.nameAr || '',
      slug: cat.slug,
      description: cat.description || '',
      descriptionAr: cat.descriptionAr || '',
      icon: cat.icon || 'folder',
      coverImageUrl: cat.coverImageUrl || null,
      displayOrder: cat.displayOrder,
      isVisible: cat.isVisible,
      isActive: cat.isActive,
      parentId: cat.parentId || undefined,
      layoutType: cat.layoutType,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (editingCategory) {
      const res = await adminUpdateCategory(editingCategory.id, formData as UpdateCategoryDto);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Category "${res.data?.name}" updated successfully.`);
    } else {
      const res = await adminCreateCategory(formData);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Category "${res.data?.name}" created successfully.`);
    }

    setIsModalOpen(false);
    loadCategories();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    const res = await adminDeleteCategory(deleteTarget.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Category "${deleteTarget.name}" deleted successfully.`);
      setDeleteTarget(null);
      loadCategories();
    }
    setIsDeleting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Category Management
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Configure dynamic audio taxonomy, display order, and bilingual metadata.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-3 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90 transition-colors"
        >
          + Add Category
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

      {/* Categories Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Arabic Name</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Tracks</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-white/40">
                    Loading categories...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-white/40">
                    No categories configured.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-mono text-white/50">
                      {cat.displayOrder}
                    </td>
                    <td className="px-4 py-3 font-medium text-white flex items-center gap-2.5">
                      {cat.coverImageUrl ? (
                        <div className="w-8 h-8 rounded overflow-hidden border border-white/20 bg-black flex-shrink-0">
                          <img
                            src={
                              cat.coverImageUrl.startsWith('/api') || cat.coverImageUrl.startsWith('/images')
                                ? `${API_BASE_URL}${cat.coverImageUrl}`
                                : cat.coverImageUrl
                            }
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <span className="text-sm">{cat.icon || '📁'}</span>
                      )}
                      <span>{cat.name}</span>
                    </td>
                    <td className="px-4 py-3 text-white/80 font-arabic text-sm">
                      {cat.nameAr || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-white/50 text-[11px]">
                      {cat.slug}
                    </td>
                    <td className="px-4 py-3 font-mono text-white/80">
                      {cat.audioItemsCount ?? 0}
                    </td>
                    <td className="px-4 py-3 space-x-1">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          cat.isVisible
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                            : 'bg-white/10 text-white/50'
                        }`}
                      >
                        {cat.isVisible ? 'Visible' : 'Hidden'}
                      </span>
                      {cat.isArchived && (
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-red-950/60 text-red-300 border border-red-800/40">
                          Archived
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        onClick={() => openEditModal(cat)}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(cat)}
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

      {/* Modal: Create / Edit Category */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">
                {editingCategory ? 'Edit Category' : 'Create Category'}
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
                  Cover Artwork / Category Image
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
                        onClick={() => setFormData({ ...formData, coverImageUrl: null })}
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
                    English Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Arabic Name
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formData.nameAr || ''}
                    onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-sm text-white font-arabic"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Slug (URL Identifier)
                  </label>
                  <input
                    type="text"
                    placeholder="auto-generated from name"
                    value={formData.slug || ''}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formData.displayOrder ?? 0}
                    onChange={(e) =>
                      setFormData({ ...formData, displayOrder: parseInt(e.target.value, 10) || 0 })
                    }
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Parent Category
                  </label>
                  <select
                    value={formData.parentId || ''}
                    onChange={(e) => setFormData({ ...formData, parentId: e.target.value || undefined })}
                    className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="">None (Top-Level)</option>
                    {categories
                      .filter((c) => c.id !== editingCategory?.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Visibility
                  </label>
                  <select
                    value={formData.isVisible ? 'true' : 'false'}
                    onChange={(e) => setFormData({ ...formData, isVisible: e.target.value === 'true' })}
                    className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="true">Visible</option>
                    <option value="false">Hidden</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Active State
                  </label>
                  <select
                    value={formData.isActive ? 'true' : 'false'}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.value === 'true' })}
                    className="w-full px-2 py-2 bg-black border border-white/20 rounded text-xs text-white"
                  >
                    <option value="true">Active</option>
                    <option value="false">Disabled</option>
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
                  {editingCategory ? 'Save Changes' : 'Create Category'}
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
              Are you sure you want to delete category{' '}
              <strong className="text-white font-mono">&quot;{deleteTarget.name}&quot;</strong>?
              {deleteTarget.audioItemsCount && deleteTarget.audioItemsCount > 0 ? (
                <span className="block mt-2 text-red-300 font-semibold">
                  Warning: This category contains {deleteTarget.audioItemsCount} audio item(s).
                  The server will reject deletion until items are reassigned or removed.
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
                {isDeleting ? 'Deleting...' : 'Delete Category'}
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
        onChange={(url) => setFormData({ ...formData, coverImageUrl: url })}
        title="Category Cover Artwork"
        recommendedAspect="square"
      />
    </div>
  );
}
