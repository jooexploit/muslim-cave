'use client';

import React, { useState, useEffect } from 'react';
import type {
  AdminRadioStation,
  CreateRadioStationDto,
  UpdateRadioStationDto,
  TestRadioSourceResult,
  RadioStationType,
  RadioStreamProtocol,
  StreamingPermissionStatus,
  Category,
} from '@muslim-cave/types';
import {
  adminGetRadioStations,
  adminCreateRadioStation,
  adminUpdateRadioStation,
  adminPublishRadioStation,
  adminUnpublishRadioStation,
  adminArchiveRadioStation,
  adminDeleteRadioStation,
  adminTestStationSource,
  adminTestStationSourceUrl,
  adminGetCategories,
} from '@/services/admin-api';
import { RadioArtwork } from '@/components/artwork/RadioArtwork';

export default function AdminRadioStationsPage() {
  const [stations, setStations] = useState<AdminRadioStation[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [permissionFilter, setPermissionFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');

  // Testing stream state
  const [testingStationId, setTestingStationId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    stationId: string;
    result: TestRadioSourceResult;
  } | null>(null);

  // Create / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStation, setEditingStation] = useState<AdminRadioStation | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalTestLoading, setModalTestLoading] = useState(false);
  const [modalTestResult, setModalTestResult] = useState<TestRadioSourceResult | null>(null);

  // Form State
  const [formData, setFormData] = useState<CreateRadioStationDto>({
    name: '',
    nameAr: '',
    slug: '',
    description: '',
    descriptionAr: '',
    countryCode: 'EG',
    countryName: 'Egypt',
    countryNameAr: 'مصر',
    city: 'Cairo',
    cityAr: 'القاهرة',
    broadcasterName: '',
    stationType: 'QURAN',
    streamUrl: '',
    streamProtocol: 'HLS',
    mimeType: 'application/vnd.apple.mpegurl',
    fallbackStreamUrls: [],
    officialPageUrl: '',
    publicAttribution: '',
    publicAttributionAr: '',
    coverImageUrl: '',
    displayOrder: 1,
    isFeatured: false,
    categoryId: undefined,
    streamingPermissionStatus: 'PENDING',
    streamingPermissionEvidence: '',
    sourceProvider: 'OFFICIAL_BROADCASTER',
    sourceReferenceUrl: '',
    isActive: true,
    isVisible: true,
  });
  const [fallbackUrlsRaw, setFallbackUrlsRaw] = useState('');

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<AdminRadioStation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [stationsRes, catsRes] = await Promise.all([
        adminGetRadioStations(),
        adminGetCategories(true),
      ]);

      if (stationsRes.error) {
        setError(stationsRes.error);
      } else {
        setStations(stationsRes.data || []);
      }

      if (catsRes.data) {
        setCategories(catsRes.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load radio stations');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickTest = async (station: AdminRadioStation) => {
    setTestingStationId(station.id);
    setTestResult(null);
    try {
      const res = await adminTestStationSource(station.id);
      if (res.data) {
        setTestResult({ stationId: station.id, result: res.data });
      } else if (res.error) {
        setError(`Test failed: ${res.error}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error testing stream');
    } finally {
      setTestingStationId(null);
    }
  };

  const handleTestModalUrl = async () => {
    if (!formData.streamUrl) {
      setError('Enter a stream URL to test');
      return;
    }
    setModalTestLoading(true);
    setModalTestResult(null);
    try {
      const res = await adminTestStationSourceUrl(formData.streamUrl);
      if (res.data) {
        setModalTestResult(res.data);
        if (res.data.streamProtocol && res.data.streamProtocol !== formData.streamProtocol) {
          setFormData((prev) => ({ ...prev, streamProtocol: res.data!.streamProtocol }));
        }
        if (res.data.contentType && !formData.mimeType) {
          setFormData((prev) => ({ ...prev, mimeType: res.data!.contentType }));
        }
      } else if (res.error) {
        setError(`URL test failed: ${res.error}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setModalTestLoading(false);
    }
  };

  const handlePublish = async (station: AdminRadioStation) => {
    if (station.streamingPermissionStatus !== 'APPROVED') {
      setError(
        `Cannot publish station "${station.name}": Streaming permission is ${station.streamingPermissionStatus}. Stations can only be published when permission is explicitly APPROVED.`,
      );
      return;
    }
    setError(null);
    setSuccessMsg(null);
    const res = await adminPublishRadioStation(station.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Published station "${station.name}"`);
      await loadData();
    }
  };

  const handleUnpublish = async (station: AdminRadioStation) => {
    setError(null);
    setSuccessMsg(null);
    const res = await adminUnpublishRadioStation(station.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Unpublished station "${station.name}"`);
      await loadData();
    }
  };

  const handleArchive = async (station: AdminRadioStation) => {
    setError(null);
    setSuccessMsg(null);
    const res = await adminArchiveRadioStation(station.id);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMsg(`Archived station "${station.name}"`);
      await loadData();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res = await adminDeleteRadioStation(deleteTarget.id);
      if (res.error) {
        setError(res.error);
      } else {
        setSuccessMsg(`Deleted station "${deleteTarget.name}"`);
        setDeleteTarget(null);
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setIsDeleting(false);
    }
  };

  const openCreateModal = () => {
    setEditingStation(null);
    const radioCat = categories.find((c) => c.slug === 'islamic-radio');
    setFormData({
      name: '',
      nameAr: '',
      slug: '',
      description: '',
      descriptionAr: '',
      countryCode: 'EG',
      countryName: 'Egypt',
      countryNameAr: 'مصر',
      city: 'Cairo',
      cityAr: 'القاهرة',
      broadcasterName: '',
      stationType: 'QURAN',
      streamUrl: '',
      streamProtocol: 'HLS',
      mimeType: 'application/vnd.apple.mpegurl',
      fallbackStreamUrls: [],
      officialPageUrl: '',
      publicAttribution: '',
      publicAttributionAr: '',
      coverImageUrl: '',
      displayOrder: stations.length + 1,
      isFeatured: false,
      categoryId: radioCat?.id,
      streamingPermissionStatus: 'PENDING',
      streamingPermissionEvidence: '',
      sourceProvider: 'OFFICIAL_BROADCASTER',
      sourceReferenceUrl: '',
      isActive: true,
      isVisible: true,
    });
    setFallbackUrlsRaw('');
    setModalTestResult(null);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (st: AdminRadioStation) => {
    setEditingStation(st);
    setFormData({
      name: st.name,
      nameAr: st.nameAr || '',
      slug: st.slug,
      description: st.description || '',
      descriptionAr: st.descriptionAr || '',
      countryCode: st.countryCode,
      countryName: st.countryName || '',
      countryNameAr: st.countryNameAr || '',
      city: st.city || '',
      cityAr: st.cityAr || '',
      broadcasterName: st.broadcasterName,
      stationType: st.stationType,
      streamUrl: st.streamUrl,
      streamProtocol: st.streamProtocol,
      mimeType: st.mimeType || '',
      fallbackStreamUrls: st.fallbackStreamUrls || [],
      officialPageUrl: st.officialPageUrl || '',
      publicAttribution: st.publicAttribution || '',
      publicAttributionAr: st.publicAttributionAr || '',
      coverImageUrl: st.coverImageUrl || '',
      displayOrder: st.displayOrder,
      isFeatured: st.isFeatured,
      categoryId: st.categoryId || undefined,
      streamingPermissionStatus: st.streamingPermissionStatus,
      streamingPermissionEvidence: st.streamingPermissionEvidence || '',
      sourceProvider: st.sourceProvider || 'OFFICIAL_BROADCASTER',
      sourceReferenceUrl: st.sourceReferenceUrl || '',
      isActive: st.isActive,
      isVisible: st.isVisible,
    });
    setFallbackUrlsRaw((st.fallbackStreamUrls || []).join('\n'));
    setModalTestResult(null);
    setError(null);
    setIsModalOpen(true);
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    const fallbacks = fallbackUrlsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const payload: CreateRadioStationDto = {
      ...formData,
      fallbackStreamUrls: fallbacks,
    };

    try {
      if (editingStation) {
        const updatePayload: UpdateRadioStationDto = {
          ...payload,
        };
        const res = await adminUpdateRadioStation(editingStation.id, updatePayload);
        if (res.error) {
          setError(res.error);
        } else {
          setSuccessMsg(`Updated radio station "${res.data?.name}"`);
          setIsModalOpen(false);
          await loadData();
        }
      } else {
        const res = await adminCreateRadioStation(payload);
        if (res.error) {
          setError(res.error);
        } else {
          setSuccessMsg(`Created radio station "${res.data?.name}"`);
          setIsModalOpen(false);
          await loadData();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered station list
  const filteredStations = stations.filter((st) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = st.name.toLowerCase().includes(q);
      const matchAr = st.nameAr?.includes(q);
      const matchBroadcaster = st.broadcasterName.toLowerCase().includes(q);
      if (!matchName && !matchAr && !matchBroadcaster) return false;
    }
    if (statusFilter !== 'ALL' && st.status !== statusFilter) return false;
    if (permissionFilter !== 'ALL' && st.streamingPermissionStatus !== permissionFilter)
      return false;
    if (countryFilter !== 'ALL' && st.countryCode !== countryFilter) return false;
    return true;
  });

  const uniqueCountries = Array.from(new Set(stations.map((s) => s.countryCode)));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-neutral-900 text-brand-green text-[10px] font-mono uppercase tracking-wider mb-2 border border-brand-green/20">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
            Continuous Broadcasts
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Islamic Live Radio</h1>
          <p className="text-xs text-white/60 mt-1 max-w-2xl leading-relaxed">
            Manage verified Islamic radio stations broadcasting 24/7 live continuous audio. Only
            dedicated Islamic stations with explicitly approved streaming permissions can be
            published.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-green text-black font-bold text-xs uppercase tracking-wider hover:bg-white transition-all shadow-md active:scale-95 flex-shrink-0"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Add Radio Station
        </button>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-950/40 border border-red-500/40 text-red-300 text-xs flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-400 hover:text-white font-bold"
          >
            ✕
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-950/40 border border-brand-green/40 text-emerald-300 text-xs flex items-center justify-between gap-3">
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-brand-green hover:text-white font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-neutral-950 p-3.5 rounded-xl border border-white/10">
        <div>
          <label className="block text-[11px] font-mono text-white/50 mb-1">Search</label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Station or broadcaster..."
            className="w-full h-9 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white placeholder-white/30 focus:border-brand-green outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-mono text-white/50 mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full h-9 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-white/50 mb-1">Permission</label>
          <select
            value={permissionFilter}
            onChange={(e) => setPermissionFilter(e.target.value)}
            className="w-full h-9 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
          >
            <option value="ALL">All Permissions</option>
            <option value="APPROVED">Approved Only</option>
            <option value="PENDING">Pending Review</option>
            <option value="DENIED">Denied</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-white/50 mb-1">Country</label>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="w-full h-9 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
          >
            <option value="ALL">All Countries</option>
            {uniqueCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stations Table */}
      <div className="bg-neutral-950 border border-white/10 rounded-xl overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-white/40 font-mono text-xs">
            Loading radio stations...
          </div>
        ) : filteredStations.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-white/60 text-sm">No radio stations match your query.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="text-xs text-brand-green font-semibold hover:underline"
            >
              Add a new station →
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-neutral-900/60 font-mono text-[11px] text-white/50 uppercase tracking-wider">
                  <th className="py-3 px-4">Station</th>
                  <th className="py-3 px-4">Country & Broadcaster</th>
                  <th className="py-3 px-4">Stream & Protocol</th>
                  <th className="py-3 px-4">Permission</th>
                  <th className="py-3 px-4">Technical Health</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredStations.map((station) => {
                  const isTesting = testingStationId === station.id;
                  const stationTest = testResult?.stationId === station.id ? testResult.result : null;

                  return (
                    <tr
                      key={station.id}
                      className="hover:bg-white/[0.02] transition-colors group"
                    >
                      {/* Station Info */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 relative">
                            <RadioArtwork
                              station={station}
                              size="sm"
                              aspectRatio="square"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-sm truncate">
                                {station.name}
                              </span>
                              {station.isFeatured && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-950 text-amber-400 font-mono text-[9px] uppercase border border-amber-800/40">
                                  Featured
                                </span>
                              )}
                            </div>
                            {station.nameAr && (
                              <p dir="rtl" lang="ar" className="text-xs text-white/50 font-arabic truncate">
                                {station.nameAr}
                              </p>
                            )}
                            <span className="text-[10px] text-white/40 font-mono">
                              #{station.displayOrder} • {station.stationType.replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Country & Broadcaster */}
                      <td className="py-3 px-4">
                        <div className="text-white/80 font-medium truncate">
                          {station.broadcasterName}
                        </div>
                        <div className="text-white/40 text-[11px] font-mono mt-0.5">
                          {station.countryName || station.countryCode} {station.city ? `(${station.city})` : ''}
                        </div>
                      </td>

                      {/* Stream & Protocol */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-neutral-900 border border-white/10 text-white font-mono text-[10px] uppercase">
                            {station.streamProtocol}
                          </span>
                        </div>
                        <div className="text-[10px] text-white/40 font-mono truncate max-w-[180px] mt-1" title={station.streamUrl}>
                          {station.streamUrl}
                        </div>
                      </td>

                      {/* Permission */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] uppercase font-bold border ${
                            station.streamingPermissionStatus === 'APPROVED'
                              ? 'bg-emerald-950/60 text-emerald-400 border-emerald-600/40'
                              : station.streamingPermissionStatus === 'PENDING'
                              ? 'bg-amber-950/60 text-amber-400 border-amber-600/40'
                              : 'bg-red-950/60 text-red-400 border-red-600/40'
                          }`}
                        >
                          {station.streamingPermissionStatus}
                        </span>
                      </td>

                      {/* Technical Health */}
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                station.isLive ? 'bg-brand-green animate-pulse' : 'bg-red-500'
                              }`}
                            />
                            <span className="font-mono text-[10px] uppercase text-white/80">
                              {station.isLive ? 'LIVE' : 'OFFLINE'}
                            </span>
                            <span className="text-[10px] text-white/40 font-mono">
                              ({station.technicalStatus})
                            </span>
                          </div>

                          {/* Inline Test Result if available */}
                          {stationTest && (
                            <div className="text-[9.5px] font-mono mt-1 p-1.5 rounded bg-black border border-white/10 text-white/70">
                              <div>{stationTest.isLiveStream ? '✓ Live stream confirmed' : '✕ Not live'} ({stationTest.durationMs}ms)</div>
                              <div>Protocol: {stationTest.streamProtocol} • CORS: {stationTest.corsAllowed ? 'Yes' : 'No'}</div>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            station.status === 'PUBLISHED'
                              ? 'bg-brand-green/20 text-brand-green border border-brand-green/30'
                              : station.status === 'DRAFT'
                              ? 'bg-neutral-800 text-white/60'
                              : 'bg-neutral-900 text-white/40'
                          }`}
                        >
                          {station.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Test Source Button */}
                          <button
                            type="button"
                            onClick={() => handleQuickTest(station)}
                            disabled={isTesting}
                            title="Test stream technical health"
                            className="p-1.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-white/80 hover:text-white transition-colors"
                          >
                            {isTesting ? (
                              <div className="w-3.5 h-3.5 border border-brand-green border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                              </svg>
                            )}
                          </button>

                          {/* Publish / Unpublish */}
                          {station.status === 'PUBLISHED' ? (
                            <button
                              type="button"
                              onClick={() => handleUnpublish(station)}
                              title="Unpublish (revert to Draft)"
                              className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-amber-400 font-mono text-[10px] uppercase border border-amber-500/20"
                            >
                              Unpublish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePublish(station)}
                              title="Publish station"
                              className="px-2 py-1 rounded bg-neutral-900 hover:bg-brand-green hover:text-black text-brand-green font-mono text-[10px] uppercase border border-brand-green/40 transition-colors"
                            >
                              Publish
                            </button>
                          )}

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => openEditModal(station)}
                            title="Edit station"
                            className="p-1.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-white/80 hover:text-white transition-colors"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>

                          {/* Archive / Delete */}
                          {station.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => handleArchive(station)}
                              title="Archive station"
                              className="p-1.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-white/40 hover:text-white transition-colors"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="21 8 21 21 3 21 3 8" />
                                <rect x="1" y="3" width="22" height="5" />
                                <line x1="10" y1="12" x2="14" y2="12" />
                              </svg>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(station)}
                            title="Delete station"
                            className="p-1.5 rounded bg-neutral-900 hover:bg-red-950/60 border border-red-500/20 text-red-400 hover:text-red-300 transition-colors"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-3xl bg-neutral-950 border border-white/10 rounded-2xl shadow-2xl my-8 overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {editingStation ? `Edit "${editingStation.name}"` : 'Add New Islamic Radio Station'}
                </h2>
                <p className="text-xs text-white/50 mt-0.5">
                  Continuous live stream broadcast configuration and legal verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/60 hover:text-white p-1 text-sm font-mono"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Section 1: Station Identity */}
              <div className="space-y-4">
                <h3 className="text-xs font-mono font-bold text-brand-green uppercase tracking-wider">
                  1. Station Identity & Classification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Station Name (English) *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Holy Quran Radio Cairo"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Station Name (Arabic)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={formData.nameAr || ''}
                      onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                      placeholder="إذاعة القرآن الكريم من القاهرة"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white font-arabic focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Broadcaster / Network Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.broadcasterName}
                      onChange={(e) =>
                        setFormData({ ...formData, broadcasterName: e.target.value })
                      }
                      placeholder="e.g. National Media Authority (NMA) Egypt"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Station Type *
                    </label>
                    <select
                      value={formData.stationType}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          stationType: e.target.value as RadioStationType,
                        })
                      }
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    >
                      <option value="QURAN">Dedicated Quran Radio (إذاعة قرآنية)</option>
                      <option value="ISLAMIC_PROGRAMMING">
                        Dedicated Islamic Programming (برامج إسلامية ودعوية)
                      </option>
                      <option value="ISLAMIC_TALK">Islamic Discourse & Fatwa (أحاديث وفتاوى)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Country Code (ISO 2-letter) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={2}
                      value={formData.countryCode}
                      onChange={(e) =>
                        setFormData({ ...formData, countryCode: e.target.value.toUpperCase() })
                      }
                      placeholder="EG"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono uppercase text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Country Name
                    </label>
                    <input
                      type="text"
                      value={formData.countryName || ''}
                      onChange={(e) => setFormData({ ...formData, countryName: e.target.value })}
                      placeholder="Egypt"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      value={formData.city || ''}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="Cairo"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Technical Stream Source */}
              <div className="space-y-4 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono font-bold text-brand-green uppercase tracking-wider">
                    2. Continuous Stream Source & Technical Check
                  </h3>
                  <button
                    type="button"
                    onClick={handleTestModalUrl}
                    disabled={modalTestLoading || !formData.streamUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-brand-green font-mono text-[11px] border border-brand-green/30"
                  >
                    {modalTestLoading ? (
                      <div className="w-3 h-3 border border-brand-green border-t-transparent rounded-full animate-spin" />
                    ) : (
                      '⚡ Test Source URL'
                    )}
                  </button>
                </div>

                {modalTestResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-mono ${
                      modalTestResult.isLiveStream
                        ? 'bg-emerald-950/40 border-brand-green/40 text-emerald-300'
                        : 'bg-red-950/40 border-red-500/40 text-red-300'
                    }`}
                  >
                    <div className="font-bold mb-1">
                      {modalTestResult.isLiveStream ? '✓ Stream Live & Verified' : '✕ Stream Check Failed'}
                    </div>
                    <div>
                      Protocol: {modalTestResult.streamProtocol} • Codec:{' '}
                      {(modalTestResult.codecs || []).join(', ') || 'N/A'} • Latency: {modalTestResult.durationMs}ms
                    </div>
                    <div>
                      CORS Accessible: {modalTestResult.corsAllowed ? 'Yes (Global *)' : 'No'} •
                      Reachable: {modalTestResult.isReachable ? 'Yes' : 'No'}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-white mb-1">
                    Primary Live Stream URL * (HLS .m3u8, MP3 or AAC direct stream)
                  </label>
                  <input
                    type="url"
                    required
                    value={formData.streamUrl}
                    onChange={(e) => setFormData({ ...formData, streamUrl: e.target.value })}
                    placeholder="https://.../stream.m3u8"
                    className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-white focus:border-brand-green outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Stream Protocol *
                    </label>
                    <select
                      value={formData.streamProtocol}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          streamProtocol: e.target.value as RadioStreamProtocol,
                        })
                      }
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    >
                      <option value="HLS">HLS over HTTPS (.m3u8) [Recommended]</option>
                      <option value="MP3">MP3 Direct Stream (audio/mpeg)</option>
                      <option value="AAC">AAC Direct Stream (audio/aac)</option>
                      <option value="UNKNOWN">Other / Unknown</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Official Broadcaster Portal URL
                    </label>
                    <input
                      type="url"
                      value={formData.officialPageUrl || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, officialPageUrl: e.target.value })
                      }
                      placeholder="https://misrquran.gov.eg/"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white mb-1">
                    Fallback Stream URLs (One per line)
                  </label>
                  <textarea
                    rows={2}
                    value={fallbackUrlsRaw}
                    onChange={(e) => setFallbackUrlsRaw(e.target.value)}
                    placeholder="https://backup.stream.gov.eg/live.m3u8"
                    className="w-full p-2.5 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-white focus:border-brand-green outline-none"
                  />
                </div>
              </div>

              {/* Section 3: Legal & Rights Verification */}
              <div className="space-y-4 pt-4 border-t border-white/10">
                <h3 className="text-xs font-mono font-bold text-brand-green uppercase tracking-wider">
                  3. Legal & Streaming Rights Verification
                </h3>

                <div className="p-3.5 rounded-lg bg-neutral-900/80 border border-white/10 text-xs text-white/70 space-y-1">
                  <p className="font-semibold text-white">Broadcast Legal Standard:</p>
                  <p>
                    A station cannot be published publicly until its broadcast identity, source
                    attribution, and streaming rights are verified and documented. Offline download is
                    strictly prohibited for live radio.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Streaming Permission Status *
                    </label>
                    <select
                      value={formData.streamingPermissionStatus}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          streamingPermissionStatus: e.target
                            .value as StreamingPermissionStatus,
                        })
                      }
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    >
                      <option value="PENDING">PENDING (Review required)</option>
                      <option value="APPROVED">APPROVED (Verified streaming permission)</option>
                      <option value="DENIED">DENIED (Rights not granted)</option>
                      <option value="EXPIRED">EXPIRED (Authorization lapsed)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Public Attribution Text
                    </label>
                    <input
                      type="text"
                      value={formData.publicAttribution || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, publicAttribution: e.target.value })
                      }
                      placeholder="e.g. Broadcast by National Media Authority Egypt"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white mb-1">
                    Rights Evidence / Verification Notes
                  </label>
                  <textarea
                    rows={2}
                    value={formData.streamingPermissionEvidence || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, streamingPermissionEvidence: e.target.value })
                    }
                    placeholder="Document official integration agreement, public broadcaster press release, or statutory authorization contract..."
                    className="w-full p-2.5 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                  />
                </div>
              </div>

              {/* Section 4: Display & Order */}
              <div className="space-y-4 pt-4 border-t border-white/10">
                <h3 className="text-xs font-mono font-bold text-brand-green uppercase tracking-wider">
                  4. Presentation & Ordering
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Display Order (1 = Top priority)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formData.displayOrder}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          displayOrder: parseInt(e.target.value) || 1,
                        })
                      }
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white mb-1">
                      Cover / Logo Image URL
                    </label>
                    <input
                      type="text"
                      value={formData.coverImageUrl || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, coverImageUrl: e.target.value })
                      }
                      placeholder="/artwork/cairo-quran-radio.png"
                      className="w-full h-10 px-3 bg-neutral-900 border border-white/10 rounded-lg text-xs text-white focus:border-brand-green outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-6">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                      <input
                        type="checkbox"
                        checked={formData.isFeatured}
                        onChange={(e) =>
                          setFormData({ ...formData, isFeatured: e.target.checked })
                        }
                        className="w-4 h-4 rounded bg-neutral-900 border-white/20 text-brand-green focus:ring-0"
                      />
                      <span>Featured Station (Hero Card)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-5 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-brand-green text-black text-xs font-bold uppercase tracking-wider hover:bg-white transition-all shadow-md active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : editingStation ? 'Save Changes' : 'Create Station'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-neutral-950 border border-white/10 rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Delete Radio Station</h3>
            <p className="text-xs text-white/60 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-white">&ldquo;{deleteTarget.name}&rdquo;</strong>? This action
              cannot be undone. If you just want to take it off the air, you can unpublish or archive
              it instead.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-red-500 disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
