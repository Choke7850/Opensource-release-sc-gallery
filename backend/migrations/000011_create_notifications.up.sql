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

-- 000011_create_notifications.up.sql
-- In-app real-time notification feed for students, members, and admins with quick actions

CREATE TABLE IF NOT EXISTS notifications (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audience                TEXT NOT NULL CHECK (audience IN ('all', 'admins', 'user')),
    target_user_id          UUID REFERENCES users(id) ON DELETE CASCADE,
    kind                    TEXT NOT NULL,
    severity                TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'urgent')),
    title                   TEXT NOT NULL,
    message                 TEXT NOT NULL DEFAULT '',
    actor_name              TEXT NOT NULL DEFAULT '',
    primary_action_label    TEXT NOT NULL DEFAULT '',
    primary_action_url      TEXT NOT NULL DEFAULT '',
    secondary_action_label  TEXT NOT NULL DEFAULT '',
    secondary_action_url    TEXT NOT NULL DEFAULT '',
    ref_type                TEXT NOT NULL DEFAULT '',
    ref_id                  TEXT NOT NULL DEFAULT '',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_audience_created
    ON notifications (audience, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_target_user_created
    ON notifications (target_user_id, created_at DESC)
    WHERE target_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS notification_reads (
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_reads_user
    ON notification_reads (user_id, read_at DESC);
