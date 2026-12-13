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

CREATE TABLE IF NOT EXISTS photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    short_code TEXT NOT NULL,
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
    album_id UUID NOT NULL REFERENCES albums(id) ON DELETE RESTRICT,
    photographer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    file_hash BYTEA,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    original_path TEXT NOT NULL DEFAULT '',
    preview_path TEXT NOT NULL DEFAULT '',
    thumb_path TEXT NOT NULL DEFAULT '',
    blurhash TEXT NOT NULL DEFAULT '',
    width INT,
    height INT,
    orientation TEXT GENERATED ALWAYS AS (
        CASE
            WHEN width IS NULL OR height IS NULL THEN NULL
            WHEN width > height THEN 'landscape'
            WHEN height > width THEN 'portrait'
            ELSE 'square'
        END
    ) STORED,
    file_size BIGINT NOT NULL,
    camera_model TEXT NOT NULL DEFAULT '',
    lens_model TEXT NOT NULL DEFAULT '',
    taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processing_status photo_processing_status NOT NULL DEFAULT 'pending',
    visibility photo_visibility NOT NULL DEFAULT 'public',
    download_count BIGINT NOT NULL DEFAULT 0,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE events
    DROP CONSTRAINT IF EXISTS fk_events_cover_photo;
ALTER TABLE events
    ADD CONSTRAINT fk_events_cover_photo
    FOREIGN KEY (cover_photo_id) REFERENCES photos(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_photos_short_code ON photos (short_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_photos_file_hash ON photos (file_hash) WHERE file_hash IS NOT NULL;

-- Partial Composite Indexes for blazing-fast Keyset Cursor Pagination & Facets
CREATE INDEX IF NOT EXISTS idx_photos_gallery_latest
    ON photos (taken_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_event
    ON photos (event_id, taken_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_album
    ON photos (album_id, taken_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_photographer
    ON photos (photographer_id, taken_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_uploaded
    ON photos (uploaded_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_downloads
    ON photos (download_count DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_photos_gallery_orientation
    ON photos (event_id, orientation, taken_at DESC, id DESC)
    WHERE processing_status = 'ready' AND visibility = 'public';
