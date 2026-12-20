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
