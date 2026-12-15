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

CREATE TABLE IF NOT EXISTS user_notification_preferences (
    user_id             UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
    email_uploads       BOOLEAN NOT NULL DEFAULT TRUE,
    email_announcements BOOLEAN NOT NULL DEFAULT TRUE,
    email_account       BOOLEAN NOT NULL DEFAULT TRUE,
    browser_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notif_prefs_email_uploads
    ON user_notification_preferences (user_id)
    WHERE email_enabled = TRUE AND email_uploads = TRUE;

CREATE INDEX IF NOT EXISTS idx_user_notif_prefs_email_announcements
    ON user_notification_preferences (user_id)
    WHERE email_enabled = TRUE AND email_announcements = TRUE;
