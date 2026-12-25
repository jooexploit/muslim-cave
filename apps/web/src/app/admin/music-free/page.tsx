'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminMusicFreeStats,
  getAdminMusicFreeJobs,
  retryAdminMusicFreeJob,
  deleteAdminMusicFreeAsset,
  getAdminMusicFreeInvites,
  createAdminMusicFreeInvite,
  updateAdminMusicFreeInvite,
  deleteAdminMusicFreeInvite,
  AdminMusicFreeInviteCode,
  AdminMusicFreeStats,
} from '@/services/admin-music-free';
import type { MusicFreeJob } from '@muslim-cave/types';

export default function AdminMusicFreePage() {
  const [stats, setStats] = useState<AdminMusicFreeStats | null>(null);
  const [jobs, setJobs] = useState<MusicFreeJob[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [invites, setInvites] = useState<AdminMusicFreeInviteCode[]>([]);
  const [newInviteLabel, setNewInviteLabel] = useState('');
  const [newInviteCode, setNewInviteCode] = useState('');
  const [createdInvite, setCreatedInvite] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, jobsData, inviteData] = await Promise.all([
        getAdminMusicFreeStats(),
        getAdminMusicFreeJobs({
          page,
          limit: 20,
          status: statusFilter || undefined,
          sourceType: sourceFilter || undefined,
        }),
        getAdminMusicFreeInvites(),
      ]);
      setStats(statsData);
      setJobs(jobsData.items);
      setTotalJobs(jobsData.total);
      setInvites(inviteData);
    } catch (err: any) {
      setError(err.message || 'Failed to load music-free operational data.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, sourceFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRetry = async (jobId: string) => {
    try {
      await retryAdminMusicFreeJob(jobId);
      setActionMessage(`Job ${jobId} successfully requeued for separation.`);
      setTimeout(() => setActionMessage(null), 4000);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to retry job.');
    }
  };

  const handleCreateInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const result = await createAdminMusicFreeInvite({ code: newInviteCode || undefined, label: newInviteLabel || undefined });
      setCreatedInvite(result.code);
      setNewInviteCode('');
      setNewInviteLabel('');
      setActionMessage('Invite created. Copy the code now; it is only shown once.');
      loadData();
    } catch (err: any) { alert(err.message || 'Failed to create invite.'); }
  };

  const handleToggleInvite = async (invite: AdminMusicFreeInviteCode) => {
    try {
      await updateAdminMusicFreeInvite(invite.id, { isActive: !invite.isActive });
      loadData();
    } catch (err: any) { alert(err.message || 'Failed to update invite.'); }
  };

  const handleRemoveInvite = async (invite: AdminMusicFreeInviteCode) => {
    if (!confirm(`Delete invite ${invite.codePrefix}?`)) return;
    try { await deleteAdminMusicFreeInvite(invite.id); loadData(); }
    catch (err: any) { alert(err.message || 'Failed to delete invite.'); }
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!confirm('Are you sure you want to delete this vocal asset? The audio file will be permanently unlinked from storage.')) {
      return;
    }
    try {
      await deleteAdminMusicFreeAsset(assetId);
      setActionMessage(`Asset ${assetId} deleted.`);
      setTimeout(() => setActionMessage(null), 4000);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete asset.');
    }
  };

  const formatBytes = (bytesStr: string) => {
    const bytes = Number(bytesStr);
    if (!bytes || isNaN(bytes)) return '0 B';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1000) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-brand-green/20 text-brand-green border border-brand-green/30">COMPLETED</span>;
      case 'PROCESSING':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">PROCESSING</span>;
      case 'QUEUED':
      case 'VALIDATING':
      case 'VALIDATING_OUTPUT':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">{status}</span>;
      case 'FAILED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">FAILED</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-neutral-700 text-neutral-300">CANCELLED</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-neutral-800 text-neutral-400">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>🎙️</span>
            <span>Music-Free AI Vocal Engine Operations</span>
          </h1>
          <p className="text-xs text-white/60 mt-1">
            Super Admin dashboard for inspecting background separation queues, retrying failed inference jobs, and managing disk cache storage.
          </p>
        </div>

        <button
          onClick={() => loadData()}
          disabled={loading}
          className="px-3 py-1.5 rounded text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center gap-2 self-start sm:self-auto"
        >
          <span className={loading ? 'animate-spin' : ''}>🔄</span>
          <span>Refresh Queue</span>
        </button>
      </div>

      {actionMessage && (
        <div className="p-3 bg-brand-green/20 border border-brand-green/40 text-brand-green text-xs rounded-lg animate-fade-in font-medium">
          {actionMessage}
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-950/40 border border-red-800 text-red-200 text-xs rounded-lg">
          {error}
        </div>
      )}

      <section className="bg-neutral-900 border border-white/10 rounded-lg p-4 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white">Music Free invite codes</h2>
          <p className="text-xs text-white/50 mt-1">Each code can be redeemed by one Telegram user only.</p>
        </div>
        <form onSubmit={handleCreateInvite} className="flex flex-col md:flex-row gap-2">
          <input value={newInviteCode} onChange={(e) => setNewInviteCode(e.target.value)} placeholder="Custom code (optional)" className="flex-1 bg-black border border-white/20 rounded px-3 py-2 text-xs text-white" />
          <input value={newInviteLabel} onChange={(e) => setNewInviteLabel(e.target.value)} placeholder="Label (optional)" className="flex-1 bg-black border border-white/20 rounded px-3 py-2 text-xs text-white" />
          <button className="px-3 py-2 rounded bg-brand-green text-black text-xs font-bold">Create invite</button>
        </form>
        {createdInvite && <div className="rounded bg-brand-green/10 border border-brand-green/30 px-3 py-2 text-xs text-brand-green font-mono">New code: {createdInvite}</div>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs"><thead className="text-white/50 border-b border-white/10"><tr><th className="py-2">Code</th><th>Label</th><th>Status</th><th>Redeemed</th><th className="text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-white/5">{invites.map((invite) => <tr key={invite.id}><td className="py-2 font-mono text-white">{invite.codePrefix}…</td><td className="text-white/70">{invite.label || '—'}</td><td className={invite.isActive ? 'text-brand-green' : 'text-white/40'}>{invite.isActive ? 'Active' : 'Disabled'}</td><td className="text-white/60">{invite.redeemedAt ? new Date(invite.redeemedAt).toLocaleString() : 'Unused'}</td><td className="text-right space-x-2"><button onClick={() => handleToggleInvite(invite)} className="text-blue-300 hover:text-white">{invite.isActive ? 'Disable' : 'Enable'}</button><button onClick={() => handleRemoveInvite(invite)} className="text-red-300 hover:text-white">Delete</button></td></tr>)}</tbody>
          </table>
        </div>
      </section>

      {/* 1. Operational Stats Grid */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Queued</span>
            <span className="text-lg font-bold text-yellow-400 mt-0.5 block">{stats.queuedCount}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Processing</span>
            <span className="text-lg font-bold text-blue-400 mt-0.5 block">{stats.processingCount}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Completed</span>
            <span className="text-lg font-bold text-brand-green mt-0.5 block">{stats.completedCount}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Failed</span>
            <span className="text-lg font-bold text-red-400 mt-0.5 block">{stats.failedCount}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Cache Disk</span>
            <span className="text-lg font-bold text-white mt-0.5 block">{formatBytes(stats.totalAssetSizeBytes)}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Active Workers</span>
            <span className="text-lg font-bold text-emerald-400 mt-0.5 block">{stats.activeWorkersCount}</span>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-lg p-3">
            <span className="text-[10px] uppercase font-bold text-white/50 block">Avg Duration</span>
            <span className="text-lg font-bold text-white mt-0.5 block">{stats.avgProcessingSeconds}s</span>
          </div>
        </div>
      )}

      {/* 2. Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-neutral-900/60 p-3 rounded-lg border border-white/10">
        <div className="flex items-center gap-2">
          <label className="text-xs text-white/60">Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-black border border-white/20 rounded px-2.5 py-1 text-xs text-white focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="QUEUED">Queued</option>
            <option value="PROCESSING">Processing</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-white/60">Source:</label>
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="bg-black border border-white/20 rounded px-2.5 py-1 text-xs text-white focus:outline-none"
          >
            <option value="">All Sources</option>
            <option value="CATALOG_ITEM">Catalog Item</option>
            <option value="DIRECT_UPLOAD">Direct Upload</option>
          </select>
        </div>

        <span className="text-xs text-white/40 ml-auto font-mono">
          Total: {totalJobs} jobs
        </span>
      </div>

      {/* 3. Jobs Table */}
      <div className="border border-white/10 rounded-lg overflow-hidden bg-neutral-950">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-900 text-white/70 uppercase font-mono border-b border-white/10 text-[11px]">
              <tr>
                <th className="px-4 py-3">Job ID & Queued</th>
                <th className="px-4 py-3">Source & File</th>
                <th className="px-4 py-3">Model Preset</th>
                <th className="px-4 py-3">Status & Progress</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {jobs.length > 0 ? (
                jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* Job ID */}
                    <td className="px-4 py-3 font-mono">
                      <div className="text-white font-medium truncate max-w-[140px]">{job.id}</div>
                      <div className="text-[10px] text-white/40">
                        {new Date(job.queuedAt).toLocaleDateString()} {new Date(job.queuedAt).toLocaleTimeString()}
                      </div>
                    </td>

                    {/* Source */}
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white max-w-[200px] truncate">
                        {job.resultAsset?.sourceTitle || job.originalFilename || 'Catalog Audio'}
                      </div>
                      <div className="text-[10px] text-white/50 flex items-center gap-1.5 mt-0.5">
                        <span className="uppercase font-mono">{job.sourceType}</span>
                        <span>•</span>
                        <span>{job.permissionScope}</span>
                      </div>
                    </td>

                    {/* Model */}
                    <td className="px-4 py-3 font-mono text-[11px] text-white/80">
                      {job.modelPreset}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(job.status)}
                        {job.status === 'PROCESSING' && (
                          <span className="text-[10px] font-mono text-white/70">
                            {job.progressPercent}%
                          </span>
                        )}
                      </div>
                      {job.errorMessage && (
                        <div className="text-[10px] text-red-400 mt-1 truncate max-w-[220px]" title={job.errorMessage}>
                          {job.errorMessage}
                        </div>
                      )}
                    </td>

                    {/* Duration / Size */}
                    <td className="px-4 py-3 font-mono text-[11px] text-white/70">
                      {job.resultAsset?.durationSeconds ? (
                        <div>
                          {Math.floor(job.resultAsset.durationSeconds / 60)}:{String(Math.round(job.resultAsset.durationSeconds % 60)).padStart(2, '0')}
                          <span className="text-[10px] text-white/40 block">
                            {formatBytes(job.resultAsset.fileSizeBytes)}
                          </span>
                        </div>
                      ) : (
                        '--:--'
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right space-x-2">
                      {(job.status === 'FAILED' || job.status === 'CANCELLED') && (
                        <button
                          onClick={() => handleRetry(job.id)}
                          className="px-2 py-1 rounded bg-brand-green/20 hover:bg-brand-green/30 text-brand-green text-[11px] font-bold border border-brand-green/40 transition-colors"
                        >
                          Retry
                        </button>
                      )}

                      {job.resultAssetId && (
                        <button
                          onClick={() => handleDeleteAsset(job.resultAssetId!)}
                          className="px-2 py-1 rounded bg-red-950/40 hover:bg-red-900/60 text-red-300 text-[11px] font-bold border border-red-800/40 transition-colors"
                          title="Delete vocal audio file to free disk space"
                        >
                          Delete Output
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-white/50 text-xs">
                    {loading ? 'Loading jobs...' : 'No separation jobs found for current filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalJobs > 20 && (
        <div className="flex items-center justify-between text-xs text-white/60 pt-2">
          <span>Page {page} of {Math.ceil(totalJobs / 20)}</span>
          <div className="space-x-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-3 py-1 bg-white/5 hover:bg-white/10 rounded disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(page + 1)}
              disabled={page >= Math.ceil(totalJobs / 20)}
              className="px-3 py-1 bg-white/5 hover:bg-white/10 rounded disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
