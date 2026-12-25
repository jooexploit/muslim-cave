-- CreateEnum
CREATE TYPE "CategoryContentKind" AS ENUM ('AUDIO_ITEMS', 'RADIO_STATIONS');

-- CreateEnum
CREATE TYPE "RadioStationType" AS ENUM ('QURAN', 'ISLAMIC_PROGRAMMING', 'ISLAMIC_TALK');

-- CreateEnum
CREATE TYPE "RadioStreamProtocol" AS ENUM ('MP3', 'AAC', 'HLS', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "StreamingPermissionStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED', 'EXPIRED');

-- AlterEnum
ALTER TYPE "CategoryLayoutType" ADD VALUE IF NOT EXISTS 'RADIO_STATIONS';

-- AlterTable
ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "content_kind" "CategoryContentKind" NOT NULL DEFAULT 'AUDIO_ITEMS';

-- CreateTable
CREATE TABLE IF NOT EXISTS "radio_stations" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "description" TEXT,
    "description_ar" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'EG',
    "country_name" TEXT,
    "country_name_ar" TEXT,
    "city" TEXT,
    "city_ar" TEXT,
    "broadcaster_name" TEXT NOT NULL,
    "station_type" "RadioStationType" NOT NULL DEFAULT 'QURAN',
    "stream_url" TEXT NOT NULL,
    "fallback_stream_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "stream_protocol" "RadioStreamProtocol" NOT NULL DEFAULT 'HLS',
    "mime_type" TEXT,
    "official_page_url" TEXT,
    "source_provider" TEXT NOT NULL DEFAULT 'OFFICIAL_BROADCASTER',
    "source_reference_url" TEXT,
    "streaming_permission_status" "StreamingPermissionStatus" NOT NULL DEFAULT 'PENDING',
    "streaming_permission_evidence" TEXT,
    "download_permitted" BOOLEAN NOT NULL DEFAULT false,
    "public_attribution" TEXT,
    "public_attribution_ar" TEXT,
    "rights_reviewed_at" TIMESTAMP(3),
    "rights_reviewed_by" TEXT,
    "category_id" TEXT NOT NULL,
    "cover_image_url" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "technical_status" "TechnicalSourceStatus" NOT NULL DEFAULT 'UNCHECKED',
    "last_checked_at" TIMESTAMP(3),
    "last_error_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "radio_stations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "radio_stations_slug_key" ON "radio_stations"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_category_id_idx" ON "radio_stations"("category_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_status_is_active_is_visible_idx" ON "radio_stations"("status", "is_active", "is_visible");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_is_featured_idx" ON "radio_stations"("is_featured");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_display_order_idx" ON "radio_stations"("display_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_streaming_permission_status_idx" ON "radio_stations"("streaming_permission_status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "radio_stations_country_code_idx" ON "radio_stations"("country_code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "categories_content_kind_idx" ON "categories"("content_kind");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'radio_stations_category_id_fkey'
    ) THEN
        ALTER TABLE "radio_stations" ADD CONSTRAINT "radio_stations_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
