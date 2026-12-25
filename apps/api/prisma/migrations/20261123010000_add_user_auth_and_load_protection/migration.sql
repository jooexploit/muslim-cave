-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('USER', 'PREMIUM_USER', 'BANNED');

-- AlterTable
ALTER TABLE "public"."admin_users" ADD COLUMN IF NOT EXISTS "last_totp_counter" BIGINT;

-- AlterTable
ALTER TABLE "public"."music_free_assets" ADD COLUMN IF NOT EXISTS "user_id" TEXT;

-- AlterTable
ALTER TABLE "public"."music_free_jobs" ADD COLUMN IF NOT EXISTS "user_id" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."daily_platform_metrics" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "unique_visitors_count" INTEGER NOT NULL DEFAULT 0,
    "total_audio_streams" INTEGER NOT NULL DEFAULT 0,
    "new_telegram_registrations" INTEGER NOT NULL DEFAULT 0,
    "active_telegram_users" INTEGER NOT NULL DEFAULT 0,
    "music_free_jobs_count" INTEGER NOT NULL DEFAULT 0,
    "music_free_minutes_processed" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_platform_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."user_quotas" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "daily_duration_seconds_limit" INTEGER NOT NULL DEFAULT 1800,
    "daily_duration_seconds_used" INTEGER NOT NULL DEFAULT 0,
    "daily_reset_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "max_concurrent_jobs" INTEGER NOT NULL DEFAULT 1,
    "active_jobs_count" INTEGER NOT NULL DEFAULT 0,
    "total_jobs_completed" INTEGER NOT NULL DEFAULT 0,
    "total_audio_seconds_processed" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_quotas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."user_sessions" (
    "id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" TEXT NOT NULL,
    "telegram_id" BIGINT NOT NULL,
    "username" TEXT,
    "first_name" TEXT,
    "last_name" TEXT,
    "photo_url" TEXT,
    "role" "public"."UserRole" NOT NULL DEFAULT 'USER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_suspended" BOOLEAN NOT NULL DEFAULT false,
    "suspension_reason" TEXT,
    "last_active_at" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "daily_platform_metrics_date_key" ON "public"."daily_platform_metrics"("date" ASC);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_quotas_user_id_key" ON "public"."user_quotas"("user_id" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_sessions_expires_at_idx" ON "public"."user_sessions"("expires_at" ASC);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_session_token_key" ON "public"."user_sessions"("session_token" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_idx" ON "public"."user_sessions"("user_id" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "users_last_active_at_idx" ON "public"."users"("last_active_at" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "users_telegram_id_idx" ON "public"."users"("telegram_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "users_telegram_id_key" ON "public"."users"("telegram_id" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "music_free_assets_user_id_idx" ON "public"."music_free_assets"("user_id" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "music_free_jobs_user_id_status_idx" ON "public"."music_free_jobs"("user_id" ASC, "status" ASC);

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_free_assets_user_id_fkey') THEN
    ALTER TABLE "public"."music_free_assets" ADD CONSTRAINT "music_free_assets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_free_jobs_user_id_fkey') THEN
    ALTER TABLE "public"."music_free_jobs" ADD CONSTRAINT "music_free_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_quotas_user_id_fkey') THEN
    ALTER TABLE "public"."user_quotas" ADD CONSTRAINT "user_quotas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_user_id_fkey') THEN
    ALTER TABLE "public"."user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
