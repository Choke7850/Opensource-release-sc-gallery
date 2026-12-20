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
