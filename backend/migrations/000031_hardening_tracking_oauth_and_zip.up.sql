-- 000031_hardening_tracking_oauth_and_zip.up.sql
-- Adds server-side one-time OAuth state replay protection, guest issue report tracking token hashes,
-- optional technical diagnostics field, and persistent DB-backed chunked video report sessions.

CREATE TABLE IF NOT EXISTS oauth_consumed_states (
    state_hash TEXT PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oauth_consumed_states_expires
    ON oauth_consumed_states (expires_at);

ALTER TABLE issue_reports
    ADD COLUMN IF NOT EXISTS tracking_token_hash TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS technical_details TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS report_video_sessions (
    id                 UUID PRIMARY KEY,
    user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    original_name      TEXT NOT NULL,
    total_size         BIGINT NOT NULL,
    total_chunks       INT NOT NULL,
    chunk_size         INT NOT NULL,
    duration_sec       DOUBLE PRECISION NOT NULL DEFAULT 0,
    uploaded_chunks    INT[] NOT NULL DEFAULT '{}',
    completed          BOOLEAN NOT NULL DEFAULT FALSE,
    final_abs_path     TEXT NOT NULL DEFAULT '',
    detected_mime      TEXT NOT NULL DEFAULT '',
    detected_ext       TEXT NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_video_sessions_user
    ON report_video_sessions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_report_video_sessions_updated
    ON report_video_sessions (updated_at);
