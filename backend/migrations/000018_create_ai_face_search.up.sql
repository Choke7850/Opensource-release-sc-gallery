-- ==============================================================================
-- SC Gallery Open-Source / Source-Available Edition
-- Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
-- License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
-- Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
-- Commercial Licensing & Inquiries:
--   Email: choke16614@gmail.com | toolscenter.co@gmail.com
--   Web: https://www.toolscenter.co | https://www.toolscenter.site
--   Fastwork: https://fastwork.com/user/tool
--   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
--   GitHub: https://github.com/Choke7850
-- ==============================================================================

-- 000018_create_ai_face_search.up.sql
-- AI Face Search (GPU Accelerator (Optional) InsightFace buffalo_l):
-- Stores ONLY 512-dim mathematical face embeddings (never original selfies)
-- plus strict PDPA biometric & age >= 13 consent records.

ALTER TABLE photos
    ADD COLUMN IF NOT EXISTS face_indexed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS face_count SMALLINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_photos_face_unindexed
    ON photos (uploaded_at DESC)
    WHERE processing_status = 'ready' AND visibility = 'public' AND face_indexed_at IS NULL;

CREATE TABLE IF NOT EXISTS photo_faces (
    id          BIGSERIAL PRIMARY KEY,
    photo_id    UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    face_index  SMALLINT NOT NULL DEFAULT 0,
    bbox_x      REAL NOT NULL DEFAULT 0,
    bbox_y      REAL NOT NULL DEFAULT 0,
    bbox_w      REAL NOT NULL DEFAULT 0,
    bbox_h      REAL NOT NULL DEFAULT 0,
    det_score   REAL NOT NULL DEFAULT 0,
    embedding   BYTEA NOT NULL, -- 512 x float32 (2048 bytes, little-endian, L2-normalized)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (photo_id, face_index)
);

CREATE INDEX IF NOT EXISTS idx_photo_faces_photo_id ON photo_faces (photo_id);

CREATE TABLE IF NOT EXISTS user_face_consents (
    id                    BIGSERIAL PRIMARY KEY,
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    policy_version        TEXT NOT NULL,
    age_confirmed_13plus  BOOLEAN NOT NULL DEFAULT FALSE,
    guardian_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    biometric_consented   BOOLEAN NOT NULL DEFAULT FALSE,
    ip_address            TEXT NOT NULL DEFAULT '',
    user_agent            TEXT NOT NULL DEFAULT '',
    accepted_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at            TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_user_face_consents_user_active
    ON user_face_consents (user_id, accepted_at DESC)
    WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS user_face_profiles (
    user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    embedding    BYTEA NOT NULL, -- 512 x float32 (2048 bytes, little-endian, L2-normalized)
    det_score    REAL NOT NULL DEFAULT 0,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
