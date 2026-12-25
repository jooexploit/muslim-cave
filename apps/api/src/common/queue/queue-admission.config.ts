export const QUEUE_ADMISSION_CONFIG = {
  // Global Worker Concurrency
  MAX_CONCURRENT_PROCESSING_JOBS: parseInt(
    process.env.QUEUE_MAX_CONCURRENCY || '1',
    10,
  ),

  // Bounded Waiting Queue Capacity
  MAX_WAITING_QUEUE_SIZE: parseInt(
    process.env.QUEUE_MAX_WAITING_SIZE || '3',
    10,
  ),

  // User Limits & Policy Flags
  MAX_ACTIVE_JOBS_PER_USER: parseInt(
    process.env.QUEUE_MAX_ACTIVE_PER_USER || '1',
    10,
  ),
  DEFAULT_USER_DAILY_QUOTA_SECONDS: parseInt(
    process.env.USER_DAILY_QUOTA_SECONDS || '1800', // 30 minutes (configurable, 0 or USER_DAILY_QUOTA_ENABLED=false disables)
    10,
  ),
  USER_DAILY_QUOTA_ENABLED: process.env.USER_DAILY_QUOTA_ENABLED !== 'false',
  ENABLE_EXPIRED_ASSET_DELETION: process.env.ENABLE_EXPIRED_ASSET_DELETION === 'true', // Requires product owner approval

  // Job Timeouts
  MAX_PROCESSING_TIMEOUT_MS: parseInt(
    process.env.QUEUE_PROCESSING_TIMEOUT_MS || '1200000', // 20 minutes
    10,
  ),
  MAX_QUEUE_WAITING_TIMEOUT_MS: parseInt(
    process.env.QUEUE_WAIT_TIMEOUT_MS || '1800000', // 30 minutes
    10,
  ),

  // Storage and Disk Safeguards (in MegaBytes)
  MIN_AVAILABLE_DISK_MB: parseInt(
    process.env.QUEUE_MIN_AVAILABLE_DISK_MB || '1000', // 1 GB free space required
    10,
  ),
  DISK_RECOVERY_THRESHOLD_MB: parseInt(
    process.env.QUEUE_DISK_RECOVERY_MB || '2000', // 2 GB free space to recover
    10,
  ),
  MAX_UPLOAD_SIZE_BYTES: parseInt(
    process.env.MUSIC_FREE_MAX_UPLOAD_BYTES || '104857600', // 100 MB
    10,
  ),
  RAW_UPLOAD_RETENTION_HOURS: parseInt(
    process.env.STORAGE_UPLOAD_RETENTION_HOURS || '48', // 48 hours
    10,
  ),
  ASSET_RETENTION_DAYS: parseInt(
    process.env.MUSIC_FREE_CACHE_DAYS || '30',
    10,
  ),

  // Load Protection Hysteresis Thresholds
  CPU_PAUSE_PERCENT: parseFloat(process.env.LOAD_CPU_PAUSE_PERCENT || '85.0'),
  CPU_RECOVER_PERCENT: parseFloat(process.env.LOAD_CPU_RECOVER_PERCENT || '65.0'),
  RAM_PAUSE_PERCENT: parseFloat(process.env.LOAD_RAM_PAUSE_PERCENT || '90.0'),
  RAM_RECOVER_PERCENT: parseFloat(process.env.LOAD_RAM_RECOVER_PERCENT || '75.0'),
  RECOVERY_HOLD_SECONDS: parseInt(process.env.LOAD_RECOVERY_HOLD_SECONDS || '30', 10),

  // Health Monitoring Interval
  HEALTH_SAMPLE_INTERVAL_MS: parseInt(
    process.env.LOAD_SAMPLE_INTERVAL_MS || '5000',
    10,
  ),
};
