-- 000029_phase6_rewards_and_for_you.up.sql
-- Phase 6: My Rewards & Achievements Vault, Admin Upload Awards,
-- and Personalized "For You" Feed Affinity Ranking.

CREATE TABLE IF NOT EXISTS user_activity_counters (
    user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    photos_viewed     BIGINT NOT NULL DEFAULT 0,
    photos_liked      BIGINT NOT NULL DEFAULT 0,
    photos_saved      BIGINT NOT NULL DEFAULT 0,
    photos_downloaded BIGINT NOT NULL DEFAULT 0,
    stories_shared    BIGINT NOT NULL DEFAULT 0,
    ai_searches       BIGINT NOT NULL DEFAULT 0,
    face_searches     BIGINT NOT NULL DEFAULT 0,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_reward_unlocks (
    id          BIGSERIAL PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_code  TEXT NOT NULL,
    unlock_rank BIGINT NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, badge_code)
);

CREATE INDEX IF NOT EXISTS idx_user_reward_unlocks_badge
    ON user_reward_unlocks (badge_code, unlock_rank ASC);

CREATE INDEX IF NOT EXISTS idx_user_reward_unlocks_user
    ON user_reward_unlocks (user_id, unlocked_at DESC);

CREATE TABLE IF NOT EXISTS user_feed_affinity (
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dimension  TEXT NOT NULL CHECK (dimension IN ('category', 'event', 'photographer', 'orientation')),
    key        TEXT NOT NULL,
    score      DOUBLE PRECISION NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, dimension, key)
);

CREATE INDEX IF NOT EXISTS idx_user_feed_affinity_user_dim
    ON user_feed_affinity (user_id, dimension, score DESC);

-- Seed initial counters for existing users from live likes & favorites so rewards appear immediately
INSERT INTO user_activity_counters (user_id, photos_liked, photos_saved, updated_at)
SELECT
    u.id,
    COALESCE((SELECT COUNT(*) FROM photo_likes pl WHERE pl.user_id = u.id), 0)::bigint,
    COALESCE((SELECT COUNT(*) FROM photo_favorites pf WHERE pf.user_id = u.id), 0)::bigint,
    NOW()
FROM users u
ON CONFLICT (user_id) DO NOTHING;
