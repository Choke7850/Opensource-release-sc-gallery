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

-- 000020_create_issue_reports.up.sql
-- System Issue Reports (manual user reports, urgent reports, and automatic client error reports)
-- plus private media attachments (up to 5 images + 1 video per authenticated report).

CREATE TABLE IF NOT EXISTS issue_reports (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_code        TEXT NOT NULL UNIQUE,
    source             TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto')),
    urgency            TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('normal', 'urgent')),
    category           TEXT NOT NULL DEFAULT 'bug',
    title              TEXT NOT NULL,
    description        TEXT NOT NULL,
    attachment_note    TEXT NOT NULL DEFAULT '',
    page_url           TEXT NOT NULL DEFAULT '',
    error_fingerprint  TEXT NOT NULL DEFAULT '',
    error_stack        TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
    reporter_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
    reporter_name      TEXT NOT NULL DEFAULT '',
    reporter_email     TEXT NOT NULL DEFAULT '',
    reporter_ip        TEXT NOT NULL DEFAULT '',
    user_agent         TEXT NOT NULL DEFAULT '',
    admin_note         TEXT NOT NULL DEFAULT '',
    resolved_by        UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at        TIMESTAMPTZ,
    occurrence_count   INTEGER NOT NULL DEFAULT 1,
    last_occurred_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_issue_reports_status_created
    ON issue_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_issue_reports_source_urgency
    ON issue_reports (source, urgency, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_issue_reports_fingerprint_recent
    ON issue_reports (error_fingerprint, last_occurred_at DESC)
    WHERE error_fingerprint <> '';

CREATE TABLE IF NOT EXISTS issue_report_attachments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id   UUID NOT NULL REFERENCES issue_reports(id) ON DELETE CASCADE,
    media_type  TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL,
    size_bytes  BIGINT NOT NULL DEFAULT 0,
    rel_path    TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_issue_report_attachments_report_id
    ON issue_report_attachments (report_id, created_at ASC);
