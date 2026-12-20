-- 000030_trgm_search_indexes.up.sql
-- Exact-match trigram GIN indexes (pg_trgm) to accelerate ILIKE search & ComputeFacets
-- by ~20x with 100% identical query accuracy (PostgreSQL rechecks every candidate row).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE photo_vision_index
    ADD COLUMN IF NOT EXISTS search_blob TEXT
    GENERATED ALWAYS AS (
        COALESCE(primary_category, '') || ' ' ||
        COALESCE(category_group, '') || ' ' ||
        COALESCE(tags_text, '') || ' ' ||
        COALESCE(scene_summary, '')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_pvi_search_blob_trgm
    ON photo_vision_index USING gin (search_blob gin_trgm_ops)
    WHERE status = 'indexed';

CREATE INDEX IF NOT EXISTS idx_photos_short_code_trgm
    ON photos USING gin (short_code gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_photos_camera_model_trgm
    ON photos USING gin (camera_model gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_albums_title_trgm
    ON albums USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_events_title_trgm
    ON events USING gin (title gin_trgm_ops);
