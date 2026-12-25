'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { adminGetStats } from '@/services/admin-api';
import { AdminDashboardStats } from '@muslim-cave/types';

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetStats();
    if (res.error) {
      setError(res.error);
    } else {
      setStats(res.data);
    }
    setIsLoading(false);
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Dashboard Overview
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Real-time catalog metrics and administrative operations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadStats}
            disabled={isLoading}
            className="px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 rounded border border-white/10 text-white/80 transition-colors"
          >
            Refresh Metrics
          </button>
          <Link
            href="/admin/audio-items?action=new"
            className="px-3 py-1.5 text-xs bg-white text-black font-semibold rounded hover:bg-white/90 transition-colors"
          >
            + New Audio Item
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs">
          {error}
        </div>
      )}

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-neutral-950 border border-white/10 rounded-lg space-y-1">
          <div className="text-xs text-white/50 uppercase font-mono tracking-wider">
            Total Tracks
          </div>
          <div className="text-3xl font-bold font-mono text-white">
            {isLoading ? '...' : stats?.totalTracks ?? 0}
          </div>
          <div className="text-[11px] text-white/40">
            {stats?.publishedTracks ?? 0} published · {stats?.draftTracks ?? 0} drafts
          </div>
        </div>

        <div className="p-4 bg-neutral-950 border border-white/10 rounded-lg space-y-1">
          <div className="text-xs text-white/50 uppercase font-mono tracking-wider">
            Review Queue
          </div>
          <div className="text-3xl font-bold font-mono text-amber-300">
            {isLoading ? '...' : stats?.reviewTracks ?? 0}
          </div>
          <div className="text-[11px] text-white/40">Tracks awaiting approval</div>
        </div>

        <div className="p-4 bg-neutral-950 border border-white/10 rounded-lg space-y-1">
          <div className="text-xs text-white/50 uppercase font-mono tracking-wider">
            Total Creators
          </div>
          <div className="text-3xl font-bold font-mono text-white">
            {isLoading ? '...' : stats?.totalCreators ?? 0}
          </div>
          <div className="text-[11px] text-white/40">Reciters, speakers & authors</div>
        </div>

        <div className="p-4 bg-neutral-950 border border-white/10 rounded-lg space-y-1">
          <div className="text-xs text-white/50 uppercase font-mono tracking-wider">
            Audio Series
          </div>
          <div className="text-3xl font-bold font-mono text-white">
            {isLoading ? '...' : stats?.totalSeries ?? 0}
          </div>
          <div className="text-[11px] text-white/40">Structured playlists & albums</div>
        </div>
      </div>

      {/* Shortcuts */}
      <div className="p-5 bg-neutral-950 border border-white/10 rounded-lg space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-white/70">
          Management Shortcuts
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <Link
            href="/admin/audio-items"
            className="p-3 bg-white/5 hover:bg-white/10 rounded border border-white/5 flex flex-col gap-1 transition-colors"
          >
            <span className="font-semibold text-white">Manage Audio Library</span>
            <span className="text-white/40">Edit metadata, rights & stream URLs</span>
          </Link>
          <Link
            href="/admin/categories"
            className="p-3 bg-white/5 hover:bg-white/10 rounded border border-white/5 flex flex-col gap-1 transition-colors"
          >
            <span className="font-semibold text-white">Taxonomy & Categories</span>
            <span className="text-white/40">Organize hierarchy & order</span>
          </Link>
          <Link
            href="/admin/creators"
            className="p-3 bg-white/5 hover:bg-white/10 rounded border border-white/5 flex flex-col gap-1 transition-colors"
          >
            <span className="font-semibold text-white">Creator Profiles</span>
            <span className="text-white/40">Biographies, avatars & roles</span>
          </Link>
          <Link
            href="/admin/validation"
            className="p-3 bg-white/5 hover:bg-white/10 rounded border border-white/5 flex flex-col gap-1 transition-colors"
          >
            <span className="font-semibold text-white">Ingestion & Validation</span>
            <span className="text-white/40">Upload files & probe external URLs</span>
          </Link>
        </div>
      </div>

      {/* Recent Tracks Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden space-y-0">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">
            Recently Ingested Content
          </h2>
          <Link
            href="/admin/audio-items"
            className="text-xs text-white/60 hover:text-white"
          >
            View All Tracks →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Creator</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Rights</th>
                <th className="px-4 py-3">Technical</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-white/40">
                    Loading recent tracks...
                  </td>
                </tr>
              ) : !stats?.recentTracks?.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-white/40">
                    No audio items found in catalog.
                  </td>
                </tr>
              ) : (
                stats.recentTracks.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-medium text-white max-w-[200px] truncate">
                      {item.title}
                      {item.titleAr && (
                        <div className="text-[10px] text-white/40 font-arabic truncate">
                          {item.titleAr}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-white/70">
                      {item.category?.name || 'Uncategorized'}
                    </td>
                    <td className="px-4 py-3 text-white/70">
                      {item.creator?.name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono ${
                          item.status === 'PUBLISHED'
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                            : item.status === 'READY_FOR_REVIEW'
                            ? 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
                            : item.status === 'ARCHIVED'
                            ? 'bg-red-950/60 text-red-300 border border-red-800/40'
                            : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          item.audioSource?.rightsStatus === 'VERIFIED_PERMITTED'
                            ? 'text-emerald-400'
                            : 'text-white/40'
                        }`}
                      >
                        {item.audioSource?.rightsStatus || 'NO_SOURCE'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          item.audioSource?.technicalStatus === 'HEALTHY'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {item.audioSource?.technicalStatus || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/audio-items?edit=${item.id}`}
                        className="text-white/70 hover:text-white underline underline-offset-2"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
