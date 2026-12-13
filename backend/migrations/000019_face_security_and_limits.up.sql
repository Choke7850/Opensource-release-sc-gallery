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

-- 000019_face_security_and_limits.up.sql
-- Anti-stalking Face-Lock security:
-- - Locks 1 account = 1 owner face (anchor_embedding)
-- - Tracks weekly (1/7d) and monthly (2/30d) face update quotas
-- - Tracks mismatch strikes and permanently bans AI access at 4+ non-self attempts
-- - Preserves non-biometric abuse/quota records even if user deletes biometric profile under PDPA

CREATE TABLE IF NOT EXISTS user_face_security (
    user_id               UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    anchor_embedding      BYTEA NULL, -- 512 x float32 owner anchor; cleared on PDPA delete
    mismatch_strikes      INT NOT NULL DEFAULT 0,
    is_permanently_banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_at             TIMESTAMPTZ NULL,
    ban_reason            TEXT NOT NULL DEFAULT '',
    last_changed_at       TIMESTAMPTZ NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_face_change_logs (
    id          BIGSERIAL PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type  TEXT NOT NULL, -- 'enroll' | 'update_ok' | 'mismatch_strike' | 'auto_ban' | 'pdpa_delete' | 'admin_unban'
    similarity  REAL NOT NULL DEFAULT 0,
    ip_address  TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_face_change_logs_user_time
    ON user_face_change_logs (user_id, created_at DESC);

-- Backfill anchor_embedding for any existing saved profiles so current users are protected immediately
INSERT INTO user_face_security (user_id, anchor_embedding, last_changed_at, updated_at)
SELECT user_id, embedding, updated_at, NOW()
FROM user_face_profiles
ON CONFLICT (user_id) DO NOTHING;
