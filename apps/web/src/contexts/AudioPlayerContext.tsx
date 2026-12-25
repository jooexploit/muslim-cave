'use client';

import { record } from '@/services/insights';

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { PublicAudioItem, PublicRadioStation } from '@muslim-cave/types';
import Hls from 'hls.js';
import { getOfflineAudioUrl } from '@/services/offline-audio';

export type ActiveMediaType = 'track' | 'radio';
export type RepeatMode = 'off' | 'all' | 'one';

export interface AudioPlayerContextType {
  // Active media
  currentTrack: PublicAudioItem | null;
  currentStation: PublicRadioStation | null;
  mediaType: ActiveMediaType | null;
  isRadio: boolean;

  // Playback state
  isPlaying: boolean;
  isLoading: boolean;
  isReconnecting: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  error: string | null;

  // Queue (tracks only)
  queue: PublicAudioItem[];
  queueIndex: number;
  hasNext: boolean;
  hasPrevious: boolean;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  dismissMiniPlayer: () => void;

  // Track operations
  playTrack: (track: PublicAudioItem, newQueue?: PublicAudioItem[]) => void;
  addToQueue: (track: PublicAudioItem) => void;
  removeFromQueue: (index: number) => void;
  moveInQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  playFromQueue: (index: number) => void;
  playNext: () => void;
  playPrevious: () => void;

  // Radio operations
  playRadioStation: (station: PublicRadioStation) => void;
  stopPlayback: () => void;

  // Shared transport
  togglePlayPause: () => void;
  seek: (seconds: number) => void;
  seekRelative: (offsetSeconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  retryPlayback: () => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextType | null>(null);

export function useAudioPlayer(): AudioPlayerContextType {
  const context = useContext(AudioPlayerContext);
  if (!context) {
    throw new Error('useAudioPlayer must be used within an AudioPlayerProvider');
  }
  return context;
}

const PREFS_STORAGE_KEY = 'muslim_cave_player_prefs';

export function AudioPlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mediaType, setMediaType] = useState<ActiveMediaType | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PublicAudioItem | null>(null);
  const [currentStation, setCurrentStation] = useState<PublicRadioStation | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Finite audio item queue (preserved in background while radio is playing)
  const [queue, setQueue] = useState<PublicAudioItem[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isShuffle, setIsShuffle] = useState<boolean>(false);

  // Single persistent HTMLAudioElement
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const mediaTypeRef = useRef<ActiveMediaType | null>(null);
  const currentTrackRef = useRef<PublicAudioItem | null>(null);
  const currentStationRef = useRef<PublicRadioStation | null>(null);
  const queueRef = useRef<PublicAudioItem[]>([]);
  const queueIndexRef = useRef<number>(-1);
  const repeatModeRef = useRef<RepeatMode>('off');
  const isShuffleRef = useRef<boolean>(false);

  const reconnectCountRef = useRef<number>(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    mediaTypeRef.current = mediaType;
  }, [mediaType]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    currentStationRef.current = currentStation;
  }, [currentStation]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    queueIndexRef.current = queueIndex;
  }, [queueIndex]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    isShuffleRef.current = isShuffle;
  }, [isShuffle]);

  // Persist volume/mute preferences
  const persistPrefs = (newVol: number, newMuted: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ volume: newVol, isMuted: newMuted }),
      );
    } catch {
      // Ignored
    }
  };

  // Hydrate preferences on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(PREFS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1) {
          setVolumeState(parsed.volume);
          if (audioRef.current) {
            audioRef.current.volume = parsed.volume;
          }
        }
        if (typeof parsed.isMuted === 'boolean') {
          setIsMuted(parsed.isMuted);
          if (audioRef.current) {
            audioRef.current.muted = parsed.isMuted;
          }
        }
      }
    } catch {
      // Ignored
    }
  }, []);

  const cleanupHls = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.stopLoad();
        hlsRef.current.detachMedia();
        hlsRef.current.destroy();
      } catch (err) {
        console.warn('[AudioPlayer] Error cleaning up HLS instance:', err);
      }
      hlsRef.current = null;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    setIsReconnecting(false);
  }, []);

  const resolveStreamUrl = (track: PublicAudioItem): string => {
    const rawUrl = track.audioSource?.streamUrl;
    if (rawUrl && !rawUrl.startsWith('blob:')) {
      return rawUrl;
    }
    const isMusicFree =
      track.categoryId === 'music-free' ||
      track.slug?.startsWith('music-free-') ||
      track.audioSource?.id?.startsWith('source-');
    if (isMusicFree) {
      return `/api/music-free/stream/${encodeURIComponent(track.id)}`;
    }
    return `/api/stream/${encodeURIComponent(track.id)}`;
  };

  useEffect(() => {
    if (error && !audioRef.current?.error) record(mediaType === 'radio' ? 'radio_error' : 'track_error');
  }, [error, mediaType]);

  // Ref forwarders
  const playTrackRef = useRef<((track: PublicAudioItem, newQueue?: PublicAudioItem[]) => void) | null>(null);
  const playRadioStationRef = useRef<((station: PublicRadioStation) => void) | null>(null);

  // Initialize single persistent audio element on client mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = 0.8;
    audioRef.current = audio;
    (window as unknown as { __audio?: HTMLAudioElement }).__audio = audio;

    let countedStart = false;
    const handleLoadStart = () => {
      countedStart = false;
      setIsLoading(true);
      setError(null);
    };

    const handleLoadedMetadata = () => {
      setIsLoading(false);
      setIsReconnecting(false);
      if (mediaTypeRef.current === 'track') {
        if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
          setDuration(audio.duration);
        }
      } else {
        // Continuous live radio has no finite duration
        setDuration(0);
      }
    };

    const handleDurationChange = () => {
      if (mediaTypeRef.current === 'track') {
        if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
          setDuration(audio.duration);
        }
      } else {
        setDuration(0);
      }
    };

    const handleTimeUpdate = () => {
      if (mediaTypeRef.current === 'track') {
        setCurrentTime(audio.currentTime);
        if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
          setDuration((prev) => (audio.duration !== prev ? audio.duration : prev));
        }
      } else {
        // In radio mode, do not display seeking time
        setCurrentTime(0);
      }
    };

    const handleWaiting = () => {
      setIsLoading(true);
    };

    const handlePlaying = () => {
      if (!countedStart) {
        record(mediaTypeRef.current === 'radio' ? 'radio_start' : 'track_start');
        countedStart = true;
      }
      setIsLoading(false);
      setIsPlaying(true);
      setIsReconnecting(false);
      reconnectCountRef.current = 0;
    };

    const handlePause = () => {
      setIsPlaying(false);
    };

    const handleEnded = () => {
      setIsPlaying(false);

      if (mediaTypeRef.current === 'track') {
        setCurrentTime(0);
        record('track_end');

        // Repeat One: replay current track from start
        if (repeatModeRef.current === 'one' && currentTrackRef.current) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }

        const currentIdx = queueIndexRef.current;
        const currentQ = queueRef.current;
        if (currentQ.length > 0 && playTrackRef.current) {
          if (isShuffleRef.current && currentQ.length > 1) {
            let nextIdx = currentIdx;
            while (nextIdx === currentIdx) {
              nextIdx = Math.floor(Math.random() * currentQ.length);
            }
            playTrackRef.current(currentQ[nextIdx], currentQ);
            return;
          }
          if (currentIdx >= 0 && currentIdx + 1 < currentQ.length) {
            playTrackRef.current(currentQ[currentIdx + 1], currentQ);
            return;
          }
          if (repeatModeRef.current === 'all') {
            playTrackRef.current(currentQ[0], currentQ);
          }
        }
      } else if (mediaTypeRef.current === 'radio') {
        // Continuous live radio should NOT complete or advance queue
        // A stream disconnection triggers reconnect with bounded backoff
        if (reconnectCountRef.current < 3) {
          reconnectCountRef.current += 1;
          setIsReconnecting(true);
          const backoffMs = Math.min(2000 * reconnectCountRef.current, 6000);
          console.warn(`[AudioPlayer] Radio stream disconnected. Attempting reconnect ${reconnectCountRef.current}/3 in ${backoffMs}ms...`);
          reconnectTimeoutRef.current = setTimeout(() => {
            if (currentStationRef.current && playRadioStationRef.current) {
              playRadioStationRef.current(currentStationRef.current);
            }
          }, backoffMs);
        } else {
          setError('Live radio broadcast stopped or disconnected. Tap Retry to reconnect.');
        }
      }
    };

    const handleError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      const mediaError = audio.error;
      let errorMsg = 'Failed to load audio stream';
      if (mediaError) {
        switch (mediaError.code) {
          case MediaError.MEDIA_ERR_ABORTED:
            errorMsg = 'Playback was aborted';
            break;
          case MediaError.MEDIA_ERR_NETWORK:
            errorMsg = 'A network error occurred while loading audio';
            break;
          case MediaError.MEDIA_ERR_DECODE:
            errorMsg = 'The audio stream could not be decoded';
            break;
          case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
            errorMsg = 'Audio source format is not supported or unavailable';
            break;
        }
      }

      if (mediaTypeRef.current === 'radio') {
        // For radio streams, attempt bounded retry
        if (reconnectCountRef.current < 3) {
          reconnectCountRef.current += 1;
          setIsReconnecting(true);
          const backoffMs = Math.min(2000 * reconnectCountRef.current, 6000);
          reconnectTimeoutRef.current = setTimeout(() => {
            if (currentStationRef.current && playRadioStationRef.current) {
              playRadioStationRef.current(currentStationRef.current);
            }
          }, backoffMs);
          return;
        }
        errorMsg = 'Live radio station stream is currently unreachable. Tap Retry to connect again.';
      }

      record(mediaTypeRef.current === 'radio' ? 'radio_error' : 'track_error', 'media-' + (mediaError?.code || 0));
      setError(errorMsg);
    };

    audio.addEventListener('loadstart', handleLoadStart);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', handleDurationChange);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('loadstart', handleLoadStart);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', handleDurationChange);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.pause();
      audio.src = '';
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
      cleanupHls();
    };
  }, [cleanupHls]);

  /**
   * Media Session API synchronization (Hardware / Lockscreen / PWA controls)
   */
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;

    if (mediaType === 'radio' && currentStation) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentStation.nameAr
          ? `${currentStation.name} — ${currentStation.nameAr}`
          : currentStation.name,
        artist: currentStation.broadcasterName || 'Holy Quran Radio',
        album: currentStation.countryName ? `Islamic Live Radio (${currentStation.countryName})` : 'Islamic Live Radio',
        artwork: currentStation.coverImageUrl
          ? [
              { src: currentStation.coverImageUrl, sizes: '512x512', type: 'image/png' },
            ]
          : [],
      });

      // For live radio, ONLY register play and pause. Disallow seeking and track-skipping.
      navigator.mediaSession.setActionHandler('play', () => {
        if (audioRef.current) audioRef.current.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (audioRef.current) audioRef.current.pause();
      });
      navigator.mediaSession.setActionHandler('seekbackward', null);
      navigator.mediaSession.setActionHandler('seekforward', null);
      navigator.mediaSession.setActionHandler('previoustrack', null);
      navigator.mediaSession.setActionHandler('nexttrack', null);
      navigator.mediaSession.setActionHandler('seekto', null);
    } else if (mediaType === 'track' && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.creator?.name || 'Muslim Cave',
        album: currentTrack.series?.title || 'Islamic Audio',
        artwork: currentTrack.coverImageUrl
          ? [{ src: currentTrack.coverImageUrl, sizes: '512x512', type: 'image/png' }]
          : [],
      });

      navigator.mediaSession.setActionHandler('play', () => {
        if (audioRef.current) audioRef.current.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (audioRef.current) audioRef.current.pause();
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.min(audioRef.current.duration || 0, audioRef.current.currentTime + 10);
        }
      });
    } else {
      navigator.mediaSession.metadata = null;
    }
  }, [mediaType, currentStation, currentTrack]);

  /**
   * Action: Play a finite track
   */
  const playTrack = useCallback(
    (track: PublicAudioItem, newQueue?: PublicAudioItem[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      clearReconnectTimer();
      cleanupHls();

      // If switching to track mode, clear radio
      setMediaType('track');
      setCurrentStation(null);

      // Update queue
      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
        const idx = newQueue.findIndex((t) => t.id === track.id);
        setQueueIndex(idx !== -1 ? idx : 0);
      } else {
        const existingIdx = queueRef.current.findIndex((t) => t.id === track.id);
        if (existingIdx !== -1) {
          setQueueIndex(existingIdx);
        } else {
          setQueue([track]);
          setQueueIndex(0);
        }
      }

      if (currentTrack?.id === track.id && mediaType === 'track') {
        if (isPlaying) {
          audio.pause();
        } else {
          audio.play().catch((err) => {
            setError(`Autoplay prevented: ${err.message}`);
          });
        }
        return;
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.audioSource?.durationSeconds ?? 0);
      setError(null);
      setIsLoading(true);

      const fallbackUrl = resolveStreamUrl(track);
      const startTrackPlayback = (srcUrl: string, isBlob: boolean) => {
        if (activeObjectUrlRef.current && activeObjectUrlRef.current !== srcUrl) {
          URL.revokeObjectURL(activeObjectUrlRef.current);
          activeObjectUrlRef.current = null;
        }
        if (isBlob) {
          activeObjectUrlRef.current = srcUrl;
        }
        audio.src = srcUrl;
        audio.load();
        audio.play().catch((err) => {
          setIsLoading(false);
          setIsPlaying(false);
          setError(`Playback error: ${err.message}`);
        });
      };

      void getOfflineAudioUrl(track).then((offlineUrl) => {
        if (currentTrackRef.current?.id !== track.id) {
          if (offlineUrl) URL.revokeObjectURL(offlineUrl);
          return;
        }
        if (offlineUrl) {
          startTrackPlayback(offlineUrl, true);
        } else {
          startTrackPlayback(fallbackUrl, false);
        }
      });
    },
    [currentTrack, isPlaying, mediaType, cleanupHls, clearReconnectTimer],
  );

  /**
   * Action: Play a continuous live radio station
   */
  const playRadioStation = useCallback(
    (station: PublicRadioStation) => {
      const audio = audioRef.current;
      if (!audio) return;

      clearReconnectTimer();
      cleanupHls();

      // If toggling the same currently playing station
      if (currentStation?.id === station.id && mediaType === 'radio') {
        if (isPlaying) {
          audio.pause();
        } else {
          setIsLoading(true);
          audio.play().catch((err) => {
            setError(`Autoplay prevented: ${err.message}`);
          });
        }
        return;
      }

      // Switch into dedicated radio mode
      setMediaType('radio');
      setCurrentStation(station);
      setCurrentTrack(null);
      setCurrentTime(0);
      setDuration(0); // Live radio has no predetermined duration
      setError(null);
      setIsLoading(true);

      const streamUrl = station.streamUrl;
      const isHls =
        station.streamProtocol === 'HLS' ||
        streamUrl.includes('.m3u8') ||
        streamUrl.includes('/hls');

      // 1. Native HLS support (Safari, iOS, iPadOS, native WebKit)
      if (isHls && audio.canPlayType('application/vnd.apple.mpegurl')) {
        audio.src = streamUrl;
        audio.load();
        audio.play().catch((err) => {
          setIsLoading(false);
          setIsPlaying(false);
          setError(`Radio playback error: ${err.message}`);
        });
      }
      // 2. MSE HLS via hls.js (Chrome, Firefox, Edge, Android Chrome)
      else if (isHls && Hls.isSupported()) {
        try {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
            backBufferLength: 30,
            maxBufferLength: 20,
          });

          hls.attachMedia(audio);

          hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            hls.loadSource(streamUrl);
          });

          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            audio.play().catch((err) => {
              setIsLoading(false);
              setIsPlaying(false);
              setError(`Autoplay prevented: ${err.message}`);
            });
          });

          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) {
              console.warn('[AudioPlayer] Fatal HLS error encountered:', data.type, data.details);
              switch (data.type) {
                case Hls.ErrorTypes.NETWORK_ERROR:
                  console.warn('[AudioPlayer] Network error, attempting HLS stream recovery...');
                  hls.startLoad();
                  break;
                case Hls.ErrorTypes.MEDIA_ERROR:
                  console.warn('[AudioPlayer] Media error, attempting HLS audio track recovery...');
                  hls.recoverMediaError();
                  break;
                default:
                  cleanupHls();
                  setError('The live radio stream encountered an unrecoverable broadcast error.');
                  break;
              }
            }
          });

          hlsRef.current = hls;
        } catch (err) {
          console.error('[AudioPlayer] Failed to initialize HLS engine:', err);
          // Fallback to direct src
          audio.src = streamUrl;
          audio.load();
          audio.play().catch((playErr) => {
            setIsLoading(false);
            setIsPlaying(false);
            setError(`Playback error: ${playErr.message}`);
          });
        }
      }
      // 3. Direct HTML5 audio element (MP3, AAC, Icecast, Shoutcast, or browser native fallback)
      else {
        audio.src = streamUrl;
        audio.load();
        audio.play().catch((err) => {
          setIsLoading(false);
          setIsPlaying(false);
          setError(`Playback error: ${err.message}`);
        });
      }
    },
    [currentStation, isPlaying, mediaType, cleanupHls, clearReconnectTimer],
  );

  useEffect(() => {
    playTrackRef.current = playTrack;
  }, [playTrack]);

  useEffect(() => {
    playRadioStationRef.current = playRadioStation;
  }, [playRadioStation]);

  /**
   * Action: Stop/Close active playback cleanly
   */
  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    clearReconnectTimer();
    cleanupHls();

    if (audio) {
      audio.pause();
      audio.src = '';
    }

    setIsPlaying(false);
    setIsLoading(false);
    setIsReconnecting(false);
    setCurrentTrack(null);
    setCurrentStation(null);
    setMediaType(null);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, [cleanupHls, clearReconnectTimer]);

  /**
   * Track Queue Operations (isolated from radio)
   */
  const addToQueue = useCallback((track: PublicAudioItem) => {
    setQueue((prevQueue) => {
      const exists = prevQueue.some((t) => t.id === track.id);
      if (exists) return prevQueue;
      const updated = [...prevQueue, track];
      if (queueIndexRef.current === -1) {
        setQueueIndex(0);
      }
      return updated;
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== index);
      setQueueIndex((currIdx) => {
        if (index < currIdx) return currIdx - 1;
        if (index === currIdx) {
          return Math.min(currIdx, Math.max(0, next.length - 1));
        }
        return currIdx;
      });
      return next;
    });
  }, []);

  const moveInQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const updated = [...prev];
      const [movedItem] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, movedItem);

      setQueueIndex((currIdx) => {
        if (currIdx === fromIndex) return toIndex;
        if (fromIndex < currIdx && toIndex >= currIdx) return currIdx - 1;
        if (fromIndex > currIdx && toIndex <= currIdx) return currIdx + 1;
        return currIdx;
      });
      return updated;
    });
  }, []);

  const clearQueue = useCallback(() => {
    if (currentTrackRef.current) {
      setQueue([currentTrackRef.current]);
      setQueueIndex(0);
    } else {
      setQueue([]);
      setQueueIndex(-1);
    }
  }, []);

  const playFromQueue = useCallback(
    (index: number) => {
      const q = queueRef.current;
      if (index >= 0 && index < q.length) {
        playTrack(q[index], q);
      }
    },
    [playTrack],
  );

  const hasNext =
    mediaType === 'track' &&
    queue.length > 0 &&
    (queueIndex + 1 < queue.length || repeatMode === 'all' || (isShuffle && queue.length > 1));
  const hasPrevious = mediaType === 'track' && (queueIndex > 0 || currentTime > 3 || (repeatMode === 'all' && queue.length > 1));

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  const dismissMiniPlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    clearReconnectTimer();
    cleanupHls();
    setIsPlaying(false);
    setIsLoading(false);
    setMediaType(null);
    setCurrentTrack(null);
    setCurrentStation(null);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, [cleanupHls, clearReconnectTimer]);

  const playNext = useCallback(() => {
    if (mediaTypeRef.current !== 'track') return;
    const currentQ = queueRef.current;
    const currentIdx = queueIndexRef.current;
    if (currentQ.length === 0) return;
    if (isShuffleRef.current && currentQ.length > 1) {
      let nextIdx = currentIdx;
      while (nextIdx === currentIdx) {
        nextIdx = Math.floor(Math.random() * currentQ.length);
      }
      playTrack(currentQ[nextIdx], currentQ);
      return;
    }
    if (currentIdx >= 0 && currentIdx + 1 < currentQ.length) {
      playTrack(currentQ[currentIdx + 1], currentQ);
    } else if (repeatModeRef.current === 'all') {
      playTrack(currentQ[0], currentQ);
    }
  }, [playTrack]);

  const playPrevious = useCallback(() => {
    if (mediaTypeRef.current !== 'track') return;
    const audio = audioRef.current;
    if (!audio) return;

    if (currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const currentQ = queueRef.current;
    const currentIdx = queueIndexRef.current;
    if (currentIdx > 0) {
      const prevTrack = currentQ[currentIdx - 1];
      playTrack(prevTrack, currentQ);
    } else {
      audio.currentTime = 0;
      setCurrentTime(0);
    }
  }, [currentTime, playTrack]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
      setIsLoading(true);
      audio.play().catch((err) => {
        setIsLoading(false);
        setError(`Playback error: ${err.message}`);
      });
    }
  }, [isPlaying]);

  const seek = useCallback(
    (seconds: number) => {
      // Seeking is strictly disabled in live radio mode
      if (mediaTypeRef.current === 'radio') return;

      const audio = audioRef.current;
      if (!audio || !currentTrack) return;

      const safeTime = Math.max(0, Math.min(seconds, duration || audio.duration || 0));
      audio.currentTime = safeTime;
      setCurrentTime(safeTime);
    },
    [currentTrack, duration],
  );

  const seekRelative = useCallback(
    (offsetSeconds: number) => {
      if (mediaTypeRef.current === 'radio') return;

      const audio = audioRef.current;
      if (!audio || !currentTrack) return;

      const newTime = Math.max(
        0,
        Math.min(audio.currentTime + offsetSeconds, duration || audio.duration || 0),
      );
      audio.currentTime = newTime;
      setCurrentTime(newTime);
    },
    [currentTrack, duration],
  );

  const setVolume = useCallback(
    (newVolume: number) => {
      const audio = audioRef.current;
      const clamped = Math.max(0, Math.min(1, newVolume));
      setVolumeState(clamped);

      let nextMuted = isMuted;
      if (clamped > 0 && isMuted) {
        nextMuted = false;
        setIsMuted(false);
      }

      if (audio) {
        audio.volume = nextMuted ? 0 : clamped;
        audio.muted = nextMuted;
      }
      persistPrefs(clamped, nextMuted);
    },
    [isMuted],
  );

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);

    if (audio) {
      audio.muted = nextMuted;
      audio.volume = nextMuted ? 0 : volume;
    }
    persistPrefs(volume, nextMuted);
  }, [isMuted, volume]);

  const retryPlayback = useCallback(() => {
    clearReconnectTimer();
    setError(null);
    setIsLoading(true);

    if (mediaTypeRef.current === 'radio' && currentStationRef.current) {
      playRadioStation(currentStationRef.current);
    } else if (mediaTypeRef.current === 'track' && currentTrackRef.current) {
      const audio = audioRef.current;
      if (!audio) return;
      const track = currentTrackRef.current;
      const fallbackUrl = resolveStreamUrl(track);
      void getOfflineAudioUrl(track).then((offlineUrl) => {
        if (offlineUrl) {
          if (activeObjectUrlRef.current && activeObjectUrlRef.current !== offlineUrl) {
            URL.revokeObjectURL(activeObjectUrlRef.current);
          }
          activeObjectUrlRef.current = offlineUrl;
          audio.src = offlineUrl;
        } else {
          audio.src = fallbackUrl;
        }
        audio.load();
        audio.play().catch((err) => {
          setIsLoading(false);
          setIsPlaying(false);
          setError(`Playback error: ${err.message}`);
        });
      });
    }
  }, [playRadioStation, clearReconnectTimer]);

  return (
    <AudioPlayerContext.Provider
      value={{
        currentTrack,
        currentStation,
        mediaType,
        isRadio: mediaType === 'radio' && !!currentStation,
        isPlaying,
        isLoading,
        isReconnecting,
        currentTime,
        duration,
        volume,
        isMuted,
        error,
        queue,
        queueIndex,
        hasNext,
        hasPrevious,
        repeatMode,
        isShuffle,
        toggleRepeat,
        toggleShuffle,
        dismissMiniPlayer,
        playTrack,
        addToQueue,
        removeFromQueue,
        moveInQueue,
        clearQueue,
        playFromQueue,
        playNext,
        playPrevious,
        playRadioStation,
        stopPlayback,
        togglePlayPause,
        seek,
        seekRelative,
        setVolume,
        toggleMute,
        retryPlayback,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
}
