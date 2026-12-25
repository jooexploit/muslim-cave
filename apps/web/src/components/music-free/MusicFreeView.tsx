'use client';

import { record } from '@/services/insights';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { BidiText } from '@/components/common/BidiText';
import { FavoriteHeartButton } from '@/components/common/FavoriteHeartButton';
import { TelegramNotificationCard } from './TelegramNotificationCard';
import { AddToPlaylistModal } from '@/components/playlist/AddToPlaylistModal';
import { CreationsManager } from './CreationsManager';
import { TelegramLoginModal } from './TelegramLoginModal';
import { useUserAuth } from '@/contexts/UserAuthContext';
import {
  searchWebMusicFree,
  inspectMusicFreeUrl,
  createMusicFreeCatalogJob,
  createMusicFreeUrlJob,
  uploadAudioForSeparation,
  getMusicFreeJob,
  cancelMusicFreeJob,
  cancelAllMusicFreeJobs,
  getMusicFreeAsset,
  getDownloadUrl,
  getActiveMusicFreeJob,
  claimMusicFreeJob,
  getMusicFreeInviteStatus,
  redeemMusicFreeInvite,
} from '@/services/music-free';
import {
  autoSaveCreation,
  listCreations,
  getCreationsSync,
  getPlayableCreation,
  type CreationRecord,
} from '@/services/creations-storage';
import { shareMediaFile } from '@/services/native-share';
import {
  clearPendingSharePayload,
  extractSharedUrl,
  readPendingSharePayload,
  validateSharedFiles,
} from '@/services/share-target';
import type {
  WebAudioSearchResult,
  MusicFreeJob,
  MusicFreeAsset,
  PublicAudioItem,
} from '@muslim-cave/types';

interface CandidateAudio {
  type: 'UPLOAD' | 'URL' | 'CATALOG';
  file?: File;
  externalUrl?: string;
  catalogItemId?: string;
  title: string;
  creatorName?: string | null;
  durationSeconds?: number | null;
  durationFormatted?: string | null;
  artworkUrl?: string | null;
  hasVideo?: boolean;
}

export function MusicFreeView() {
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = useAudioPlayer();
  const {
    user,
    quota,
    isAuthenticated,
    isLoginModalOpen,
    openLoginModal,
    closeLoginModal,
    logout: logoutUserAuth,
  } = useUserAuth();

  // Source selection tab
  const [sourceTab, setSourceTab] = useState<'upload' | 'url' | 'search'>('upload');

  // Audio candidate state
  const [candidate, setCandidate] = useState<CandidateAudio | null>(null);
  const [selectedOutputTarget, setSelectedOutputTarget] = useState<'AUDIO' | 'VIDEO'>('AUDIO');

  // Input states
  const [urlInput, setUrlInput] = useState('');
  const [urlNotice, setUrlNotice] = useState<string | null>(null);
  const [isInspectingUrl, setIsInspectingUrl] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [webResults, setWebResults] = useState<WebAudioSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Active Job & Results
  const [activeJob, setActiveJob] = useState<MusicFreeJob | null>(null);
  const [resultAsset, setResultAsset] = useState<MusicFreeAsset | null>(null);
  const [playableItem, setPlayableItem] = useState<PublicAudioItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [isSharingResult, setIsSharingResult] = useState(false);
  const [sharedFilesQueue, setSharedFilesQueue] = useState<File[]>([]);
  const [isCancellingAll, setIsCancellingAll] = useState(false);
  const [hasInviteAccess, setHasInviteAccess] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [isRedeemingInvite, setIsRedeemingInvite] = useState(false);

  // Creations state & sheet
  const [creationsCount, setCreationsCount] = useState<number>(0);
  const [showCreationsSheet, setShowCreationsSheet] = useState<boolean>(false);
  const [justSavedNotice, setJustSavedNotice] = useState<boolean>(false);

  // Add to playlist modal state
  const [playlistTrack, setPlaylistTrack] = useState<PublicAudioItem | null>(null);

  // Auto-scroll target references
  const candidateRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Helper: smoothly reveal important section within scroll container
  const scrollIntoFocus = (ref: React.RefObject<HTMLDivElement>) => {
    if (!ref.current) return;
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  };

  // Sync creations count
  const refreshCreationsCount = useCallback(() => {
    setCreationsCount(getCreationsSync().length);
  }, []);

  useEffect(() => {
    refreshCreationsCount();
    window.addEventListener('mc_creations_updated', refreshCreationsCount);
    return () => window.removeEventListener('mc_creations_updated', refreshCreationsCount);
  }, [refreshCreationsCount]);

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated) {
      setHasInviteAccess(false);
      return;
    }
    setHasInviteAccess(false);
    getMusicFreeInviteStatus().then((access) => {
      if (!cancelled) setHasInviteAccess(access);
    }).catch(() => { if (!cancelled) setInviteError('Could not check access. Please reload.'); });
    return () => { cancelled = true; };
  }, [isAuthenticated, user?.id]);

  const handleRedeemInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    setInviteError(null);
    setIsRedeemingInvite(true);
    try {
      const accepted = await redeemMusicFreeInvite(inviteCode);
      if (accepted) record('invite_accepted');
      setHasInviteAccess(accepted);
      setInviteCode('');
    } catch (error: any) {
      setInviteError(error.message || 'Could not redeem invite code.');
    } finally {
      setIsRedeemingInvite(false);
    }
  };


  // Handle Automatic Saving when Job completes
  const handleJobCompleted = useCallback(
    async (asset: MusicFreeAsset, item: PublicAudioItem) => {
      setResultAsset(asset);
      setPlayableItem(item);
      setJustSavedNotice(true);
      scrollIntoFocus(resultRef);

      try {
        await autoSaveCreation(asset, item);
        refreshCreationsCount();
      } catch (err) {
        console.warn('Auto-save creation encountered issue:', err);
      }
    },
    [refreshCreationsCount],
  );

  // Recover active job or claim from Telegram URL on mount
  useEffect(() => {
    if (!hasInviteAccess || !isAuthenticated) return;

    const urlParams = new URLSearchParams(window.location.search);
    const urlJobId = urlParams.get('jobId');
    const claimToken = urlParams.get('claim');

    const recoverJob = async () => {
      // 1. Claim from Telegram link
      if (urlJobId && claimToken) {
        try {
          const claimResult = await claimMusicFreeJob(urlJobId, claimToken);
          setActiveJob(claimResult.job);
          localStorage.setItem('mc_music_free_active_job_id', claimResult.job.id);
          if (claimResult.asset && claimResult.playableItem) {
            handleJobCompleted(claimResult.asset, claimResult.playableItem);
          }
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
          return;
        } catch (err: any) {
          setActionError(err.message || 'Could not load audio from link.');
        }
      }

      // 2. Local storage active job
      const savedJobId = localStorage.getItem('mc_music_free_active_job_id');
      if (savedJobId) {
        try {
          const job = await getMusicFreeJob(savedJobId);
          setActiveJob(job);
          if (job.status === 'COMPLETED' && job.resultAssetId) {
            const { asset, playableItem: item } = await getMusicFreeAsset(job.resultAssetId);
            handleJobCompleted(asset, item);
          }
          if (job.status !== 'FAILED' && job.status !== 'CANCELLED') {
            return;
          }
        } catch {
          localStorage.removeItem('mc_music_free_active_job_id');
        }
      }

      // 3. Fallback server active job query
      try {
        const activeServerJob = await getActiveMusicFreeJob();
        if (activeServerJob) {
          setActiveJob(activeServerJob);
          localStorage.setItem('mc_music_free_active_job_id', activeServerJob.id);
          if (activeServerJob.status === 'COMPLETED' && activeServerJob.resultAssetId) {
            const { asset, playableItem: item } = await getMusicFreeAsset(activeServerJob.resultAssetId);
            handleJobCompleted(asset, item);
          }
        }
      } catch {
        // Session query failed, ignore
      }
    };

    recoverJob();
  }, [handleJobCompleted, hasInviteAccess, isAuthenticated]);

  // Live web search debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setWebResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const results = await searchWebMusicFree(searchQuery.trim());
        setWebResults(results);
      } catch (err: any) {
        setSearchError(err.message || 'Search failed. Please try a different query.');
      } finally {
        setIsSearching(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Job status polling
  useEffect(() => {
    if (!hasInviteAccess || !activeJob || activeJob.status === 'COMPLETED' || activeJob.status === 'FAILED' || activeJob.status === 'CANCELLED') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const updatedJob = await getMusicFreeJob(activeJob.id);
        setActiveJob(updatedJob);
        if (updatedJob.status === 'FAILED') record('job_error');
        if (updatedJob.status === 'COMPLETED') record('job_completed');

        if (updatedJob.status === 'COMPLETED' && updatedJob.resultAssetId) {
          const { asset, playableItem: item } = await getMusicFreeAsset(updatedJob.resultAssetId);
          handleJobCompleted(asset, item);
        }
      } catch (err) {
        console.error('Job status check failed:', err);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [activeJob, handleJobCompleted, hasInviteAccess]);

  // Handle incoming Android PWA Share Target payload (?shared=1)
  useEffect(() => {
    if (typeof window === 'undefined' || !hasInviteAccess) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1') return;

    let active = true;
    const loadShared = async () => {
      const pending = await readPendingSharePayload();
      await clearPendingSharePayload();
      if (!active || !pending) return;

      // Clean ?shared=1 from URL
      window.history.replaceState({}, '', window.location.pathname);

      if (pending.files && pending.files.length > 0) {
        const { valid } = validateSharedFiles(pending.files);
        const mediaFiles = valid
          .filter((v) => v.kind === 'video' || v.kind === 'audio')
          .map((v) => v.file);
        if (mediaFiles.length > 0) {
          setSharedFilesQueue(mediaFiles);
          handleFileChosen(mediaFiles[0]);
          return;
        }
      }

      const sharedUrl = extractSharedUrl(pending.url, pending.text);
      if (sharedUrl) {
        setUrlInput(sharedUrl);
        setUrlNotice(null);
        setActionError(null);
        setIsInspectingUrl(true);
        try {
          const meta = await inspectMusicFreeUrl(sharedUrl);
          if (!active) return;
          setCandidate({
            type: 'URL',
            externalUrl: sharedUrl,
            title: meta.title || pending.title || 'Shared Media',
            creatorName: meta.artist,
            durationSeconds: meta.durationSeconds || null,
            durationFormatted: meta.durationFormatted || null,
            artworkUrl: meta.artworkUrl || '/brand/symbol-green-badge.png',
            hasVideo: meta.hasVideo,
          });
          setSelectedOutputTarget(meta.hasVideo ? 'VIDEO' : 'AUDIO');
          setResultAsset(null);
          setPlayableItem(null);
          setActiveJob(null);
          scrollIntoFocus(candidateRef);
        } catch {
          if (!active) return;
          const isVideoSource = Boolean(
            sharedUrl.includes('youtube.com') ||
              sharedUrl.includes('youtu.be') ||
              sharedUrl.includes('tiktok.com') ||
              sharedUrl.includes('facebook.com') ||
              sharedUrl.includes('fb.watch') ||
              sharedUrl.includes('instagram.com') ||
              sharedUrl.match(/\.(mp4|mov|webm)(\?.*)?$/i),
          );
          setCandidate({
            type: 'URL',
            externalUrl: sharedUrl,
            title: pending.title || (isVideoSource ? 'Shared Video' : 'Shared Audio'),
            creatorName: 'Shared Link',
            durationSeconds: null,
            artworkUrl: '/brand/symbol-green-badge.png',
            hasVideo: isVideoSource,
          });
          setSelectedOutputTarget(isVideoSource ? 'VIDEO' : 'AUDIO');
          scrollIntoFocus(candidateRef);
        } finally {
          if (active) setIsInspectingUrl(false);
        }
      }
    };

    void loadShared();
    return () => {
      active = false;
    };
  }, [hasInviteAccess]);

  // Handle local file selection
  const handleFileChosen = (file: File) => {
    if (!file) return;

    const allowedAudio = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/flac', 'audio/x-m4a', 'audio/m4a', 'audio/ogg'];
    const allowedVideo = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-msvideo'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const validAudioExts = ['mp3', 'wav', 'flac', 'm4a', 'ogg'];
    const validVideoExts = ['mp4', 'mov', 'webm', 'mkv', 'avi'];

    const isVideo = allowedVideo.includes(file.type.toLowerCase()) || validVideoExts.includes(ext);
    const isAudio = allowedAudio.includes(file.type.toLowerCase()) || validAudioExts.includes(ext);

    if (!isAudio && !isVideo) {
      setActionError('Unsupported format. Please select an MP3, WAV, FLAC, M4A, OGG, MP4, or MOV file.');
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setActionError('File size is larger than the 100MB limit.');
      return;
    }

    const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_\\-]/g, ' ');

    setCandidate({
      type: 'UPLOAD',
      file,
      title: cleanTitle,
      creatorName: isVideo ? 'Video File' : 'Audio File',
      durationSeconds: null,
      artworkUrl: '/brand/symbol-green-badge.png',
      hasVideo: isVideo,
    });
    setSelectedOutputTarget(isVideo ? 'VIDEO' : 'AUDIO');
    setResultAsset(null);
    setPlayableItem(null);
    setActiveJob(null);
    setActionError(null);

    scrollIntoFocus(candidateRef);
  };

  // Handle URL submission
  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlNotice(null);
    setActionError(null);

    const trimmed = urlInput.trim();
    if (!trimmed) return;

    try {
      new URL(trimmed);
    } catch {
      setUrlNotice('Please enter a valid link starting with http:// or https://');
      return;
    }

    setIsInspectingUrl(true);
    try {
      const meta = await inspectMusicFreeUrl(trimmed);
      setCandidate({
        type: 'URL',
        externalUrl: trimmed,
        title: meta.title,
        creatorName: meta.artist,
        durationSeconds: meta.durationSeconds || null,
        durationFormatted: meta.durationFormatted || null,
        artworkUrl: meta.artworkUrl || '/brand/symbol-green-badge.png',
        hasVideo: meta.hasVideo,
      });
      setSelectedOutputTarget(meta.hasVideo ? 'VIDEO' : 'AUDIO');
      setResultAsset(null);
      setPlayableItem(null);
      setActiveJob(null);

      scrollIntoFocus(candidateRef);
    } catch {
      // Fallback if inspection fails
      const isVideoSource = Boolean(
        trimmed.includes('youtube.com') ||
        trimmed.includes('youtu.be') ||
        trimmed.includes('tiktok.com') ||
        trimmed.includes('facebook.com') ||
        trimmed.includes('fb.watch') ||
        trimmed.includes('instagram.com') ||
        trimmed.match(/\.(mp4|mov|webm)(\?.*)?$/i),
      );

      setCandidate({
        type: 'URL',
        externalUrl: trimmed,
        title: isVideoSource ? 'Online Video' : 'Online Audio Track',
        creatorName: 'Online Source',
        durationSeconds: null,
        artworkUrl: '/brand/symbol-green-badge.png',
        hasVideo: isVideoSource,
      });
      setSelectedOutputTarget(isVideoSource ? 'VIDEO' : 'AUDIO');
      setResultAsset(null);
      setPlayableItem(null);
      setActiveJob(null);

      scrollIntoFocus(candidateRef);
    } finally {
      setIsInspectingUrl(false);
    }
  };

  // Select item from web search
  const handleSelectWebItem = (item: WebAudioSearchResult) => {
    const isVideoSource = Boolean(
      item.webpageUrl.includes('youtube.com') ||
      item.webpageUrl.includes('youtu.be') ||
      item.webpageUrl.includes('tiktok.com') ||
      item.webpageUrl.includes('facebook.com') ||
      item.webpageUrl.includes('instagram.com'),
    );

    setCandidate({
      type: 'URL',
      externalUrl: item.webpageUrl,
      title: item.title,
      creatorName: item.channel,
      durationSeconds: item.durationSeconds,
      durationFormatted: item.durationFormatted,
      artworkUrl: item.thumbnailUrl,
      hasVideo: isVideoSource,
    });
    setSelectedOutputTarget(isVideoSource ? 'VIDEO' : 'AUDIO');
    setResultAsset(null);
    setPlayableItem(null);
    setActiveJob(null);
    setActionError(null);

    scrollIntoFocus(candidateRef);
  };

  // Quick clipboard paste for URL
  const handlePasteClipboard = async () => {
    if (!navigator.clipboard?.readText) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim().startsWith('http')) {
        setUrlInput(text.trim());
        setUrlNotice(null);
      }
    } catch {
      // Clipboard access denied
    }
  };

  // Start Separation
  const handleStartSeparation = async () => {
    if (!candidate) return;
    setActionError(null);

    if (!hasInviteAccess) {
      setActionError('Redeem a valid invite code before using Music Free.');
      return;
    }

    // Telegram authentication is required for music separation to protect server resources
    if (!isAuthenticated) {
      openLoginModal(() => {
        handleStartSeparation();
      });
      return;
    }

    try {
      if (candidate.type === 'UPLOAD' && candidate.file) {
        setUploadProgress(0);
        const job = await uploadAudioForSeparation(
          candidate.file,
          'Kim_Vocal_2.onnx',
          selectedOutputTarget,
          (percent) => setUploadProgress(percent),
        );
        setUploadProgress(null);
        record('job_started');
        if (job.status === 'COMPLETED') record('job_completed');
        setActiveJob(job);
        localStorage.setItem('mc_music_free_active_job_id', job.id);
        scrollIntoFocus(progressRef);

        if (job.status === 'COMPLETED' && job.resultAssetId) {
          const { asset, playableItem: item } = await getMusicFreeAsset(job.resultAssetId);
          handleJobCompleted(asset, item);
        }
      } else if (candidate.type === 'URL' && candidate.externalUrl) {
        const job = await createMusicFreeUrlJob(
          candidate.externalUrl,
          'Kim_Vocal_2.onnx',
          candidate.title,
          selectedOutputTarget,
        );
        record('job_started');
        if (job.status === 'COMPLETED') record('job_completed');
        setActiveJob(job);
        localStorage.setItem('mc_music_free_active_job_id', job.id);
        scrollIntoFocus(progressRef);

        if (job.status === 'COMPLETED' && job.resultAssetId) {
          const { asset, playableItem: item } = await getMusicFreeAsset(job.resultAssetId);
          handleJobCompleted(asset, item);
        }
      } else if (candidate.type === 'CATALOG' && candidate.catalogItemId) {
        const job = await createMusicFreeCatalogJob(candidate.catalogItemId, 'Kim_Vocal_2.onnx');
        record('job_started');
        if (job.status === 'COMPLETED') record('job_completed');
        setActiveJob(job);
        localStorage.setItem('mc_music_free_active_job_id', job.id);
        scrollIntoFocus(progressRef);

        if (job.status === 'COMPLETED' && job.resultAssetId) {
          const { asset, playableItem: item } = await getMusicFreeAsset(job.resultAssetId);
          handleJobCompleted(asset, item);
        }
      }
    } catch (err: any) {
      setUploadProgress(null);
      record('job_error');
      const msg = err.message || '';
      if (msg.includes('401') || msg.toLowerCase().includes('unauthorized')) {
        openLoginModal();
        return;
      }
      if (msg.includes('409') || msg.toLowerCase().includes('already have an active')) {
        setActionError('You already have a job currently in queue or processing. Please wait for it to complete.');
        return;
      }
      if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
        setActionError('Daily quota limit reached: You have exhausted your daily music removal quota. Quota resets at midnight UTC.');
        return;
      }
      if (msg.includes('503') || msg.toLowerCase().includes('capacity') || msg.toLowerCase().includes('busy')) {
        setActionError('Server processing capacity is currently full (maximum queue limit reached). Please wait a moment and try again in 1 minute.');
        return;
      }
      setActionError(msg || 'Unable to process audio. Please try again.');
    }
  };

  // Cancel Job
  const handleCancelJob = async () => {
    if (!activeJob) return;
    try {
      const cancelled = await cancelMusicFreeJob(activeJob.id);
      localStorage.removeItem('mc_music_free_active_job_id');
      setActiveJob(cancelled);
    } catch (err: any) {
      setActionError(err.message || 'Failed to cancel.');
    }
  };

  // Cancel all running jobs and reset to start a fresh separation
  const handleCancelAllAndReset = async () => {
    setIsCancellingAll(true);
    try {
      await cancelAllMusicFreeJobs();
      localStorage.removeItem('mc_music_free_active_job_id');
      setActiveJob(null);
      setResultAsset(null);
      setPlayableItem(null);
      setActionError(null);
    } catch (err: any) {
      setActionError(err.message || 'Failed to clear running jobs.');
    } finally {
      setIsCancellingAll(false);
    }
  };

  // Play / Pause result vocals directly
  const handlePlayVocals = () => {
    if (!playableItem) return;
    if (currentTrack?.id === playableItem.id) {
      togglePlayPause();
    } else {
      playTrack(playableItem);
    }
  };

  // Share result as an actual media File (video or audio) via native Web Share API
  const handleShareResult = async () => {
    if (!playableItem || !resultAsset || isSharingResult) return;
    setIsSharingResult(true);
    setShareNotice(null);

    try {
      const isVideo = resultAsset.format === 'video/mp4' || Boolean(resultAsset.isVideo);
      const mimeType = isVideo ? 'video/mp4' : 'audio/mpeg';
      const stored = await getPlayableCreation(resultAsset.id);

      const outcome = await shareMediaFile({
        blob: stored?.record.audioBlob || null,
        url: getDownloadUrl(resultAsset.id),
        filename: playableItem.title,
        mimeType,
        title: playableItem.title,
        text: `${playableItem.title} — Music-Free via Muslim Cave`,
      });

      if (outcome.status === 'downloaded_fallback') {
        setShareNotice(outcome.message);
      }
    } catch (err: any) {
      setShareNotice(err?.message || 'Unable to share media file.');
    } finally {
      setIsSharingResult(false);
    }
  };

  // Reset to process another audio
  const handleResetForAnother = () => {
    setCandidate(null);
    setActiveJob(null);
    setResultAsset(null);
    setPlayableItem(null);
    setActionError(null);
    setUrlInput('');
    setSearchQuery('');
  };

  const isCurrentVocalsPlaying = currentTrack?.id === playableItem?.id && isPlaying;

  // Friendly non-technical progress stage label
  const getFriendlyProgressStage = (job: MusicFreeJob): string => {
    if (job.status === 'QUEUED') {
      return 'Waiting in queue for server worker...';
    }
    const percent = job.progressPercent || 0;
    if (percent < 15) return 'Preparing audio file...';
    if (percent < 80) return 'Removing background music...';
    if (percent < 100) return 'Polishing pure vocals...';
    return 'Your audio is ready!';
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8 select-none text-foreground pb-[calc(env(safe-area-inset-bottom,0px)+6rem)]">
      {/* 1. Page Introduction Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 pt-1">
        <div className="space-y-1 min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Music Removal
          </h1>
          <p className="text-xs sm:text-sm text-[#888] sm:text-[#a1a1a1] max-w-lg leading-relaxed">
            Separate vocals from background music in audio and video.
          </p>
        </div>

        {hasInviteAccess && (
        <button
          type="button"
          onClick={() => setShowCreationsSheet(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1c1c1c] hover:bg-[#252525] border border-[#2e2e2e] text-xs sm:text-sm font-semibold text-white transition-all active:scale-[0.98] min-h-[44px] self-start sm:self-auto flex-shrink-0"
          aria-label={`My Creations (${creationsCount} saved)`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-brand-green flex-shrink-0">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <polyline points="17 21 17 13 7 13 7 21" />
          </svg>
          <span>My Creations</span>
          <span className="px-2 py-0.5 rounded-full bg-brand-green/20 text-brand-green border border-brand-green/30 text-[11px] font-bold">
            {creationsCount}
          </span>
        </button>
        )}
      </header>

      {/* Guest / Auth Status Banner */}
      {!isAuthenticated ? (
        <div className="bg-[#181818] border border-[#2AABEE]/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#2AABEE]/15 flex items-center justify-center text-[#2AABEE] shrink-0 mt-0.5 sm:mt-0">
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.461c.537-.197 1.006.128.832.926z" />
              </svg>
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-white">
                Music Free is invite-only
              </h2>
              <p className="text-xs text-[#999] leading-relaxed">
                Sign in with Telegram, then enter your one-time invite code. The rest of Muslim Cave (Quran, lectures, podcasts) remains 100% open for guests.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openLoginModal()}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white text-xs font-bold transition-all shrink-0 active:scale-[0.98]"
          >
            <span>Sign in with Telegram</span>
          </button>
        </div>
      ) : (
        <div className="bg-[#141414] border border-[#262626] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-[#2AABEE]/20 text-[#2AABEE] flex items-center justify-center font-bold text-xs">
              {user?.firstName?.[0] || 'T'}
            </div>
            <div>
              <span className="font-semibold text-white">
                {user?.firstName ? `${user.firstName}${user.lastName ? ' ' + user.lastName : ''}` : user?.username ? `@${user.username}` : 'Telegram User'}
              </span>
              {user?.username && (
                <span className="text-[#777] ml-1.5">(@{user.username})</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-foreground-muted">
              <span>Daily Quota:</span>
              <span className="px-2 py-0.5 rounded-md bg-brand-green/15 text-brand-green font-mono font-bold">
                {Math.round(quota?.dailyRemainingSeconds ? quota.dailyRemainingSeconds / 60 : 0)} / {Math.round(quota?.dailyDurationSecondsLimit ? quota.dailyDurationSecondsLimit / 60 : 30)} min left
              </span>
            </div>
            <button
              type="button"
              onClick={() => logoutUserAuth()}
              className="text-[#777] hover:text-white transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      {isAuthenticated && !hasInviteAccess && (
        <div className="bg-[#181818] border border-brand-green/30 rounded-2xl p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">🔐</div>
            <div>
              <h2 className="text-sm font-bold text-white">Invite code required</h2>
              <p className="text-xs text-[#999] mt-1 leading-relaxed">Music Free is available by invitation. Each code can be redeemed once.</p>
            </div>
          </div>
          <form onSubmit={handleRedeemInvite} className="flex flex-col sm:flex-row gap-2 mt-4">
            <input
              aria-label="Invite code"
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              placeholder="Enter your invite code"
              autoComplete="off"
              className="flex-1 bg-[#101010] border border-[#333] focus:border-brand-green rounded-xl px-3.5 py-3 text-sm text-white placeholder-[#666] focus:outline-none"
            />
            <button type="submit" disabled={!inviteCode.trim() || isRedeemingInvite} className="px-5 py-3 rounded-xl bg-brand-green text-black text-sm font-bold disabled:opacity-50">
              {isRedeemingInvite ? 'Checking…' : 'Unlock Music Free'}
            </button>
          </form>
          {inviteError && <p className="text-xs text-red-400 mt-2">{inviteError}</p>}
        </div>
      )}

      {isAuthenticated && hasInviteAccess && <>
      {/* 2. Source Selection (Segmented Control Pills) */}
      {!activeJob && !resultAsset && (
        <div className="space-y-4">
          {/* Segmented Tab Bar */}
          <div className="flex p-1 rounded-xl bg-[#141414] border border-[#262626]">
            <button
              type="button"
              onClick={() => setSourceTab('upload')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 ${
                sourceTab === 'upload'
                  ? 'bg-surface-elevated text-white shadow'
                  : 'text-[#888] hover:text-white'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>Upload File</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceTab('url')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 ${
                sourceTab === 'url'
                  ? 'bg-surface-elevated text-white shadow'
                  : 'text-[#888] hover:text-white'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span>Paste Link</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceTab('search')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all min-h-[44px] flex items-center justify-center gap-2 ${
                sourceTab === 'search'
                  ? 'bg-surface-elevated text-white shadow'
                  : 'text-[#888] hover:text-white'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span>Search Online</span>
            </button>
          </div>

          {/* TAB CONTENT A: UPLOAD FILE */}
          {sourceTab === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.[0]) {
                  handleFileChosen(e.dataTransfer.files[0]);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 touch-manipulation ${
                isDragging
                  ? 'border-brand-green bg-brand-green/10'
                  : 'border-[#2e2e2e] hover:border-[#444] bg-[#161616] active:bg-[#1a1a1a]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.flac,.m4a,.ogg,.mp4,.mov,.webm,audio/*,video/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleFileChosen(e.target.files[0]);
                  }
                }}
                className="hidden"
              />

              <div className="w-12 h-12 rounded-full bg-[#222] text-brand-green flex items-center justify-center">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>

              <div>
                <p className="text-sm sm:text-base font-bold text-white">
                  Tap to choose audio or video
                </p>
                <p className="text-xs text-[#888] mt-1">
                  MP3, WAV, M4A, FLAC, MP4, MOV • Up to 100MB
                </p>
              </div>
            </div>
          )}

          {/* TAB CONTENT B: PASTE LINK */}
          {sourceTab === 'url' && (
            <form onSubmit={handleUrlSubmit} className="bg-[#161616] border border-[#282828] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="url-input" className="text-xs font-semibold text-white">
                  Link from YouTube, TikTok, Facebook, or Audio
                </label>
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="text-xs text-brand-green hover:underline flex items-center gap-1 min-h-[36px] px-2 py-1"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Paste</span>
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  id="url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setUrlNotice(null);
                  }}
                  placeholder="https://..."
                  className="flex-1 bg-[#101010] border border-[#333] focus:border-brand-green rounded-xl px-3.5 py-2.5 text-sm sm:text-base text-white placeholder-[#666] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!urlInput.trim() || isInspectingUrl}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-brand-green text-black hover:bg-brand-hover disabled:opacity-40 transition-all flex items-center gap-1.5 flex-shrink-0 min-h-[44px]"
                >
                  {isInspectingUrl ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      <span>Loading...</span>
                    </>
                  ) : (
                    <span>Inspect</span>
                  )}
                </button>
              </div>

              {urlNotice && (
                <p className="text-xs text-amber-300 bg-amber-950/40 p-2 rounded-lg border border-amber-800">
                  {urlNotice}
                </p>
              )}
            </form>
          )}

          {/* TAB CONTENT C: SEARCH ONLINE */}
          {sourceTab === 'search' && (
            <div className="bg-[#161616] border border-[#282828] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search song or artist name..."
                  className="w-full bg-[#101010] border border-[#333] focus:border-brand-green rounded-xl px-3.5 py-2.5 text-sm sm:text-base text-white placeholder-[#666] focus:outline-none"
                />
                {isSearching && (
                  <div className="absolute right-3.5 top-3">
                    <div className="w-4 h-4 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {searchError && (
                <p className="text-xs text-red-400">{searchError}</p>
              )}

              {/* Results */}
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
                {webResults.length > 0 ? (
                  webResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectWebItem(item)}
                      className="w-full text-left p-2.5 rounded-xl border border-[#262626] bg-[#121212] hover:border-brand-green transition-all flex items-center justify-between gap-3 min-h-[48px]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-lg bg-[#222] flex-shrink-0 relative overflow-hidden">
                          {item.thumbnailUrl ? (
                            <Image
                              src={item.thumbnailUrl}
                              alt={item.title}
                              fill
                              className="object-cover"
                              unoptimized
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#666]">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">
                            <BidiText>{item.title}</BidiText>
                          </p>
                          <p className="text-[11px] text-[#888] truncate">
                            {item.channel}
                          </p>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-full bg-brand-green/20 text-brand-green text-xs font-bold flex-shrink-0">
                        Select
                      </span>
                    </button>
                  ))
                ) : searchQuery.trim() && !isSearching ? (
                  <p className="text-xs text-[#888] text-center py-4">
                    No results found. Try a different title or artist.
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Upload Progress Bar if file is uploading */}
      {uploadProgress !== null && (
        <div className="space-y-1.5 p-4 rounded-xl bg-[#161616] border border-[#262626]">
          <div className="flex justify-between text-xs text-[#b3b3b3]">
            <span>Uploading audio...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full h-2 bg-[#222] rounded-full overflow-hidden">
            <div
              className="h-full bg-brand-green transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Shared Multi-File Queue Selector (when multiple files shared via Android Share Sheet) */}
      {sharedFilesQueue.length > 1 && (
        <div className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              Shared Media Queue ({sharedFilesQueue.length} files)
            </p>
            <button
              type="button"
              onClick={() => setSharedFilesQueue([])}
              className="text-[11px] text-foreground-muted hover:text-white"
            >
              Clear queue
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {sharedFilesQueue.map((file, idx) => {
              const isSelected = candidate?.file === file;
              return (
                <button
                  key={`${file.name}-${idx}`}
                  type="button"
                  onClick={() => handleFileChosen(file)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors max-w-[200px] truncate ${
                    isSelected
                      ? 'bg-brand-green text-black'
                      : 'bg-[#242424] text-foreground-secondary hover:text-white'
                  }`}
                >
                  {idx + 1}. {file.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Candidate Summary & Action Trigger */}
      {candidate && !activeJob && !resultAsset && (
        <div
          ref={candidateRef}
          className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-4 sm:p-6 space-y-5 shadow-heavy scroll-mt-24"
        >
          {/* Track Summary Bar */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#262626]">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-12 h-12 rounded-xl bg-[#262626] flex-shrink-0 relative overflow-hidden">
                {candidate.artworkUrl ? (
                  <Image
                    src={candidate.artworkUrl}
                    alt={candidate.title}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#777]">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-white line-clamp-2 break-words leading-snug">
                  <BidiText>{candidate.title}</BidiText>
                </h3>
                <p className="text-xs text-[#888] truncate mt-0.5">
                  {candidate.creatorName || (candidate.hasVideo ? 'Video' : 'Audio')}
                  {candidate.durationFormatted ? ` • ${candidate.durationFormatted}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCandidate(null)}
              className="text-xs text-[#888] hover:text-white px-3 py-1.5 rounded-lg border border-[#333] hover:bg-[#222] transition-colors min-h-[44px]"
            >
              Change
            </button>
          </div>

          {/* Simple Format Choice if Video detected */}
          {candidate.hasVideo && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#b3b3b3]">
                Output Format
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOutputTarget('VIDEO')}
                  className={`p-3 rounded-xl border text-left transition-all min-h-[48px] flex items-center gap-2.5 ${
                    selectedOutputTarget === 'VIDEO'
                      ? 'bg-surface-elevated border-brand-green text-white ring-1 ring-brand-green/30'
                      : 'bg-[#121212] border-[#282828] text-[#888]'
                  }`}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={selectedOutputTarget === 'VIDEO' ? 'text-brand-green' : ''}>
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <line x1="7" y1="2" x2="7" y2="6" />
                    <line x1="17" y1="2" x2="17" y2="6" />
                  </svg>
                  <span className="text-xs font-bold">Video (MP4)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedOutputTarget('AUDIO')}
                  className={`p-3 rounded-xl border text-left transition-all min-h-[48px] flex items-center gap-2.5 ${
                    selectedOutputTarget === 'AUDIO'
                      ? 'bg-surface-elevated border-brand-green text-white ring-1 ring-brand-green/30'
                      : 'bg-[#121212] border-[#282828] text-[#888]'
                  }`}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={selectedOutputTarget === 'AUDIO' ? 'text-brand-green' : ''}>
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                  <span className="text-xs font-bold">Audio Only (MP3)</span>
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div className="p-3 bg-red-950/40 border border-red-900 rounded-xl text-xs text-red-200 flex flex-wrap items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={handleCancelAllAndReset}
                disabled={isCancellingAll}
                className="px-3 py-1.5 rounded-lg bg-red-900/60 hover:bg-red-800/80 text-white font-semibold transition-colors disabled:opacity-50"
              >
                {isCancellingAll ? 'Clearing...' : 'Cancel Running Jobs & Reset'}
              </button>
            </div>
          )}

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={handleStartSeparation}
            className="w-full py-3.5 px-6 rounded-full font-bold text-sm sm:text-base bg-brand-green text-black hover:bg-brand-hover active:scale-[0.98] transition-all shadow-heavy flex items-center justify-center gap-2 min-h-[50px] touch-manipulation"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
            <span>Remove Music</span>
          </button>
        </div>
      )}

      {/* 4. Calm & Polished Processing Feedback */}
      {activeJob && activeJob.status !== 'COMPLETED' && (
        <div
          ref={progressRef}
          className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-5 sm:p-6 space-y-4 shadow-heavy scroll-mt-24 animate-fade-in"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-5 h-5 border-2 border-brand-green border-t-transparent rounded-full animate-spin flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {getFriendlyProgressStage(activeJob)}
                </p>
                <p className="text-xs text-[#888] truncate mt-0.5">
                  {candidate?.title || 'Processing audio'}
                </p>
              </div>
            </div>

            {(activeJob.status === 'QUEUED' || activeJob.status === 'PROCESSING') && (
              <button
                type="button"
                onClick={handleCancelJob}
                className="text-xs text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg border border-red-900/60 bg-red-950/30 transition-colors min-h-[44px]"
              >
                Cancel
              </button>
            )}
          </div>

          {/* Smooth Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#b3b3b3]">
              <span>Progress</span>
              <span>{activeJob.progressPercent || 0}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#121212] rounded-full overflow-hidden border border-[#262626]">
              <div
                className="h-full bg-brand-green transition-all duration-300"
                style={{ width: `${Math.max(5, activeJob.progressPercent || 0)}%` }}
              />
            </div>
          </div>

          {/* Telegram notification card */}
          <TelegramNotificationCard
            job={activeJob}
            onConnected={() => {
              setActiveJob((prev) => (prev ? { ...prev, telegramConnected: true } : null));
            }}
          />

          {/* Failure & Retry */}
          {activeJob.status === 'FAILED' && (
            <div className="p-4 bg-red-950/40 border border-red-900 rounded-xl space-y-3 text-center">
              <p className="text-xs font-bold text-red-300">
                {activeJob.errorMessage || 'Audio processing encountered an issue.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleStartSeparation}
                  className="px-5 py-2 text-xs font-bold bg-brand-green text-black rounded-full hover:bg-brand-hover transition-colors min-h-[44px]"
                >
                  Try Again
                </button>
                <button
                  type="button"
                  onClick={handleCancelAllAndReset}
                  disabled={isCancellingAll}
                  className="px-5 py-2 text-xs font-bold bg-[#262626] text-white rounded-full hover:bg-[#333] border border-[#3a3a3a] transition-colors min-h-[44px] disabled:opacity-50"
                >
                  {isCancellingAll ? 'Clearing...' : 'Clear & Start New'}
                </button>
              </div>
            </div>
          )}

          {/* Cancelled state -> Allow starting a new job immediately */}
          {activeJob.status === 'CANCELLED' && (
            <div className="p-4 bg-[#141414] border border-[#2c2c2c] rounded-xl space-y-3 text-center">
              <p className="text-xs text-[#b3b3b3]">
                This job was cancelled. You can start a new separation now.
              </p>
              <button
                type="button"
                onClick={handleCancelAllAndReset}
                disabled={isCancellingAll}
                className="px-5 py-2 text-xs font-bold bg-brand-green text-black rounded-full hover:bg-brand-hover transition-colors min-h-[44px] disabled:opacity-50"
              >
                {isCancellingAll ? 'Clearing...' : 'Start New Separation'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 5. Completed Result Card (Pure Human Vocals Extracted) */}
      {resultAsset && playableItem && (
        <div
          ref={resultRef}
          className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-4 sm:p-6 space-y-5 shadow-heavy relative overflow-hidden animate-fade-in scroll-mt-24"
        >
          {/* A. Processing Success Status */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-brand-green/10 border border-brand-green/20 text-xs text-brand-green">
            <div className="flex items-center gap-2 min-w-0">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="flex-shrink-0">
                <path d="M20 6L9 17l-5-5" />
              </svg>
              <span className="font-semibold text-white/90 truncate">Saved to My Creations</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCreationsSheet(true)}
              className="text-brand-green hover:underline font-semibold text-xs flex-shrink-0 ps-2 min-h-[32px] flex items-center"
            >
              View
            </button>
          </div>

          {/* B. Audio Information */}
          {resultAsset.format === 'video/mp4' || resultAsset.isVideo ? (
            <div className="space-y-4">
              <div className="w-full rounded-xl overflow-hidden bg-black border border-[#2a2a2a] shadow-heavy">
                <video
                  src={`/api/music-free/stream/${resultAsset.id}`}
                  poster={playableItem.coverImageUrl || undefined}
                  controls
                  playsInline
                  className="w-full max-h-[380px] object-contain mx-auto"
                />
              </div>

              <div className="space-y-1.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/25 text-[10px] sm:text-xs font-semibold tracking-wide uppercase">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
                  Pure Human Vocals • Visuals Preserved
                </span>
                <h2 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2 break-words">
                  <BidiText>{playableItem.title}</BidiText>
                </h2>
                <p className="text-xs text-[#888] truncate">
                  {playableItem.creator?.name || 'Muslim Cave'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#222] border border-[#2e2e2e] flex items-center justify-center flex-shrink-0 relative overflow-hidden shadow-sm">
                {playableItem.coverImageUrl ? (
                  <Image
                    src={playableItem.coverImageUrl}
                    alt={playableItem.title}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#777" strokeWidth="2">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  </svg>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-green/10 text-brand-green border border-brand-green/25 text-[10px] sm:text-xs font-semibold tracking-wide uppercase">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
                    Pure Human Vocals
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2 break-words">
                  <BidiText>{playableItem.title}</BidiText>
                </h2>
                <p className="text-xs text-[#888] truncate">
                  {playableItem.creator?.name || 'Muslim Cave'}
                  {candidate?.durationFormatted ? ` • ${candidate.durationFormatted}` : ''}
                </p>
              </div>
            </div>
          )}

          {/* C. Action Buttons Hierarchy */}
          <div className="space-y-3 pt-3 border-t border-[#262626]">
            {/* Primary Action Row: Listen */}
            <div>
              <button
                type="button"
                onClick={handlePlayVocals}
                className="w-full sm:w-auto sm:min-w-[200px] px-6 py-3.5 rounded-xl font-bold text-sm sm:text-base bg-brand-green text-black hover:bg-brand-hover active:scale-[0.98] transition-all shadow-md flex items-center justify-center gap-2.5 min-h-[48px] touch-manipulation"
              >
                {isCurrentVocalsPlaying ? (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                    <span>Listen</span>
                  </>
                )}
              </button>
            </div>

            {/* Secondary Actions Row: Download & Share */}
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <a
                href={getDownloadUrl(resultAsset.id)}
                download
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-[#222] hover:bg-[#2a2a2a] text-white active:scale-[0.98] transition-all border border-[#333] flex items-center justify-center gap-2 min-h-[44px]"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Download</span>
              </a>

              <button
                type="button"
                onClick={handleShareResult}
                disabled={isSharingResult}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-[#222] hover:bg-[#2a2a2a] text-white active:scale-[0.98] transition-all border border-[#333] flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-60"
                aria-label="Share actual media file"
              >
                {isSharingResult ? (
                  <span className="w-3.5 h-3.5 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                )}
                <span>{isSharingResult ? 'Preparing…' : 'Share File'}</span>
              </button>
            </div>

            {shareNotice && (
              <div className="p-2.5 rounded-xl bg-[#202020] border border-[#333] text-xs text-foreground-secondary">
                {shareNotice}
              </div>
            )}

            {/* Additional Actions Row: Add to Playlist, Favorite, Process Another Audio */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#222]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaylistTrack(playableItem)}
                  className="px-3.5 py-2 rounded-xl font-medium text-xs bg-[#222] hover:bg-[#2a2a2a] text-white active:scale-[0.98] transition-all border border-[#333] flex items-center gap-1.5 min-h-[44px]"
                  aria-label="Add to Playlist"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>Add to Playlist</span>
                </button>

                <FavoriteHeartButton track={playableItem} size="md" />
              </div>

              <button
                type="button"
                onClick={handleResetForAnother}
                className="text-xs text-[#888] hover:text-white underline-offset-4 hover:underline py-2 px-2.5 min-h-[44px] flex items-center gap-1.5 transition-colors"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                  <path d="M3 21v-5h5" />
                </svg>
                <span>Process another audio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Embedded My Creations Section */}
      <div className="pt-4 border-t border-[#222]">
        <CreationsManager layout="compact" title="My Creations / أعمالي" />
      </div>

      {/* 7. My Creations Bottom Sheet Modal */}
      <CreationsManager
        layout="sheet"
        isOpen={showCreationsSheet}
        onClose={() => setShowCreationsSheet(false)}
        title="My Creations / أعمالي"
      />

      {/* 8. Add to Playlist Modal */}
      <AddToPlaylistModal
        isOpen={Boolean(playlistTrack)}
        onClose={() => setPlaylistTrack(null)}
        track={playlistTrack}
      />

      </>}
      {/* 9. Telegram Authentication Modal */}
      <TelegramLoginModal
        isOpen={isLoginModalOpen}
        onClose={closeLoginModal}
      />
    </div>
  );
}
