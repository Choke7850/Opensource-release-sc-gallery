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

-- 000015: Photo Likes (guest + user), Favorites/Bookmarks (user), User Activity History, and Smart Download Error Diagnostics
ALTER TABLE photos
ADD COLUMN IF NOT EXISTS like_count BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS favorite_count BIGINT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS photo_likes (
    id BIGSERIAL PRIMARY KEY,
    photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    actor_key TEXT NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE
    SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (photo_id, actor_key)
);
CREATE INDEX IF NOT EXISTS idx_photo_likes_actor ON photo_likes (actor_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photo_likes_user ON photo_likes (user_id, created_at DESC)
WHERE user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS photo_favorites (
    id BIGSERIAL PRIMARY KEY,
    photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (photo_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_photo_favorites_user ON photo_favorites (user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS user_activity_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    photo_id UUID REFERENCES photos(id) ON DELETE
    SET NULL,
        photo_short_code TEXT NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_activity_logs_user ON user_activity_logs (user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS client_error_reports (
    id BIGSERIAL PRIMARY KEY,
    error_code TEXT NOT NULL,
    http_status INT NOT NULL DEFAULT 0,
    photo_id UUID REFERENCES photos(id) ON DELETE
    SET NULL,
        photo_short_code TEXT NOT NULL DEFAULT '',
        download_kind TEXT NOT NULL DEFAULT 'single',
        user_id UUID REFERENCES users(id) ON DELETE
    SET NULL,
        user_email TEXT NOT NULL DEFAULT '',
        ip_address TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_client_error_reports_dedup ON client_error_reports (error_code, photo_short_code, created_at DESC);