DROP INDEX IF EXISTS idx_events_title_trgm;
DROP INDEX IF EXISTS idx_albums_title_trgm;
DROP INDEX IF EXISTS idx_photos_camera_model_trgm;
DROP INDEX IF EXISTS idx_photos_short_code_trgm;
DROP INDEX IF EXISTS idx_pvi_search_blob_trgm;
ALTER TABLE photo_vision_index DROP COLUMN IF EXISTS search_blob;
