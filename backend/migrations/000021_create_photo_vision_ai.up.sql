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

-- 000021_create_photo_vision_ai.up.sql
-- Stores Multilingual Semantic Vision AI embeddings, auto-categorization, and context tags per photo
-- for natural-language Thai/English photo search and admin context inspection.

CREATE TABLE IF NOT EXISTS photo_vision_index (
    photo_id         UUID PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
    model_version    TEXT NOT NULL DEFAULT 'siglip-base-256-multi',
    primary_category TEXT NOT NULL DEFAULT '',
    tags_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
    tags_text        TEXT NOT NULL DEFAULT '',
    scene_summary    TEXT NOT NULL DEFAULT '',
    dominant_tone    TEXT NOT NULL DEFAULT '',
    embedding        REAL[] NOT NULL DEFAULT '{}',
    status           TEXT NOT NULL DEFAULT 'indexed' CHECK (status IN ('indexed', 'failed')),
    error_message    TEXT NOT NULL DEFAULT '',
    indexed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photo_vision_category
    ON photo_vision_index (primary_category)
    WHERE status = 'indexed';

CREATE INDEX IF NOT EXISTS idx_photo_vision_status_updated
    ON photo_vision_index (status, updated_at DESC);
