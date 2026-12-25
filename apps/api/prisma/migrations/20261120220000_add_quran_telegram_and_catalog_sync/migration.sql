-- DropIndex
DROP INDEX "music_free_jobs_result_asset_id_key";

-- AlterTable
ALTER TABLE "audio_items" ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "mushaf_id" TEXT;

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "cover_image_url" TEXT;

-- AlterTable
ALTER TABLE "creators" ADD COLUMN     "display_order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "is_featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "search_aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "music_free_jobs" ADD COLUMN     "claim_token" TEXT,
ADD COLUMN     "claim_token_expires_at" TIMESTAMP(3),
ADD COLUMN     "telegram_chat_id" TEXT,
ADD COLUMN     "telegram_language" TEXT DEFAULT 'ar',
ADD COLUMN     "telegram_notification_sent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "telegram_notification_sent_at" TIMESTAMP(3),
ADD COLUMN     "telegram_username" TEXT;

-- AlterTable
ALTER TABLE "system_status" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "browse_sections" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "title_ar" TEXT,
    "description" TEXT,
    "description_ar" TEXT,
    "cover_image_url" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "type" TEXT NOT NULL DEFAULT 'CATEGORY_GRID',
    "target_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "browse_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quran_providers" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "official_url" TEXT NOT NULL,
    "permission_url" TEXT,
    "permission_review_date" TIMESTAMP(3),
    "license_statement" TEXT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sync_status" TEXT NOT NULL DEFAULT 'IDLE',
    "last_sync_at" TIMESTAMP(3),
    "last_sync_details" JSONB,
    "total_reciters" INTEGER NOT NULL DEFAULT 0,
    "total_mushafs" INTEGER NOT NULL DEFAULT 0,
    "total_surahs" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quran_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quran_reciter_mappings" (
    "id" TEXT NOT NULL,
    "provider_key" TEXT NOT NULL,
    "external_reciter_id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "provider_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quran_reciter_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quran_mushafs" (
    "id" TEXT NOT NULL,
    "provider_key" TEXT NOT NULL,
    "external_mushaf_id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "series_id" TEXT,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "rewayah" TEXT,
    "rewayah_id" INTEGER,
    "recitation_style" TEXT,
    "server_url" TEXT NOT NULL,
    "surah_total" INTEGER NOT NULL,
    "surah_list" TEXT NOT NULL,
    "available_surah_count" INTEGER NOT NULL DEFAULT 0,
    "is_complete" BOOLEAN NOT NULL DEFAULT false,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quran_mushafs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_notification_tokens" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "session_token_hash" TEXT NOT NULL,
    "chat_id" TEXT,
    "language" TEXT NOT NULL DEFAULT 'ar',
    "is_used" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_notification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_user_subscriptions" (
    "id" TEXT NOT NULL,
    "session_token_hash" TEXT NOT NULL,
    "chat_id" TEXT NOT NULL,
    "telegram_username" TEXT,
    "language" TEXT NOT NULL DEFAULT 'ar',
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "telegram_user_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "browse_sections_slug_key" ON "browse_sections"("slug");

-- CreateIndex
CREATE INDEX "browse_sections_display_order_idx" ON "browse_sections"("display_order");

-- CreateIndex
CREATE INDEX "browse_sections_is_visible_idx" ON "browse_sections"("is_visible");

-- CreateIndex
CREATE UNIQUE INDEX "quran_providers_key_key" ON "quran_providers"("key");

-- CreateIndex
CREATE INDEX "quran_reciter_mappings_creator_id_idx" ON "quran_reciter_mappings"("creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "quran_reciter_mappings_provider_key_external_reciter_id_key" ON "quran_reciter_mappings"("provider_key", "external_reciter_id");

-- CreateIndex
CREATE UNIQUE INDEX "quran_mushafs_series_id_key" ON "quran_mushafs"("series_id");

-- CreateIndex
CREATE INDEX "quran_mushafs_creator_id_idx" ON "quran_mushafs"("creator_id");

-- CreateIndex
CREATE INDEX "quran_mushafs_is_complete_idx" ON "quran_mushafs"("is_complete");

-- CreateIndex
CREATE INDEX "quran_mushafs_is_enabled_idx" ON "quran_mushafs"("is_enabled");

-- CreateIndex
CREATE INDEX "quran_mushafs_is_published_idx" ON "quran_mushafs"("is_published");

-- CreateIndex
CREATE UNIQUE INDEX "quran_mushafs_provider_key_external_mushaf_id_key" ON "quran_mushafs"("provider_key", "external_mushaf_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_notification_tokens_token_key" ON "telegram_notification_tokens"("token");

-- CreateIndex
CREATE INDEX "telegram_notification_tokens_token_idx" ON "telegram_notification_tokens"("token");

-- CreateIndex
CREATE INDEX "telegram_notification_tokens_job_id_idx" ON "telegram_notification_tokens"("job_id");

-- CreateIndex
CREATE INDEX "telegram_notification_tokens_session_token_hash_idx" ON "telegram_notification_tokens"("session_token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_user_subscriptions_session_token_hash_key" ON "telegram_user_subscriptions"("session_token_hash");

-- CreateIndex
CREATE INDEX "telegram_user_subscriptions_session_token_hash_idx" ON "telegram_user_subscriptions"("session_token_hash");

-- CreateIndex
CREATE INDEX "telegram_user_subscriptions_chat_id_idx" ON "telegram_user_subscriptions"("chat_id");

-- CreateIndex
CREATE UNIQUE INDEX "audio_items_external_id_key" ON "audio_items"("external_id");

-- CreateIndex
CREATE INDEX "audio_items_mushaf_id_idx" ON "audio_items"("mushaf_id");

-- CreateIndex
CREATE INDEX "creators_is_featured_idx" ON "creators"("is_featured");

-- CreateIndex
CREATE INDEX "creators_display_order_idx" ON "creators"("display_order");

-- CreateIndex
CREATE UNIQUE INDEX "music_free_jobs_claim_token_key" ON "music_free_jobs"("claim_token");

-- CreateIndex
CREATE INDEX "music_free_jobs_claim_token_idx" ON "music_free_jobs"("claim_token");

-- CreateIndex
CREATE INDEX "music_free_jobs_result_asset_id_idx" ON "music_free_jobs"("result_asset_id");

-- AddForeignKey
ALTER TABLE "audio_items" ADD CONSTRAINT "audio_items_mushaf_id_fkey" FOREIGN KEY ("mushaf_id") REFERENCES "quran_mushafs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quran_reciter_mappings" ADD CONSTRAINT "quran_reciter_mappings_provider_key_fkey" FOREIGN KEY ("provider_key") REFERENCES "quran_providers"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quran_reciter_mappings" ADD CONSTRAINT "quran_reciter_mappings_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quran_mushafs" ADD CONSTRAINT "quran_mushafs_provider_key_fkey" FOREIGN KEY ("provider_key") REFERENCES "quran_providers"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quran_mushafs" ADD CONSTRAINT "quran_mushafs_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quran_mushafs" ADD CONSTRAINT "quran_mushafs_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "audio_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

