-- CreateEnum
CREATE TYPE "CreatorRole" AS ENUM ('RECITER', 'SPEAKER', 'SCHOLAR', 'PODCAST_HOST', 'AUTHOR');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'READY_FOR_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AudioSourceType" AS ENUM ('DIRECT_UPLOAD', 'EXTERNAL_URL');

-- CreateEnum
CREATE TYPE "RightsStatus" AS ENUM ('UNVERIFIED', 'VERIFIED_PERMITTED', 'FLAGGED', 'TAKEN_DOWN');

-- CreateEnum
CREATE TYPE "TechnicalSourceStatus" AS ENUM ('UNCHECKED', 'HEALTHY', 'DEGRADED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "SeriesType" AS ENUM ('PODCAST', 'LECTURE_SERIES', 'QURANIC_SERIES');

-- CreateEnum
CREATE TYPE "CategoryLayoutType" AS ENUM ('QURAN_RECITATION', 'SCHOLARLY_LECTURE', 'PODCAST_EPISODE', 'GENERIC_AUDIO');

-- AlterTable categories (preserving all existing records)
ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "layoutType" "CategoryLayoutType" NOT NULL DEFAULT 'GENERIC_AUDIO';

-- CreateTable creators
CREATE TABLE "creators" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "bio" TEXT,
    "bio_ar" TEXT,
    "avatar_url" TEXT,
    "roles" "CreatorRole"[] DEFAULT ARRAY['SPEAKER']::"CreatorRole"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creators_pkey" PRIMARY KEY ("id")
);

-- CreateTable audio_series
CREATE TABLE "audio_series" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "title_ar" TEXT,
    "description" TEXT,
    "description_ar" TEXT,
    "cover_image_url" TEXT,
    "type" "SeriesType" NOT NULL DEFAULT 'LECTURE_SERIES',
    "creator_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audio_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable audio_sources
CREATE TABLE "audio_sources" (
    "id" TEXT NOT NULL,
    "source_type" "AudioSourceType" NOT NULL DEFAULT 'EXTERNAL_URL',
    "storage_provider" TEXT,
    "storage_key" TEXT,
    "external_url" TEXT,
    "download_url" TEXT,
    "format" TEXT NOT NULL DEFAULT 'audio/mpeg',
    "duration_seconds" INTEGER,
    "bitrate_kbps" INTEGER,
    "file_size_bytes" BIGINT,
    "accepts_ranges" BOOLEAN,
    "provider_name" TEXT NOT NULL,
    "attribution_text" TEXT,
    "license_type" TEXT,
    "license_proof_url" TEXT,
    "is_streaming_permitted" BOOLEAN NOT NULL DEFAULT false,
    "is_download_permitted" BOOLEAN NOT NULL DEFAULT false,
    "rights_status" "RightsStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "rights_verified_at" TIMESTAMP(3),
    "rights_verified_by" TEXT,
    "takedown_reason" TEXT,
    "technical_status" "TechnicalSourceStatus" NOT NULL DEFAULT 'UNCHECKED',
    "last_technical_check_at" TIMESTAMP(3),
    "technical_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audio_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable audio_items
CREATE TABLE "audio_items" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "title_ar" TEXT,
    "description" TEXT,
    "description_ar" TEXT,
    "cover_image_url" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "category_id" TEXT NOT NULL,
    "creator_id" TEXT,
    "audio_source_id" TEXT,
    "series_id" TEXT,
    "episode_number" INTEGER,
    "season_number" INTEGER NOT NULL DEFAULT 1,
    "surah_number" INTEGER,
    "rewayah" TEXT,
    "recitation_style" TEXT,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audio_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "creators_slug_key" ON "creators"("slug");
CREATE INDEX "creators_roles_idx" ON "creators" USING GIN ("roles");

-- CreateIndex
CREATE UNIQUE INDEX "audio_series_slug_key" ON "audio_series"("slug");
CREATE INDEX "audio_series_type_idx" ON "audio_series"("type");
CREATE INDEX "audio_series_creator_id_idx" ON "audio_series"("creator_id");

-- CreateIndex
CREATE INDEX "audio_sources_rights_status_technical_status_is_streaming_p_idx" ON "audio_sources"("rights_status", "technical_status", "is_streaming_permitted");

-- CreateIndex
CREATE UNIQUE INDEX "audio_items_slug_key" ON "audio_items"("slug");
CREATE UNIQUE INDEX "audio_items_audio_source_id_key" ON "audio_items"("audio_source_id");
CREATE INDEX "audio_items_status_category_id_idx" ON "audio_items"("status", "category_id");
CREATE INDEX "audio_items_creator_id_status_idx" ON "audio_items"("creator_id", "status");
CREATE INDEX "audio_items_series_id_season_number_episode_number_idx" ON "audio_items"("series_id", "season_number", "episode_number");
CREATE INDEX "audio_items_surah_number_idx" ON "audio_items"("surah_number");
CREATE UNIQUE INDEX "audio_items_series_id_season_number_episode_number_key" ON "audio_items"("series_id", "season_number", "episode_number");

-- AddForeignKey
ALTER TABLE "audio_series" ADD CONSTRAINT "audio_series_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_items" ADD CONSTRAINT "audio_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_items" ADD CONSTRAINT "audio_items_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_items" ADD CONSTRAINT "audio_items_audio_source_id_fkey" FOREIGN KEY ("audio_source_id") REFERENCES "audio_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_items" ADD CONSTRAINT "audio_items_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "audio_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- PostgreSQL CHECK Constraints for Data Integrity
ALTER TABLE "audio_sources" ADD CONSTRAINT "chk_audio_source_type_consistency" CHECK (
  (source_type = 'DIRECT_UPLOAD' AND storage_provider IS NOT NULL AND storage_key IS NOT NULL AND external_url IS NULL) OR
  (source_type = 'EXTERNAL_URL' AND external_url IS NOT NULL AND storage_key IS NULL)
);

ALTER TABLE "audio_items" ADD CONSTRAINT "chk_audio_item_surah_number_range" CHECK (
  surah_number IS NULL OR (surah_number >= 1 AND surah_number <= 114)
);

ALTER TABLE "audio_items" ADD CONSTRAINT "chk_audio_item_series_episode_integrity" CHECK (
  (series_id IS NULL) OR
  (series_id IS NOT NULL AND episode_number IS NOT NULL AND episode_number >= 1)
);

ALTER TABLE "audio_items" ADD CONSTRAINT "chk_audio_item_season_number_positive" CHECK (
  season_number >= 1
);
