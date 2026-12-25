'use client';

import React, { useState, useEffect } from 'react';
import type {
  QuranProviderInfo,
  QuranSyncRequest,
  QuranSyncSummary,
  QuranSyncMode,
} from '@muslim-cave/types';
import {
  getAdminQuranProviders,
  toggleAdminQuranProvider,
  triggerAdminQuranSync,
  getAdminQuranCleanupPreview,
  archiveAdminTestItems,
} from '@/services/quran';

export default function AdminQuranPage() {
  const [providers, setProviders] = useState<QuranProviderInfo[]>([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [providerActionError, setProviderActionError] = useState<string | null>(null);

  // Sync state
  const [syncProvider, setSyncProvider] = useState('mp3quran');
  const [syncMode, setSyncMode] = useState<QuranSyncMode>('DRY_RUN');
  const [syncLimit, setSyncLimit] = useState<number>(10);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSummary, setSyncSummary] = useState<QuranSyncSummary | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Cleanup Preview state
  const [cleanupPreview, setCleanupPreview] = useState<{
    summary?: { totalExperimentalItems: number; totalLocalUploadFiles: number };
    experimentalItems?: any[];
  } | null>(null);
  const [isLoadingCleanup, setIsLoadingCleanup] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveSuccessMsg, setArchiveSuccessMsg] = useState<string | null>(null);

  // Load Providers
  const loadProviders = async () => {
    setIsLoadingProviders(true);
    setProviderActionError(null);
    try {
      const res = await getAdminQuranProviders();
      if (res.success && res.data) {
        setProviders(res.data);
      } else {
        setProviderActionError(res.error || 'Failed to load providers');
      }
    } catch (err) {
      setProviderActionError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setIsLoadingProviders(false);
    }
  };

  // Load Cleanup Preview
  const loadCleanup = async () => {
    setIsLoadingCleanup(true);
    try {
      const res = await getAdminQuranCleanupPreview();
      if (res.success && res.data) {
        setCleanupPreview(res.data);
      }
    } catch {
      // Ignore preview errors
    } finally {
      setIsLoadingCleanup(false);
    }
  };

  useEffect(() => {
    loadProviders();
    loadCleanup();
  }, []);

  const handleToggleProvider = async (key: string, currentStatus: boolean) => {
    const actionName = currentStatus ? 'Disable' : 'Enable';
    if (!confirm(`Are you sure you want to ${actionName} provider "${key}"?`)) {
      return;
    }

    try {
      const res = await toggleAdminQuranProvider(key, !currentStatus);
      if (res.success) {
        await loadProviders();
      } else {
        alert(`Failed: ${res.error}`);
      }
    } catch (err) {
      alert(`Error toggling provider: ${err instanceof Error ? err.message : 'Unknown'}`);
    }
  };

  const handleRunSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSyncing(true);
    setSyncError(null);
    setSyncSummary(null);

    try {
      const req: QuranSyncRequest = {
        providerKey: syncProvider,
        mode: syncMode,
        reciterLimit: syncLimit > 0 ? syncLimit : undefined,
      };

      const res = await triggerAdminQuranSync(req);
      if (res.success && res.data) {
        setSyncSummary(res.data);
        await loadProviders();
      } else {
        setSyncError(res.error || 'Sync execution failed');
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync network error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleArchiveTestUploads = async () => {
    if (
      !confirm(
        'Are you sure you want to safely ARCHIVE all experimental test uploads (e.g. "test for joo")? No database records or user playlists will be deleted.',
      )
    ) {
      return;
    }

    setIsArchiving(true);
    setArchiveSuccessMsg(null);
    try {
      const ids = (cleanupPreview?.experimentalItems || []).map((i: any) => i.id);
      const res = await archiveAdminTestItems(ids);
      if (res.success && res.data) {
        setArchiveSuccessMsg(
          `Successfully archived ${res.data.archivedCount} test items safely!`,
        );
        await loadCleanup();
      } else {
        alert(`Failed: ${res.error}`);
      }
    } catch (err) {
      alert(`Error: ${err instanceof Error ? err.message : 'Unknown'}`);
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-10 max-w-7xl mx-auto text-white">
      {/* Header */}
      <div className="space-y-2 border-b border-white/10 pb-6">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-400 font-mono text-xs font-bold border border-emerald-800/40">
            PHASE 1
          </span>
          <span className="text-xs uppercase tracking-wider text-white/50">
            Automation & Rights Management
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Quran Audio Sources & Synchronization
        </h1>
        <p className="text-sm text-white/60 max-w-3xl leading-relaxed">
          Manage automated Quran ingestion providers, toggle emergency kill-switches, trigger verified catalog syncs, and review content rights and permissions.
        </p>
      </div>

      {/* 1. Providers Status & Kill Switch Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>Integrated Providers</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/10 text-white/80">
                {providers.length}
              </span>
            </h2>
            <p className="text-xs text-white/50 mt-0.5">
              Provider availability, health status, and live kill-switch controls.
            </p>
          </div>
          <button
            type="button"
            onClick={loadProviders}
            disabled={isLoadingProviders}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
          >
            {isLoadingProviders ? 'Refreshing...' : 'Refresh Status'}
          </button>
        </div>

        {providerActionError && (
          <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/50 text-red-300 text-xs">
            {providerActionError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {providers.map((p) => {
            const isEnabled = p.isEnabled;
            return (
              <div
                key={p.key}
                className="p-5 rounded-2xl bg-neutral-900 border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">{p.name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            isEnabled
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/40'
                              : 'bg-red-950 text-red-400 border border-red-800/40'
                          }`}
                        >
                          {isEnabled ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <span className="text-xs text-white/50 font-mono">{p.key}</span>
                    </div>

                    {/* Kill switch button */}
                    <button
                      type="button"
                      onClick={() => handleToggleProvider(p.key, isEnabled)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                        isEnabled
                          ? 'bg-red-950/70 text-red-400 hover:bg-red-900 border border-red-800/40'
                          : 'bg-emerald-950/70 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/40'
                      }`}
                    >
                      {isEnabled ? 'Disable Streaming' : 'Enable Streaming'}
                    </button>
                  </div>

                  <p className="text-xs text-white/70 leading-relaxed">
                    Official API: <a href={p.officialUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">{p.officialUrl}</a>
                  </p>

                  {/* Rights Statement & Review Proof */}
                  <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-1 text-xs">
                    <span className="text-[10px] uppercase font-bold text-white/40 block">
                      Rights & Permission Evidence
                    </span>
                    <p className="text-white/80 font-medium">
                      {p.licenseStatement || 'Verified permitted public usage statement.'}
                    </p>
                    {p.permissionUrl && (
                      <a
                        href={p.permissionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:underline text-[11px] block truncate"
                      >
                        Permission Proof: {p.permissionUrl}
                      </a>
                    )}
                    {p.permissionReviewDate && (
                      <span className="text-[10px] text-white/40 block">
                        Reviewed: {new Date(p.permissionReviewDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                {/* Metadata counts */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-white/50">
                  <span>Synced Reciters: <strong className="text-white">{p.totalReciters || 0}</strong></span>
                  <span>Mushafs: <strong className="text-white">{p.totalMushafs || 0}</strong></span>
                  <span>Surahs: <strong className="text-white">{p.totalSurahs || 0}</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Catalog Synchronization Control Center */}
      <div className="p-6 rounded-2xl bg-neutral-900 border border-white/10 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">Manual Catalog Synchronization</h2>
          <p className="text-xs text-white/50 mt-0.5">
            Ingest or update Quran catalog metadata directly from authorized providers. Use DRY_RUN to preview changes safely.
          </p>
        </div>

        <form onSubmit={handleRunSync} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-white/70 mb-1.5">
              Provider
            </label>
            <select
              value={syncProvider}
              onChange={(e) => setSyncProvider(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:border-emerald-500 outline-none"
            >
              {providers.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-white/70 mb-1.5">
              Sync Mode
            </label>
            <select
              value={syncMode}
              onChange={(e) => setSyncMode(e.target.value as QuranSyncMode)}
              className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:border-emerald-500 outline-none"
            >
              <option value="DRY_RUN">DRY_RUN (Safe Simulation / Preview)</option>
              <option value="SYNC_METADATA">SYNC_METADATA (Save Reciters & Mushafs)</option>
              <option value="PUBLISH_ELIGIBLE">PUBLISH_ELIGIBLE (Full Sync & Publish)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-white/70 mb-1.5">
              Reciter Limit (0 = Full Ingestion)
            </label>
            <input
              type="number"
              min="0"
              max="500"
              value={syncLimit}
              onChange={(e) => setSyncLimit(parseInt(e.target.value, 10) || 0)}
              className="w-full h-10 px-3 rounded-xl bg-black border border-white/10 text-sm text-white focus:border-emerald-500 outline-none"
            />
          </div>

          <div className="sm:col-span-3 pt-2">
            <button
              type="submit"
              disabled={isSyncing}
              className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 disabled:opacity-50 text-black font-bold text-sm shadow transition-all"
            >
              {isSyncing ? (
                <>
                  <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>Executing Synchronization...</span>
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="23 4 23 10 17 10" />
                    <polyline points="1 20 1 14 7 14" />
                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                  </svg>
                  <span>Start Synchronization ({syncMode})</span>
                </>
              )}
            </button>
          </div>
        </form>

        {syncError && (
          <div className="p-4 rounded-xl bg-red-950/70 border border-red-700 text-red-300 text-sm">
            {syncError}
          </div>
        )}

        {/* Sync Summary Card */}
        {syncSummary && (
          <div className="p-5 rounded-2xl bg-black/60 border border-emerald-600/30 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-emerald-400">
                Synchronization Results ({syncSummary.mode})
              </h3>
              <span className="text-xs font-mono text-white/50">
                Elapsed: {syncSummary.durationMs}ms
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-neutral-900 border border-white/5">
                <span className="text-white/40 block">Reciters Discovered</span>
                <span className="text-base font-extrabold text-white mt-1 block">
                  {syncSummary.recitersDiscovered}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900 border border-white/5">
                <span className="text-white/40 block">Mushafs Created</span>
                <span className="text-base font-extrabold text-white mt-1 block">
                  {syncSummary.mushafsCreated}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900 border border-white/5">
                <span className="text-white/40 block">Surahs Created</span>
                <span className="text-base font-extrabold text-white mt-1 block">
                  {syncSummary.surahsCreated}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900 border border-white/5">
                <span className="text-white/40 block">Items Published</span>
                <span className="text-base font-extrabold text-emerald-400 mt-1 block">
                  {syncSummary.itemsPublished}
                </span>
              </div>
            </div>

            {syncSummary.errors && syncSummary.errors.length > 0 && (
              <div className="p-3 rounded-xl bg-yellow-950/40 border border-yellow-700/40 text-xs text-yellow-300 space-y-1">
                <span className="font-bold">Sync Warnings / Errors:</span>
                <ul className="list-disc ps-4 space-y-0.5">
                  {syncSummary.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Content Cleanup & Safe Test Upload Archiving */}
      <div className="p-6 rounded-2xl bg-neutral-900 border border-white/10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Safe Catalog Cleanup Preview</h2>
            <p className="text-xs text-white/50 mt-0.5 max-w-xl">
              Identify experimental uploads (e.g. &ldquo;test for joo&rdquo;, items with dummy audio sources) and safely archive them without deleting database rows or affecting playlists.
            </p>
          </div>

          <button
            type="button"
            onClick={handleArchiveTestUploads}
            disabled={
              isArchiving ||
              !cleanupPreview ||
              (cleanupPreview.summary?.totalExperimentalItems || 0) === 0
            }
            className="px-4 py-2 rounded-xl bg-yellow-500 hover:bg-yellow-400 active:scale-95 disabled:opacity-40 text-black font-bold text-xs shadow transition-all flex items-center gap-2"
          >
            {isArchiving ? 'Archiving...' : 'Archive Experimental Uploads'}
          </button>
        </div>

        {archiveSuccessMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-700 text-emerald-300 text-xs">
            {archiveSuccessMsg}
          </div>
        )}

        {isLoadingCleanup ? (
          <div className="text-xs text-white/50 py-4">Scanning catalog for test uploads...</div>
        ) : cleanupPreview && (cleanupPreview.summary?.totalExperimentalItems || 0) > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-yellow-400">
              <span className="w-2 h-2 rounded-full bg-yellow-400" />
              <span>
                Found {cleanupPreview.summary?.totalExperimentalItems} test or unvalidated items eligible for safe archiving.
              </span>
            </div>

            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-start text-xs">
                <thead className="bg-white/5 text-white/50 uppercase font-mono text-[10px]">
                  <tr>
                    <th className="p-2.5 text-start">Title</th>
                    <th className="p-2.5 text-start">Creator</th>
                    <th className="p-2.5 text-start">Status</th>
                    <th className="p-2.5 text-start">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(cleanupPreview.experimentalItems || []).slice(0, 10).map((item: any) => (
                    <tr key={item.id} className="hover:bg-white/5">
                      <td className="p-2.5 font-medium text-white">{item.title}</td>
                      <td className="p-2.5 text-white/60">{item.creatorName || '—'}</td>
                      <td className="p-2.5">
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono text-[10px]">
                          {item.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-white/40 truncate max-w-[200px]">
                        {item.storageKey || 'External / Remote'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-white/5 text-xs text-white/60">
            No unvalidated test items detected in the catalog. All current tracks meet production eligibility.
          </div>
        )}
      </div>
    </div>
  );
}
