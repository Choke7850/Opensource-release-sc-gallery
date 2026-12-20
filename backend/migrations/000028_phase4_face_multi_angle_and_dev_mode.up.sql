-- 000028_phase4_face_multi_angle_and_dev_mode.up.sql
-- Phase 4: Multi-angle (3-photo front/left/right) face embeddings,
-- multi-face named profiles for Developer Test Mode (council@example.org),
-- and runtime toggle stored in system_runtime_settings (strictly controllable by 2 super-admin emails).

ALTER TABLE user_face_profiles
    ADD COLUMN IF NOT EXISTS angle_embeddings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS angles_count          SMALLINT NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS user_face_named_profiles (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label                 TEXT NOT NULL,
    embedding             BYTEA NOT NULL,
    angle_embeddings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    angles_count          SMALLINT NOT NULL DEFAULT 1,
    det_score             REAL NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_face_named_profiles_user
    ON user_face_named_profiles (user_id, updated_at DESC);

INSERT INTO system_runtime_settings (setting_key, setting_val, updated_at)
VALUES ('face_dev_mode_enabled', '{"enabled": false}'::jsonb, NOW())
ON CONFLICT (setting_key) DO NOTHING;
