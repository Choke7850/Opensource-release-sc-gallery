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

-- 000013_create_zip_upload_sessions.up.sql
-- Resumable chunked ZIP upload sessions (strictly for super_admin bulk archive imports)

CREATE TABLE IF NOT EXISTS zip_upload_sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id          UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    album_id          UUID NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    photographer_id   UUID NOT NULL REFERENCES users(id),
    filename          TEXT NOT NULL,
    file_fingerprint  TEXT NOT NULL,
    total_size        BIGINT NOT NULL CHECK (total_size > 0),
    chunk_size        INTEGER NOT NULL CHECK (chunk_size > 0),
    total_chunks      INTEGER NOT NULL CHECK (total_chunks > 0),
    uploaded_chunks   JSONB NOT NULL DEFAULT '[]'::jsonb,
    uploaded_bytes    BIGINT NOT NULL DEFAULT 0,
    status            TEXT NOT NULL DEFAULT 'uploading'
                      CHECK (status IN ('uploading', 'assembling', 'extracting', 'completed', 'failed', 'cancelled')),
    extracted_total   INTEGER NOT NULL DEFAULT 0,
    enqueued_count    INTEGER NOT NULL DEFAULT 0,
    skipped_count     INTEGER NOT NULL DEFAULT 0,
    failed_count      INTEGER NOT NULL DEFAULT 0,
    error_message     TEXT NOT NULL DEFAULT '',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_zip_upload_sessions_resume
    ON zip_upload_sessions (user_id, file_fingerprint, status)
    WHERE status = 'uploading';

CREATE INDEX IF NOT EXISTS idx_zip_upload_sessions_user_created
    ON zip_upload_sessions (user_id, created_at DESC);
