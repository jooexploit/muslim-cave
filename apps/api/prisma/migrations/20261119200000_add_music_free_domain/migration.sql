-- CreateEnum
CREATE TYPE "MusicFreeJobStatus" AS ENUM ('QUEUED', 'VALIDATING', 'PROCESSING', 'VALIDATING_OUTPUT', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MusicFreeSourceType" AS ENUM ('CATALOG_ITEM', 'DIRECT_UPLOAD', 'EXTERNAL_URL');

-- CreateEnum
CREATE TYPE "MusicFreePermissionScope" AS ENUM ('SHARED_PUBLIC', 'SESSION_PRIVATE');

-- CreateTable
CREATE TABLE "music_free_jobs" (
    "id" TEXT NOT NULL,
    "source_type" "MusicFreeSourceType" NOT NULL DEFAULT 'CATALOG_ITEM',
    "catalog_item_id" TEXT,
    "source_fingerprint" TEXT NOT NULL,
    "cache_key" TEXT NOT NULL,
    "permission_scope" "MusicFreePermissionScope" NOT NULL DEFAULT 'SESSION_PRIVATE',
    "session_token_hash" TEXT,
    "model_preset" TEXT NOT NULL DEFAULT 'vocal_clean',
    "model_version" TEXT NOT NULL DEFAULT '0.48.0',
    "output_format" TEXT NOT NULL DEFAULT 'audio/mpeg',
    "output_bitrate" TEXT DEFAULT '256k',
    "processing_config" JSONB,
    "status" "MusicFreeJobStatus" NOT NULL DEFAULT 'QUEUED',
    "progress_stage" TEXT,
    "progress_percent" INTEGER DEFAULT 0,
    "worker_id" TEXT,
    "lease_expires_at" TIMESTAMP(3),
    "heartbeat_at" TIMESTAMP(3),
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "max_retries" INTEGER NOT NULL DEFAULT 3,
    "error_code" TEXT,
    "error_message" TEXT,
    "input_storage_key" TEXT,
    "original_filename" TEXT,
    "original_file_size_bytes" BIGINT,
    "original_duration_seconds" DOUBLE PRECISION,
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "result_asset_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "music_free_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "music_free_assets" (
    "id" TEXT NOT NULL,
    "cache_key" TEXT NOT NULL,
    "source_fingerprint" TEXT NOT NULL,
    "permission_scope" "MusicFreePermissionScope" NOT NULL DEFAULT 'SESSION_PRIVATE',
    "session_token_hash" TEXT,
    "source_type" "MusicFreeSourceType" NOT NULL DEFAULT 'CATALOG_ITEM',
    "source_catalog_item_id" TEXT,
    "source_title" TEXT NOT NULL,
    "source_title_ar" TEXT,
    "creator_name" TEXT,
    "artwork_url" TEXT,
    "storage_key" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'audio/mpeg',
    "duration_seconds" DOUBLE PRECISION NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "sample_rate" INTEGER,
    "channels" INTEGER,
    "model_preset" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "processing_config" JSONB,
    "is_download_permitted" BOOLEAN NOT NULL DEFAULT true,
    "access_count" INTEGER NOT NULL DEFAULT 1,
    "last_accessed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "music_free_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "music_free_jobs_result_asset_id_key" ON "music_free_jobs"("result_asset_id");

-- CreateIndex
CREATE INDEX "music_free_jobs_status_lease_expires_at_idx" ON "music_free_jobs"("status", "lease_expires_at");

-- CreateIndex
CREATE INDEX "music_free_jobs_cache_key_status_idx" ON "music_free_jobs"("cache_key", "status");

-- CreateIndex
CREATE INDEX "music_free_jobs_source_fingerprint_idx" ON "music_free_jobs"("source_fingerprint");

-- CreateIndex
CREATE INDEX "music_free_jobs_session_token_hash_status_idx" ON "music_free_jobs"("session_token_hash", "status");

-- CreateIndex
CREATE INDEX "music_free_jobs_created_at_idx" ON "music_free_jobs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "music_free_assets_cache_key_key" ON "music_free_assets"("cache_key");

-- CreateIndex
CREATE INDEX "music_free_assets_source_fingerprint_idx" ON "music_free_assets"("source_fingerprint");

-- CreateIndex
CREATE INDEX "music_free_assets_session_token_hash_idx" ON "music_free_assets"("session_token_hash");

-- CreateIndex
CREATE INDEX "music_free_assets_permission_scope_idx" ON "music_free_assets"("permission_scope");

-- CreateIndex
CREATE INDEX "music_free_assets_last_accessed_at_idx" ON "music_free_assets"("last_accessed_at");

-- AddForeignKey
ALTER TABLE "music_free_jobs" ADD CONSTRAINT "music_free_jobs_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "audio_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "music_free_jobs" ADD CONSTRAINT "music_free_jobs_result_asset_id_fkey" FOREIGN KEY ("result_asset_id") REFERENCES "music_free_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
