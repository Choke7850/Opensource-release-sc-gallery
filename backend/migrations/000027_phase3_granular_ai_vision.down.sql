DROP TABLE IF EXISTS ai_vision_categories;
DROP INDEX IF EXISTS idx_photo_vision_auto_discovered;
DROP INDEX IF EXISTS idx_photo_vision_group;
DROP INDEX IF EXISTS idx_photo_vision_taxonomy_ver;

ALTER TABLE photo_vision_index
    DROP COLUMN IF EXISTS primary_confidence,
    DROP COLUMN IF EXISTS is_auto_discovered,
    DROP COLUMN IF EXISTS category_group,
    DROP COLUMN IF EXISTS taxonomy_version;
