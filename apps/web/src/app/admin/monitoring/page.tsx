'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  getAdminMonitoringOverview,
  getAdminMonitoringCharts,
  getAdminMonitoringJobs,
  adminPauseProcessing,
  adminResumeProcessing,
  adminToggleEmergencyStop,
  adminToggleAutoProtection,
  adminTriggerStorageCleanup,
  adminCancelJob,
  adminRetryJob,
} from '@/services/admin-monitoring';
import type {
  SystemHealthOverview,
  MonitoringChartData,
  AdminJobSummary,
  LoadProtectionState,
} from '@muslim-cave/types';

export default function AdminMonitoringPage() {
  const [overview, setOverview] = useState<SystemHealthOverview | null>(null);
  const [charts, setCharts] = useState<MonitoringChartData | null>(null);
  const [jobs, setJobs] = useState<AdminJobSummary[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartRange, setChartRange] = useState<'today' | '7d' | '30d'>('7d');
  const [chartTab, setChartTab] = useState<'jobs' | 'queue' | 'resources' | 'minutes' | 'users'>('jobs');
  const [refreshIntervalSeconds, setRefreshIntervalSeconds] = useState<number>(5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Control Action Dialogs
  const [showPauseModal, setShowPauseModal] = useState(false);
  const [pauseReason, setPauseReason] = useState('');
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4500);
  };

  const loadData = useCallback(async () => {
    try {
      const [overviewData, chartData, jobsData] = await Promise.all([
        getAdminMonitoringOverview(),
        getAdminMonitoringCharts(chartRange),
        getAdminMonitoringJobs({
          page,
          limit: 15,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          search: searchQuery || undefined,
        }),
      ]);

      setOverview(overviewData);
      setCharts(chartData);
      setJobs(jobsData.items);
      setTotalJobs(jobsData.total);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch monitoring metrics.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchQuery, chartRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Periodic polling for real-time monitoring (configurable interval)
  useEffect(() => {
    if (refreshIntervalSeconds <= 0) return;
    const interval = setInterval(() => {
      loadData();
    }, refreshIntervalSeconds * 1000);
    return () => clearInterval(interval);
  }, [refreshIntervalSeconds, loadData]);

  // Control Handlers
  const handlePause = async () => {
    setActionLoading(true);
    try {
      await adminPauseProcessing(pauseReason || 'Administrator manually paused processing');
      showToast('Processing queue paused successfully.');
      setShowPauseModal(false);
      setPauseReason('');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to pause queue.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResume = async () => {
    setActionLoading(true);
    try {
      await adminResumeProcessing();
      showToast('Processing queue resumed successfully.');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to resume queue.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEmergencyStopToggle = async () => {
    if (!overview) return;
    const isCurrentlyStopped = overview.liveQueue.isEmergencyStopped;
    setActionLoading(true);
    try {
      await adminToggleEmergencyStop(!isCurrentlyStopped, 'Admin triggered emergency stop');
      showToast(!isCurrentlyStopped ? 'EMERGENCY STOP ACTIVATED!' : 'Emergency stop deactivated.');
      setShowEmergencyModal(false);
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to toggle emergency stop.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCleanupSweep = async () => {
    setActionLoading(true);
    try {
      const res = await adminTriggerStorageCleanup();
      showToast(`Storage cleanup complete: freed ${res.spaceFreedMb} MB (${res.rawUploadsCleaned} raw files purged).`);
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to trigger storage cleanup.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleJobCancel = async (jobId: string) => {
    if (!confirm(`Cancel job ${jobId}?`)) return;
    try {
      await adminCancelJob(jobId);
      showToast(`Job ${jobId} cancelled.`);
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel job.', 'error');
    }
  };

  const handleJobRetry = async (jobId: string) => {
    try {
      await adminRetryJob(jobId);
      showToast(`Job ${jobId} re-queued for processing.`);
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to retry job.', 'error');
    }
  };

  // Helper Badges
  const getProtectionBadge = (state: LoadProtectionState) => {
    switch (state) {
      case 'NORMAL':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-green/20 text-brand-green border border-brand-green/30">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse" />
            NORMAL LOAD
          </span>
        );
      case 'HIGH_LOAD':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse" />
            HIGH LOAD (ADMISSION CLOSED)
          </span>
        );
      case 'PROTECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
            PROTECTED (PAUSED)
          </span>
        );
      case 'RECOVERING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-spin" />
            RECOVERING (HOLD)
          </span>
        );
    }
  };

  const getWorkerStatusBadge = (health: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE') => {
    switch (health) {
      case 'HEALTHY':
        return <span className="text-brand-green font-mono text-xs font-bold">🟢 WORKER ONLINE</span>;
      case 'DEGRADED':
        return <span className="text-yellow-400 font-mono text-xs font-bold">🟡 WORKER DEGRADED</span>;
      case 'UNAVAILABLE':
        return <span className="text-red-400 font-mono text-xs font-bold">🔴 WORKER OFFLINE</span>;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-xl border text-sm font-medium transition-all ${
            toastMessage.type === 'success'
              ? 'bg-neutral-900 border-brand-green text-brand-green'
              : 'bg-neutral-900 border-red-500 text-red-400'
          }`}
        >
          {toastMessage.text}
        </div>
      )}

      {/* Top Header & Global Controls */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-5 rounded-xl border border-white/10 bg-neutral-950">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              ⚡ Smart Load Protection &amp; Monitoring
            </h1>
            {overview && getProtectionBadge(overview.liveQueue.protectionState)}
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-neutral-900 border border-white/10 text-brand-green">
              🟢 DB: PostgreSQL 16
            </span>
          </div>
          <p className="text-xs text-white/50 mt-1">
            Real-time server telemetry, container resource protection, bounded waiting queue, and user metrics.
          </p>
        </div>

        {/* Global Control Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Configurable Auto Refresh Selector */}
          <div className="flex items-center gap-1.5 bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1 text-xs">
            <span className="text-white/40">Auto-refresh:</span>
            <select
              value={refreshIntervalSeconds}
              onChange={(e) => setRefreshIntervalSeconds(Number(e.target.value))}
              className="bg-transparent text-white font-mono focus:outline-none cursor-pointer"
            >
              <option value={0} className="bg-neutral-900">Off</option>
              <option value={3} className="bg-neutral-900">3s</option>
              <option value={5} className="bg-neutral-900">5s</option>
              <option value={10} className="bg-neutral-900">10s</option>
              <option value={30} className="bg-neutral-900">30s</option>
            </select>
          </div>

          {/* Trigger Storage Cleanup */}
          <button
            onClick={handleCleanupSweep}
            disabled={actionLoading}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-white/10 bg-neutral-900 hover:bg-neutral-800 text-white/80 transition-colors"
          >
            🧹 Storage Sweep
          </button>

          {/* Pause / Resume Button */}
          {overview?.liveQueue.isManuallyPaused ? (
            <button
              onClick={handleResume}
              disabled={actionLoading}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border border-brand-green/40 bg-brand-green/20 text-brand-green hover:bg-brand-green/30 transition-colors"
            >
              ▶ Resume Processing
            </button>
          ) : (
            <button
              onClick={() => setShowPauseModal(true)}
              disabled={actionLoading}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border border-yellow-500/40 bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 transition-colors"
            >
              ⏸ Pause Processing
            </button>
          )}

          {/* Emergency Stop Button */}
          <button
            onClick={() => setShowEmergencyModal(true)}
            disabled={actionLoading}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
              overview?.liveQueue.isEmergencyStopped
                ? 'bg-red-600 text-white border-red-500 animate-pulse'
                : 'bg-red-950/40 border-red-500/40 text-red-400 hover:bg-red-900/50'
            }`}
          >
            🚨 {overview?.liveQueue.isEmergencyStopped ? 'EMERGENCY ACTIVE' : 'Emergency Stop'}
          </button>
        </div>
      </div>

      {/* Emergency Active Alert Banner */}
      {overview?.liveQueue.isEmergencyStopped && (
        <div className="p-4 rounded-xl border border-red-500/50 bg-red-950/60 text-red-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🚨</span>
            <div>
              <p className="font-bold text-sm">EMERGENCY STOP IS ENGAGED</p>
              <p className="text-xs text-red-300">
                All worker processing is halted and all new music removal submissions are rejected immediately.
              </p>
            </div>
          </div>
          <button
            onClick={handleEmergencyStopToggle}
            className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold"
          >
            Deactivate Emergency Stop
          </button>
        </div>
      )}

      {/* Section 1: Server Hardware & Queue Capacity */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Live Bounded Queue */}
          <div className="p-5 rounded-xl border border-white/10 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-white/50 mb-2">
                <span className="font-mono uppercase tracking-wider">Live Queue</span>
                {getWorkerStatusBadge(overview.liveQueue.workerHealth)}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {overview.liveQueue.waitingJobs}
                </span>
                <span className="text-xs text-white/40">
                  / {overview.liveQueue.maxQueueCapacity} max waiting slots
                </span>
              </div>

              {/* Waiting Queue Visual Meter */}
              <div className="w-full bg-neutral-800 rounded-full h-2 mt-3 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    overview.liveQueue.queueUtilizationPercentage >= 100
                      ? 'bg-red-500'
                      : overview.liveQueue.queueUtilizationPercentage > 60
                      ? 'bg-yellow-500'
                      : 'bg-brand-green'
                  }`}
                  style={{ width: `${overview.liveQueue.queueUtilizationPercentage}%` }}
                />
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
              <span className="text-white/60">Worker Concurrency:</span>
              <span className="font-mono font-bold text-white">
                {overview.liveQueue.activeProcessingJobs} / {overview.liveQueue.maxConcurrency} active
              </span>
            </div>
          </div>

          {/* Card 2: Container RAM & CPU */}
          <div className="p-5 rounded-xl border border-white/10 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-white/50 mb-2">
                <span className="font-mono uppercase tracking-wider">Container RAM &amp; CPU</span>
                <span className="text-[10px] font-mono text-white/40">
                  {overview.serverResources.isContainerCgroups ? 'CGROUP' : 'HOST OS'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {overview.serverResources.ramUsagePercentage.toFixed(1)}%
                </span>
                <span className="text-xs text-white/40">
                  RAM ({Math.round(overview.serverResources.ramUsedMb)} / {Math.round(overview.serverResources.ramTotalMb)} MB)
                </span>
              </div>

              {/* Dual Meters */}
              <div className="space-y-1.5 mt-3">
                <div className="flex items-center justify-between text-[11px] text-white/60">
                  <span>CPU Usage</span>
                  <span className="font-mono">{overview.serverResources.cpuUsagePercentage.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-neutral-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      overview.serverResources.cpuUsagePercentage > 85 ? 'bg-red-500' : 'bg-brand-green'
                    }`}
                    style={{ width: `${Math.min(100, overview.serverResources.cpuUsagePercentage)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
              <span className="text-white/60">Available RAM:</span>
              <span className="font-mono font-bold text-brand-green">
                {Math.max(0, Math.round(overview.serverResources.ramTotalMb - overview.serverResources.ramUsedMb))} MB
              </span>
            </div>
          </div>

          {/* Card 3: Storage & Disk Safeguards */}
          <div className="p-5 rounded-xl border border-white/10 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-white/50 mb-2">
                <span className="font-mono uppercase tracking-wider">Disk Storage</span>
                <span className="text-[10px] font-mono text-brand-green">fs.statfs</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {(overview.serverResources.diskAvailableMb / 1024).toFixed(1)}
                </span>
                <span className="text-xs text-white/40">GB Available</span>
              </div>

              <div className="space-y-1.5 mt-3">
                <div className="flex items-center justify-between text-[11px] text-white/60">
                  <span>Disk Utilization</span>
                  <span className="font-mono">{overview.serverResources.diskUsagePercentage.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-neutral-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="h-full bg-brand-green transition-all"
                    style={{ width: `${Math.min(100, overview.serverResources.diskUsagePercentage)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
              <span className="text-white/60">Scratch Temp Files:</span>
              <span className="font-mono font-bold text-white">
                {Math.round(overview.serverResources.processingStorageMb || 0)} MB
              </span>
            </div>
          </div>

          {/* Card 4: Success Rate & Health */}
          <div className="p-5 rounded-xl border border-white/10 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-white/50 mb-2">
                <span className="font-mono uppercase tracking-wider">Quality &amp; Uptime</span>
                <span className="text-xs text-brand-green font-bold">
                  {overview.processingStats.successRatePercentage}% success
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {overview.processingStats.todayCompleted}
                </span>
                <span className="text-xs text-white/40">jobs completed today</span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3 pt-2 text-xs">
                <div className="bg-neutral-950/60 p-2 rounded border border-white/5">
                  <span className="text-[10px] text-white/40 block">Avg Duration</span>
                  <span className="font-mono font-bold text-white">
                    {overview.processingStats.averageProcessingDurationSeconds}s
                  </span>
                </div>
                <div className="bg-neutral-950/60 p-2 rounded border border-white/5">
                  <span className="text-[10px] text-white/40 block">Avg Queue Wait</span>
                  <span className="font-mono font-bold text-white">
                    {overview.processingStats.averageQueueWaitSeconds}s
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
              <span className="text-white/60">Failed Today:</span>
              <span className="font-mono font-bold text-red-400">
                {overview.processingStats.todayFailed}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Detailed User Analytics */}
      {overview && (
        <div className="p-5 rounded-xl border border-white/10 bg-neutral-950 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                👥 User Analytics
              </h2>
              <p className="text-xs text-white/50">Verified Telegram user engagement and privacy-conscious audience tracking.</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20">
              PRIVACY COMPLIANT
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Total Users</span>
              <span className="text-xl font-bold text-white">{overview.platformUsers.totalRegisteredTelegram}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Verified Telegram</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">New Today</span>
              <span className="text-xl font-bold text-brand-green">+{overview.platformUsers.newRegistrationsToday}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Since 00:00 UTC</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">New This Month</span>
              <span className="text-xl font-bold text-white">+{overview.platformUsers.newRegistrationsThisMonth}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Current month</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Daily Active (DAU)</span>
              <span className="text-xl font-bold text-brand-green">{overview.platformUsers.dailyActiveUsers}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Active past 24h</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Monthly Active (MAU)</span>
              <span className="text-xl font-bold text-white">{overview.platformUsers.monthlyActiveUsers}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Active past 30d</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Music Removal Users</span>
              <span className="text-xl font-bold text-yellow-400">{overview.platformUsers.musicRemovalUsers}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Completed jobs</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Est. Guest Visitors</span>
              <span className="text-xl font-bold text-white">~{overview.platformUsers.estimatedDailyVisitors}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Quran/Radio guests</span>
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Complete Processing Analytics */}
      {overview && (
        <div className="p-5 rounded-xl border border-white/10 bg-neutral-950 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                ⚙️ Processing Analytics
              </h2>
              <p className="text-xs text-white/50">Comprehensive execution metrics for AI vocal separation and worker throughput.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">All-Time Submitted</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.totalSubmitted}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Jobs received</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Submitted Today</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.todaySubmitted}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Today submissions</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Successful Jobs</span>
              <span className="text-xl font-bold text-brand-green">{overview.processingStats.totalCompleted}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">{overview.processingStats.successRatePercentage}% success rate</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Failed Jobs</span>
              <span className="text-xl font-bold text-red-400">{overview.processingStats.totalFailed}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Errors encountered</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Cancelled Jobs</span>
              <span className="text-xl font-bold text-white/60">{overview.processingStats.totalCancelled}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">User or admin</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Currently Processing</span>
              <span className="text-xl font-bold text-yellow-400">{overview.processingStats.currentlyProcessing}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Inference active</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Waiting Jobs</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.currentlyQueued}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">In bounded queue</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Rejected Submissions</span>
              <span className="text-xl font-bold text-white/60">{overview.processingStats.rejectedCapacity}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Capacity full / 503</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Total Audio Minutes</span>
              <span className="text-xl font-bold text-brand-green">{overview.processingStats.totalAudioMinutesProcessed}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Mins separated</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Today Audio Minutes</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.todayAudioMinutes}</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Minutes today</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Avg Inference Time</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.averageProcessingDurationSeconds}s</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Per track</span>
            </div>

            <div className="p-3 rounded-lg bg-neutral-900/60 border border-white/5">
              <span className="text-white/40 text-[10px] block uppercase font-mono">Avg Queue Wait</span>
              <span className="text-xl font-bold text-white">{overview.processingStats.averageQueueWaitSeconds}s</span>
              <span className="text-[10px] text-white/30 block mt-0.5">Before claim</span>
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Visualized Telemetry & Charts */}
      <div className="p-5 rounded-xl border border-white/10 bg-neutral-950 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          {/* Chart View Tabs */}
          <div className="flex flex-wrap items-center gap-1 bg-neutral-900 p-1 rounded-lg border border-white/10 text-xs">
            <button
              onClick={() => setChartTab('jobs')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                chartTab === 'jobs' ? 'bg-brand-green text-black font-bold' : 'text-white/60 hover:text-white'
              }`}
            >
              📈 Jobs &amp; Outcomes
            </button>
            <button
              onClick={() => setChartTab('queue')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                chartTab === 'queue' ? 'bg-brand-green text-black font-bold' : 'text-white/60 hover:text-white'
              }`}
            >
              ⏱ Queue Backlog
            </button>
            <button
              onClick={() => setChartTab('resources')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                chartTab === 'resources' ? 'bg-brand-green text-black font-bold' : 'text-white/60 hover:text-white'
              }`}
            >
              💻 CPU &amp; RAM
            </button>
            <button
              onClick={() => setChartTab('minutes')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                chartTab === 'minutes' ? 'bg-brand-green text-black font-bold' : 'text-white/60 hover:text-white'
              }`}
            >
              🎵 Audio Minutes
            </button>
            <button
              onClick={() => setChartTab('users')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                chartTab === 'users' ? 'bg-brand-green text-black font-bold' : 'text-white/60 hover:text-white'
              }`}
            >
              👥 User Growth
            </button>
          </div>

          {/* Time Range Filter */}
          <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-lg border border-white/10">
            {(['today', '7d', '30d'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setChartRange(r)}
                className={`px-3 py-1 text-xs font-mono rounded ${
                  chartRange === r ? 'bg-brand-green/20 text-brand-green font-bold' : 'text-white/60 hover:text-white'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Chart View Content */}
        {charts ? (
          <div>
            {/* View 1: Jobs & Outcomes */}
            {chartTab === 'jobs' && (
              <div className="space-y-2 pt-2">
                <div className="h-44 flex items-end gap-1.5 bg-neutral-900/40 p-3 rounded-lg border border-white/5 overflow-x-auto">
                  {charts.jobsOverTime.length > 0 ? (
                    charts.jobsOverTime.map((pt, idx) => {
                      const maxVal = Math.max(1, ...charts.jobsOverTime.map((p) => p.submitted));
                      const heightPct = Math.min(100, Math.round((pt.submitted / maxVal) * 100));
                      const completedPct = pt.submitted > 0 ? Math.round((pt.completed / pt.submitted) * 100) : 0;

                      return (
                        <div key={idx} className="flex-1 min-w-[28px] flex flex-col items-center h-full justify-end group relative">
                          <div className="absolute -top-14 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                            <div className="bg-neutral-800 text-white text-[10px] p-2 rounded shadow-lg border border-white/10 whitespace-nowrap font-mono">
                              <p className="font-bold">{pt.timestamp}</p>
                              <p className="text-brand-green">Completed: {pt.completed}</p>
                              <p className="text-yellow-400">Submitted: {pt.submitted}</p>
                              {pt.failed > 0 && <p className="text-red-400">Failed: {pt.failed}</p>}
                            </div>
                            <div className="w-2 h-2 bg-neutral-800 rotate-45 -mt-1 border-r border-b border-white/10" />
                          </div>

                          <div
                            className="w-full bg-neutral-800 rounded-t overflow-hidden relative"
                            style={{ height: `${Math.max(8, heightPct)}%` }}
                          >
                            <div
                              className="w-full bg-brand-green/70 absolute bottom-0"
                              style={{ height: `${completedPct}%` }}
                            />
                            {pt.failed > 0 && (
                              <div
                                className="w-full bg-red-500 absolute top-0"
                                style={{ height: `${Math.min(100, Math.round((pt.failed / pt.submitted) * 100))}%` }}
                              />
                            )}
                          </div>
                          <span className="text-[9px] font-mono text-white/40 mt-1 truncate max-w-full">
                            {pt.timestamp.split(' ')[1] || pt.timestamp}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/40">
                      No job metrics recorded for this timeframe.
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-4 text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-brand-green" /> Completed</span>
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-neutral-700" /> Submitted</span>
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-red-500" /> Failed</span>
                </div>
              </div>
            )}

            {/* View 2: Queue History */}
            {chartTab === 'queue' && (
              <div className="space-y-2 pt-2">
                <div className="h-44 flex items-end gap-1.5 bg-neutral-900/40 p-3 rounded-lg border border-white/5 overflow-x-auto">
                  {charts.queueSizeOverTime.length > 0 ? (
                    charts.queueSizeOverTime.map((pt, idx) => {
                      const maxQueue = Math.max(3, ...charts.queueSizeOverTime.map((p) => p.queueSize));
                      const heightPct = Math.min(100, Math.round((pt.queueSize / maxQueue) * 100));

                      return (
                        <div key={idx} className="flex-1 min-w-[28px] flex flex-col items-center h-full justify-end group relative">
                          <div className="absolute -top-12 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                            <div className="bg-neutral-800 text-white text-[10px] p-2 rounded shadow-lg border border-white/10 whitespace-nowrap font-mono">
                              <p className="font-bold">{pt.timestamp}</p>
                              <p className="text-yellow-400">Queue: {pt.queueSize} jobs</p>
                            </div>
                            <div className="w-2 h-2 bg-neutral-800 rotate-45 -mt-1 border-r border-b border-white/10" />
                          </div>

                          <div
                            className="w-full bg-yellow-500/80 rounded-t"
                            style={{ height: `${Math.max(6, heightPct)}%` }}
                          />
                          <span className="text-[9px] font-mono text-white/40 mt-1 truncate max-w-full">
                            {pt.timestamp.split(' ')[1] || pt.timestamp}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/40">
                      No queue history available for this timeframe.
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-yellow-500" /> Waiting Queue Backlog</span>
                </div>
              </div>
            )}

            {/* View 3: CPU & RAM Utilization */}
            {chartTab === 'resources' && (
              <div className="space-y-2 pt-2">
                <div className="h-44 flex items-end gap-2 bg-neutral-900/40 p-3 rounded-lg border border-white/5 overflow-x-auto">
                  {charts.resourceUsageOverTime.length > 0 ? (
                    charts.resourceUsageOverTime.map((pt, idx) => (
                      <div key={idx} className="flex-1 min-w-[36px] flex flex-col items-center h-full justify-end group relative">
                        <div className="absolute -top-12 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                          <div className="bg-neutral-800 text-white text-[10px] p-2 rounded shadow-lg border border-white/10 whitespace-nowrap font-mono">
                            <p>CPU: {pt.cpu}% | RAM: {pt.ram}%</p>
                          </div>
                          <div className="w-2 h-2 bg-neutral-800 rotate-45 -mt-1 border-r border-b border-white/10" />
                        </div>

                        <div className="w-full flex items-end justify-center gap-1 h-full">
                          <div
                            className="w-1/2 bg-blue-500/80 rounded-t"
                            style={{ height: `${Math.max(4, pt.cpu)}%` }}
                          />
                          <div
                            className="w-1/2 bg-purple-500/80 rounded-t"
                            style={{ height: `${Math.max(4, pt.ram)}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-white/40 mt-1 truncate max-w-full">
                          {pt.timestamp}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/40">
                      Resource telemetry loading...
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-4 text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-blue-500" /> CPU Usage %</span>
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-purple-500" /> RAM Usage %</span>
                </div>
              </div>
            )}

            {/* View 4: Audio Minutes */}
            {chartTab === 'minutes' && (
              <div className="space-y-2 pt-2">
                <div className="h-44 flex items-end gap-2 bg-neutral-900/40 p-3 rounded-lg border border-white/5 overflow-x-auto">
                  {charts.dailyProcessingMinutes.length > 0 ? (
                    charts.dailyProcessingMinutes.map((pt, idx) => {
                      const maxMinutes = Math.max(10, ...charts.dailyProcessingMinutes.map((p) => p.minutes));
                      const heightPct = Math.min(100, Math.round((pt.minutes / maxMinutes) * 100));

                      return (
                        <div key={idx} className="flex-1 min-w-[32px] flex flex-col items-center h-full justify-end group relative">
                          <div className="absolute -top-12 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                            <div className="bg-neutral-800 text-white text-[10px] p-2 rounded shadow-lg border border-white/10 whitespace-nowrap font-mono">
                              <p className="font-bold">{pt.date}</p>
                              <p className="text-brand-green">{pt.minutes} minutes</p>
                            </div>
                            <div className="w-2 h-2 bg-neutral-800 rotate-45 -mt-1 border-r border-b border-white/10" />
                          </div>

                          <div
                            className="w-full bg-brand-green/80 rounded-t"
                            style={{ height: `${Math.max(6, heightPct)}%` }}
                          />
                          <span className="text-[9px] font-mono text-white/40 mt-1 truncate max-w-full">
                            {pt.date.split('-').slice(1).join('/')}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/40">
                      No processed audio minutes recorded in this period.
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-brand-green" /> Total Audio Minutes Separated</span>
                </div>
              </div>
            )}

            {/* View 5: User Growth */}
            {chartTab === 'users' && (
              <div className="space-y-2 pt-2">
                <div className="h-44 flex items-end gap-2 bg-neutral-900/40 p-3 rounded-lg border border-white/5 overflow-x-auto">
                  {charts.userGrowth.length > 0 ? (
                    charts.userGrowth.map((pt, idx) => {
                      const maxUsers = Math.max(5, ...charts.userGrowth.map((p) => p.totalUsers));
                      const heightPct = Math.min(100, Math.round((pt.totalUsers / maxUsers) * 100));

                      return (
                        <div key={idx} className="flex-1 min-w-[32px] flex flex-col items-center h-full justify-end group relative">
                          <div className="absolute -top-12 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                            <div className="bg-neutral-800 text-white text-[10px] p-2 rounded shadow-lg border border-white/10 whitespace-nowrap font-mono">
                              <p className="font-bold">{pt.date}</p>
                              <p className="text-white">Total: {pt.totalUsers}</p>
                              <p className="text-brand-green">New: +{pt.newUsers}</p>
                            </div>
                            <div className="w-2 h-2 bg-neutral-800 rotate-45 -mt-1 border-r border-b border-white/10" />
                          </div>

                          <div
                            className="w-full bg-emerald-500/80 rounded-t"
                            style={{ height: `${Math.max(6, heightPct)}%` }}
                          />
                          <span className="text-[9px] font-mono text-white/40 mt-1 truncate max-w-full">
                            {pt.date.split('-').slice(1).join('/')}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/40">
                      No user registration data recorded for this timeframe.
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-emerald-500" /> Verified Telegram Users</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="h-32 flex items-center justify-center text-xs text-white/40">
            Loading telemetry metrics...
          </div>
        )}
      </div>

      {/* Section 5: Recent Jobs Inspection Table */}
      <div className="p-5 rounded-xl border border-white/10 bg-neutral-950 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Separation Queue Jobs</h2>
            <p className="text-xs text-white/50">Inspection of queued, running, and recent separation jobs.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-white/10 text-xs text-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="QUEUED">Queued</option>
              <option value="PROCESSING">Processing</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            {/* Search Input */}
            <input
              type="text"
              placeholder="Filter by title, ID, user..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-white/10 text-xs text-white placeholder-white/30 focus:outline-none focus:border-brand-green flex-1 sm:w-56"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-900 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="p-3">Job ID &amp; Source</th>
                <th className="p-3">User</th>
                <th className="p-3">Track / File</th>
                <th className="p-3">Status</th>
                <th className="p-3">Queue Wait</th>
                <th className="p-3">Inference Duration</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {jobs.length > 0 ? (
                jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-3 font-mono">
                      <span className="text-white font-bold block">{job.id.substring(0, 14)}...</span>
                      <span className="text-[10px] text-white/40">{job.sourceType}</span>
                    </td>
                    <td className="p-3">
                      <span className="text-white font-medium block">{job.userIdentifier}</span>
                      {job.userId && <span className="text-[10px] text-white/40 font-mono">{job.userId.substring(0, 10)}</span>}
                    </td>
                    <td className="p-3">
                      <span className="text-white max-w-[200px] truncate block" title={job.originalFilename || ''}>
                        {job.originalFilename || 'Audio Track'}
                      </span>
                      {job.originalDurationSeconds && (
                        <span className="text-[10px] text-white/40 font-mono">
                          {Math.round(job.originalDurationSeconds)}s
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold w-fit ${
                            job.status === 'COMPLETED'
                              ? 'bg-brand-green/20 text-brand-green'
                              : job.status === 'PROCESSING'
                              ? 'bg-yellow-500/20 text-yellow-400 animate-pulse'
                              : job.status === 'QUEUED'
                              ? 'bg-blue-500/20 text-blue-400'
                              : job.status === 'FAILED'
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-neutral-800 text-white/40'
                          }`}
                        >
                          {job.status}
                        </span>
                        {job.status === 'PROCESSING' && (
                          <div className="w-24 bg-neutral-800 rounded-full h-1 overflow-hidden">
                            <div
                              className="bg-brand-green h-full transition-all"
                              style={{ width: `${job.progressPercent || 0}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="p-3 font-mono text-white/60">
                      {job.queueWaitSeconds !== undefined && job.queueWaitSeconds !== null ? `${job.queueWaitSeconds}s` : '—'}
                    </td>
                    <td className="p-3 font-mono text-white/60">
                      {job.processingDurationSeconds !== undefined ? `${job.processingDurationSeconds}s` : '—'}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(job.status === 'QUEUED' || job.status === 'PROCESSING') && (
                          <button
                            onClick={() => handleJobCancel(job.id)}
                            className="px-2 py-1 text-[10px] text-red-400 hover:text-red-300 hover:bg-red-950/40 rounded transition-colors"
                          >
                            Cancel
                          </button>
                        )}
                        {(job.status === 'FAILED' || job.status === 'CANCELLED') && (
                          <button
                            onClick={() => handleJobRetry(job.id)}
                            className="px-2 py-1 text-[10px] text-brand-green hover:underline transition-colors"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-white/40">
                    No jobs match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-white/50 pt-2">
          <span>
            Showing {jobs.length > 0 ? (page - 1) * 15 + 1 : 0} to{' '}
            {Math.min(totalJobs, page * 15)} of {totalJobs} jobs
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="px-2.5 py-1 rounded bg-neutral-900 border border-white/10 disabled:opacity-30"
            >
              Previous
            </button>
            <span className="px-2 font-mono">{page}</span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={jobs.length < 15}
              className="px-2.5 py-1 rounded bg-neutral-900 border border-white/10 disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Pause Confirmation Modal */}
      {showPauseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-neutral-900 border border-yellow-500/40 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-yellow-400 flex items-center gap-2">
              ⏸ Pause Processing Queue?
            </h3>
            <p className="text-xs text-white/70">
              Active processing jobs will finish normally, but no new jobs will be admitted into the waiting queue until processing is resumed.
            </p>
            <div>
              <label className="text-xs text-white/60 block mb-1">Reason for audit log (optional):</label>
              <input
                type="text"
                placeholder="e.g. Scheduled host maintenance"
                value={pauseReason}
                onChange={(e) => setPauseReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-green"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowPauseModal(false)}
                className="px-4 py-2 text-xs rounded-lg border border-white/10 hover:bg-neutral-800 text-white/70"
              >
                Cancel
              </button>
              <button
                onClick={handlePause}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-yellow-500 hover:bg-yellow-400 text-black"
              >
                Confirm Pause
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Stop Modal */}
      {showEmergencyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-neutral-950 border border-red-500 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-red-500 flex items-center gap-2">
              🚨 Emergency Stop Confirmation
            </h3>
            <p className="text-xs text-white/80">
              {overview?.liveQueue.isEmergencyStopped
                ? 'Are you sure you want to deactivate the emergency stop and restore normal processing capability?'
                : 'CRITICAL: Activating Emergency Stop immediately halts all worker processing and blocks all new incoming audio separation requests!'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowEmergencyModal(false)}
                className="px-4 py-2 text-xs rounded-lg border border-white/10 hover:bg-neutral-800 text-white/70"
              >
                Cancel
              </button>
              <button
                onClick={handleEmergencyStopToggle}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-500 text-white"
              >
                {overview?.liveQueue.isEmergencyStopped ? 'Deactivate Emergency Stop' : 'ACTIVATE EMERGENCY STOP'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
