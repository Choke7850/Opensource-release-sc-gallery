-- 000027_phase3_granular_ai_vision.up.sql
-- Phase 3: 300+ fine-grained AI Vision categories, dynamic open-vocabulary auto-discovery,
-- taxonomy versioning for full-catalog re-indexing, and category registry table.

ALTER TABLE photo_vision_index
    ADD COLUMN IF NOT EXISTS taxonomy_version   TEXT NOT NULL DEFAULT 'v1_legacy',
    ADD COLUMN IF NOT EXISTS category_group     TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS is_auto_discovered BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS primary_confidence REAL NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_photo_vision_taxonomy_ver
    ON photo_vision_index (taxonomy_version)
    WHERE status = 'indexed';

CREATE INDEX IF NOT EXISTS idx_photo_vision_group
    ON photo_vision_index (category_group)
    WHERE status = 'indexed';

CREATE INDEX IF NOT EXISTS idx_photo_vision_auto_discovered
    ON photo_vision_index (is_auto_discovered)
    WHERE status = 'indexed' AND is_auto_discovered = TRUE;

CREATE TABLE IF NOT EXISTS ai_vision_categories (
    category           TEXT PRIMARY KEY,
    category_group     TEXT NOT NULL DEFAULT 'ทั่วไป',
    is_auto_discovered BOOLEAN NOT NULL DEFAULT FALSE,
    photo_count        BIGINT NOT NULL DEFAULT 0,
    first_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_vision_categories_count
    ON ai_vision_categories (photo_count DESC, category ASC);
