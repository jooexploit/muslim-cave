-- Drop redundant duplicate indexes
DROP INDEX IF EXISTS "admin_sessions_session_token_idx";
DROP INDEX IF EXISTS "music_free_jobs_claim_token_idx";
DROP INDEX IF EXISTS "radio_stations_streaming_permission_status_idx";
DROP INDEX IF EXISTS "telegram_notification_tokens_token_idx";
DROP INDEX IF EXISTS "telegram_user_subscriptions_session_token_hash_idx";

-- Create foreign key performance indexes
CREATE INDEX IF NOT EXISTS "admin_audit_logs_admin_user_id_idx" ON "admin_audit_logs"("admin_user_id");
CREATE INDEX IF NOT EXISTS "admin_sessions_admin_user_id_idx" ON "admin_sessions"("admin_user_id");
CREATE INDEX IF NOT EXISTS "audio_items_category_id_idx" ON "audio_items"("category_id");
CREATE INDEX IF NOT EXISTS "audio_items_created_at_idx" ON "audio_items"("created_at");
CREATE INDEX IF NOT EXISTS "audio_series_created_at_idx" ON "audio_series"("created_at");
CREATE INDEX IF NOT EXISTS "categories_parentId_idx" ON "categories"("parentId");
CREATE INDEX IF NOT EXISTS "music_free_jobs_status_queued_at_idx" ON "music_free_jobs"("status", "queued_at");
CREATE INDEX IF NOT EXISTS "music_free_jobs_catalog_item_id_idx" ON "music_free_jobs"("catalog_item_id");
CREATE INDEX IF NOT EXISTS "radio_stations_status_is_active_is_visible_streaming_permis_idx" ON "radio_stations"("status", "is_active", "is_visible", "streaming_permission_status");
