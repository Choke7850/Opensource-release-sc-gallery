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

-- 000016: Event Drop Alerts ("เตือนฉันเมื่อลงรูป") subscriptions
CREATE TABLE IF NOT EXISTS event_drop_alerts (
    id BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL DEFAULT '',
    notified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_drop_alerts_pending
    ON event_drop_alerts (event_id)
    WHERE notified_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_event_drop_alerts_user
    ON event_drop_alerts (user_id, created_at DESC);
