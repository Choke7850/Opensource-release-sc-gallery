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

-- Migration 000023: External Contributor Upload Links, Isolated Moderation Queue, AI NSFW Screening, and External Photo Credits

ALTER TABLE photos
    ADD COLUMN IF NOT EXISTS is_external_submission BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS external_credit_name VARCHAR(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS external_credit_instagram VARCHAR(80) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS external_upload_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(80) NOT NULL UNIQUE,
    is_random_token BOOLEAN NOT NULL DEFAULT FALSE,
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    require_login BOOLEAN NOT NULL DEFAULT FALSE,
    max_photos INTEGER CHECK (max_photos IS NULL OR max_photos > 0),
    max_per_uploader INTEGER CHECK (max_per_uploader IS NULL OR max_per_uploader > 0),
    uploaded_count INTEGER NOT NULL DEFAULT 0 CHECK (uploaded_count >= 0),
    starts_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    default_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
    default_album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
    ai_nsfw_mode VARCHAR(24) NOT NULL DEFAULT 'quarantine' CHECK (ai_nsfw_mode IN ('quarantine', 'auto_reject')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_upload_links_active_created
    ON external_upload_links (is_active, created_at DESC);

CREATE TABLE IF NOT EXISTS external_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id UUID NOT NULL REFERENCES external_upload_links(id) ON DELETE CASCADE,
    contributor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    contributor_name VARCHAR(120) NOT NULL DEFAULT '',
    contributor_instagram VARCHAR(80) NOT NULL DEFAULT '',
    show_credit_public BOOLEAN NOT NULL DEFAULT TRUE,
    note TEXT NOT NULL DEFAULT '',
    original_filename VARCHAR(255) NOT NULL DEFAULT '',
    staging_rel_path TEXT NOT NULL,
    thumb_rel_path TEXT NOT NULL DEFAULT '',
    mime_type VARCHAR(64) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0),
    file_hash BYTEA NOT NULL,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    nsfw_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (nsfw_status IN ('pending', 'safe', 'warning', 'nsfw', 'manual_review')),
    nsfw_score REAL NOT NULL DEFAULT 0,
    nsfw_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_suggested_category VARCHAR(120) NOT NULL DEFAULT '',
    ai_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_scene_summary TEXT NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    reject_reason TEXT NOT NULL DEFAULT '',
    promoted_photo_id UUID REFERENCES photos(id) ON DELETE SET NULL,
    promoted_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
    promoted_album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
    uploader_fingerprint VARCHAR(64) NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_submissions_queue
    ON external_submissions (status, nsfw_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_external_submissions_link_status
    ON external_submissions (link_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_external_submissions_link_uploader
    ON external_submissions (link_id, uploader_fingerprint);

CREATE INDEX IF NOT EXISTS idx_external_submissions_file_hash
    ON external_submissions (file_hash);
