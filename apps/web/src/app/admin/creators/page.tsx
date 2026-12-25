'use client';

import React, { useState, useEffect } from 'react';
import {
  adminGetCreators,
  adminCreateCreator,
  adminUpdateCreator,
  adminDeleteCreator,
} from '@/services/admin-api';
import { Creator, CreateCreatorDto, UpdateCreatorDto, CreatorRole } from '@muslim-cave/types';
import { AdminArtworkManager } from '@/components/admin/AdminArtworkManager';
import { API_BASE_URL } from '@/services/admin-api';

const AVAILABLE_ROLES: CreatorRole[] = [
  'RECITER',
  'SPEAKER',
  'SCHOLAR',
  'PODCAST_HOST',
  'AUTHOR',
];

export default function AdminCreatorsPage() {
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
  const [editingCreator, setEditingCreator] = useState<Creator | null>(null);
  const [formData, setFormData] = useState<CreateCreatorDto>({
    name: '',
    nameAr: '',
    slug: '',
    bio: '',
    bioAr: '',
    avatarUrl: '',
    roles: ['SPEAKER'],
  });

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<Creator | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadCreators(page, search);
  }, [page]);

  const loadCreators = async (pageNum = 1, searchQuery = '') => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetCreators(pageNum, 20, searchQuery);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setCreators(res.data.items);
      setTotal(res.data.total);
    }
    setIsLoading(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadCreators(1, search);
  };

  const openCreateModal = () => {
    setEditingCreator(null);
    setFormData({
      name: '',
      nameAr: '',
      slug: '',
      bio: '',
      bioAr: '',
      avatarUrl: '',
      roles: ['RECITER'],
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (c: Creator) => {
    setEditingCreator(c);
    setFormData({
      name: c.name,
      nameAr: c.nameAr || '',
      slug: c.slug,
      bio: c.bio || '',
      bioAr: c.bioAr || '',
      avatarUrl: c.avatarUrl || '',
      roles: c.roles || ['SPEAKER'],
    });
    setError(null);
    setIsModalOpen(true);
  };

  const toggleRole = (role: CreatorRole) => {
    if (formData.roles.includes(role)) {
      if (formData.roles.length === 1) return; // Keep at least one role
      setFormData({
        ...formData,
        roles: formData.roles.filter((r) => r !== role),
      });
    } else {
      setFormData({
        ...formData,
        roles: [...formData.roles, role],
      });
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (editingCreator) {
      const res = await adminUpdateCreator(editingCreator.id, formData as UpdateCreatorDto);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Creator "${res.data?.name}" updated successfully.`);
    } else {
      const res = await adminCreateCreator(formData);
      if (res.error) {
        setError(res.error);
        return;
      }
      setSuccessMsg(`Creator "${res.data?.name}" created successfully.`);
    }

    setIsModalOpen(false);
    loadCreators(page, search);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    const res = await adminDeleteCreator(deleteTarget.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Creator "${deleteTarget.name}" deleted successfully.`);
      setDeleteTarget(null);
      loadCreators(page, search);
    }
    setIsDeleting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Creator Profiles
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Manage scholars, reciters, podcasters, and speakers with multi-role tagging.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-3 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90 transition-colors"
        >
          + Add Creator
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

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Search by name, Arabic name, or slug..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 px-3 py-2 bg-neutral-950 border border-white/10 rounded text-xs text-white placeholder-white/40 focus:outline-none focus:border-white/30"
        />
        <button
          type="submit"
          className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white rounded text-xs font-medium"
        >
          Search
        </button>
      </form>

      {/* Creators Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Creator Name</th>
                <th className="px-4 py-3">Arabic Name</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Tracks</th>
                <th className="px-4 py-3">Series</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-white/40">
                    Loading creators...
                  </td>
                </tr>
              ) : creators.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-white/40">
                    No creators found.
                  </td>
                </tr>
              ) : (
                creators.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-medium text-white flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center font-bold text-xs text-white/70">
                        {c.name.slice(0, 1)}
                      </div>
                      <div>
                        <div>{c.name}</div>
                        <div className="text-[10px] font-mono text-white/40">{c.slug}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-white/80 font-arabic text-sm">
                      {c.nameAr || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.roles?.map((r) => (
                          <span
                            key={r}
                            className="inline-block px-1.5 py-0.2 rounded text-[9px] font-mono bg-white/10 text-white/70"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-white/80">
                      {c.itemsCount ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono text-white/80">
                      {c.seriesCount ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        onClick={() => openEditModal(c)}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(c)}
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

      {/* Modal: Create / Edit Creator */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-neutral-950 border border-white/20 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">
                {editingCreator ? 'Edit Creator Profile' : 'Create Creator Profile'}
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
                  Avatar / Reciter Portrait
                </label>
                <div className="flex items-center gap-3 p-3 bg-black border border-white/10 rounded-lg">
                  {formData.avatarUrl ? (
                    <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-brand-green/60 bg-neutral-900 flex-shrink-0">
                      <img
                        src={
                          formData.avatarUrl.startsWith('/api') || formData.avatarUrl.startsWith('/images')
                            ? `${API_BASE_URL}${formData.avatarUrl}`
                            : formData.avatarUrl
                        }
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-full border border-dashed border-white/20 bg-white/5 flex items-center justify-center text-[10px] text-white/40 flex-shrink-0">
                      No photo
                    </div>
                  )}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setIsArtworkManagerOpen(true)}
                      className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                    >
                      {formData.avatarUrl ? 'Change Portrait' : 'Select / Upload Portrait'}
                    </button>
                    {formData.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, avatarUrl: '' })}
                        className="block text-[11px] text-red-400 hover:text-red-300"
                      >
                        Remove Portrait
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
                  Creator Roles (select all that apply)
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {AVAILABLE_ROLES.map((role) => {
                    const isSelected = formData.roles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                          isSelected
                            ? 'bg-white text-black font-semibold'
                            : 'bg-white/10 text-white/60 hover:bg-white/20'
                        }`}
                      >
                        {role} {isSelected ? '✓' : '+'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Biography (English)
                </label>
                <textarea
                  rows={2}
                  value={formData.bio || ''}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Biography (Arabic)
                </label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={formData.bioAr || ''}
                  onChange={(e) => setFormData({ ...formData, bioAr: e.target.value })}
                  className="w-full px-3 py-2 bg-black border border-white/20 rounded text-xs text-white font-arabic"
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
                  {editingCreator ? 'Save Changes' : 'Create Profile'}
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
              Are you sure you want to delete creator{' '}
              <strong className="text-white font-mono">&quot;{deleteTarget.name}&quot;</strong>?
              {deleteTarget.itemsCount && deleteTarget.itemsCount > 0 ? (
                <span className="block mt-2 text-red-300 font-semibold">
                  Warning: This creator has {deleteTarget.itemsCount} audio item(s).
                  The server will reject deletion until tracks are reassigned or removed.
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
                {isDeleting ? 'Deleting...' : 'Delete Creator'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Artwork Manager Dialog */}
      <AdminArtworkManager
        isOpen={isArtworkManagerOpen}
        onClose={() => setIsArtworkManagerOpen(false)}
        value={formData.avatarUrl}
        onChange={(url) => setFormData({ ...formData, avatarUrl: url || '' })}
        title="Creator / Reciter Portrait"
        recommendedAspect="avatar"
      />
    </div>
  );
}
