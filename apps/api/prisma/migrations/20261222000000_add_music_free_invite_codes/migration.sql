CREATE TABLE "music_free_invite_codes" (
    "id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "code_prefix" TEXT NOT NULL,
    "label" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "redeemed_at" TIMESTAMP(3),
    "redeemed_by_user_id" TEXT,
    "redeemed_session_hash" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "music_free_invite_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "music_free_invite_codes_code_hash_key" ON "music_free_invite_codes"("code_hash");
CREATE INDEX "music_free_invite_codes_redeemed_by_user_id_idx" ON "music_free_invite_codes"("redeemed_by_user_id");
CREATE INDEX "music_free_invite_codes_is_active_redeemed_at_idx" ON "music_free_invite_codes"("is_active", "redeemed_at");
CREATE INDEX "music_free_invite_codes_expires_at_idx" ON "music_free_invite_codes"("expires_at");

ALTER TABLE "music_free_invite_codes" ADD CONSTRAINT "music_free_invite_codes_redeemed_by_user_id_fkey"
  FOREIGN KEY ("redeemed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
