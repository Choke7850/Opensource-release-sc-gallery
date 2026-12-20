CREATE TABLE IF NOT EXISTS takedown_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE RESTRICT,
    reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reporter_email TEXT NOT NULL,
    reason_category TEXT NOT NULL,
    reason_detail TEXT NOT NULL DEFAULT '',
    status takedown_status NOT NULL DEFAULT 'open',
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    review_note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_takedown_admin_queue ON takedown_reports (status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_takedown_reporter ON takedown_reports (reporter_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_takedown_photo ON takedown_reports (photo_id);
