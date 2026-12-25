export const MUSIC_FREE_CONSTANTS = {
  DEFAULT_MODEL_PRESET: process.env.MUSIC_FREE_MODEL || 'Kim_Vocal_2.onnx',
  DEFAULT_MODEL_VERSION: '0.48.0',
  DEFAULT_OUTPUT_FORMAT: 'audio/mpeg',
  DEFAULT_OUTPUT_BITRATE: '256k',
  MAX_UPLOAD_SIZE_BYTES: parseInt(process.env.MUSIC_FREE_MAX_UPLOAD_BYTES || '104857600', 10), // 100 MB
  MAX_AUDIO_DURATION_SECONDS: parseInt(process.env.MUSIC_FREE_MAX_DURATION_SECONDS || '900', 10), // 15 minutes
  PROCESSING_TIMEOUT_MS: parseInt(process.env.MUSIC_FREE_TIMEOUT_MS || '1200000', 10), // 20 minutes (accommodates full CPU processing)
  DEFAULT_CONCURRENCY: parseInt(process.env.MUSIC_FREE_CONCURRENCY || '1', 10),
  LEASE_DURATION_SECONDS: 180, // 3 minutes
  HEARTBEAT_INTERVAL_MS: 10000, // 10 seconds
  SESSION_COOKIE_NAME: 'mc_session',
  CACHE_RETENTION_DAYS: parseInt(process.env.MUSIC_FREE_CACHE_DAYS || '30', 10),

  // Intelligent Silence Trimming Configuration
  SILENCE_TRIMMING_ENABLED: process.env.MUSIC_FREE_SILENCE_TRIMMING !== 'false',
  SILENCE_TRIM_MIN_GAP_SECONDS: parseFloat(process.env.MUSIC_FREE_TRIM_MIN_GAP || '1.8'), // Gaps <= 1.8s preserved untouched
  SILENCE_TRIM_TARGET_PAUSE_SECONDS: parseFloat(process.env.MUSIC_FREE_TRIM_TARGET_PAUSE || '0.35'), // 350ms natural breathing pause
  SILENCE_TRIM_NOISE_THRESHOLD_DB: parseFloat(process.env.MUSIC_FREE_TRIM_THRESHOLD_DB || '-42.0'),
  SILENCE_TRIM_PADDING_START_SECONDS: 0.12, // 120ms lead-in padding to protect consonant onsets
  SILENCE_TRIM_PADDING_END_SECONDS: 0.18, // 180ms lead-out padding to protect speech tails & reverberation
  SILENCE_TRIM_FADE_DURATION_SECONDS: 0.015, // 15ms anti-click micro-fade at splice boundaries
};

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mp4',
  'audio/aac',
];

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/quicktime', // .mov
  'video/webm',
  'video/x-msvideo', // .avi
  'video/x-matroska', // .mkv
];

export const ALLOWED_MEDIA_MIME_TYPES = [
  ...ALLOWED_AUDIO_MIME_TYPES,
  ...ALLOWED_VIDEO_MIME_TYPES,
];

export const AUDIO_SIGNATURES: { name: string; offset: number; magic: number[] }[] = [
  { name: 'ID3', offset: 0, magic: [0x49, 0x44, 0x33] }, // MP3 ID3v2
  { name: 'MP3_SYNC', offset: 0, magic: [0xff, 0xfb] }, // MP3 frame sync
  { name: 'MP3_SYNC2', offset: 0, magic: [0xff, 0xf3] },
  { name: 'MP3_SYNC3', offset: 0, magic: [0xff, 0xf2] },
  { name: 'RIFF_WAV', offset: 0, magic: [0x52, 0x49, 0x46, 0x46] }, // RIFF
  { name: 'FLAC', offset: 0, magic: [0x66, 0x4c, 0x61, 0x43] }, // fLaC
  { name: 'OGG', offset: 0, magic: [0x4f, 0x67, 0x67, 0x53] }, // OggS
  { name: 'M4A_MP4', offset: 4, magic: [0x66, 0x74, 0x79, 0x70] }, // ftyp (MP4 / MOV / M4A)
  { name: 'WEBM_MKV', offset: 0, magic: [0x1a, 0x45, 0xdf, 0xa3] }, // EBML header (WebM / MKV)
];
