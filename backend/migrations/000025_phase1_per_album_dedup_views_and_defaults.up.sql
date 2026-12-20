-- 000025: Phase 1 — Per-Album Content-Addressed Deduplication, Failed Duplicate Photo Recovery,
--         Photo View Counts, Default-ON User Notification Preferences, and Auto-Like Sync

-- 1. Switch SHA-256 uniqueness from global to per-album so the same canonical media file
--    can appear across multiple albums with zero duplicate disk storage.
DROP INDEX IF EXISTS idx_photos_file_hash;

CREATE UNIQUE INDEX IF NOT EXISTS idx_photos_album_file_hash
    ON photos (album_id, file_hash)
    WHERE file_hash IS NOT NULL AND visibility <> 'deleted';

CREATE INDEX IF NOT EXISTS idx_photos_file_hash_lookup
    ON photos (file_hash)
    WHERE file_hash IS NOT NULL AND processing_status = 'ready' AND visibility <> 'deleted';

CREATE INDEX IF NOT EXISTS idx_photos_original_path_ref
    ON photos (original_path)
    WHERE original_path <> '';

CREATE INDEX IF NOT EXISTS idx_photos_preview_path_ref
    ON photos (preview_path)
    WHERE preview_path <> '';

CREATE INDEX IF NOT EXISTS idx_photos_thumb_path_ref
    ON photos (thumb_path)
    WHERE thumb_path <> '';

-- 2. Recover failed cross-album duplicate uploads by linking them to the single canonical media copy
--    (deduplicated per album_id + file_hash so intra-album duplicates are never created).
WITH canonical_ready AS (
    SELECT DISTINCT ON (original_filename, file_size)
        original_filename,
        file_size,
        file_hash,
        mime_type,
        original_path,
        preview_path,
        thumb_path,
        blurhash,
        width,
        height,
        camera_model,
        lens_model,
        taken_at
    FROM photos
    WHERE processing_status = 'ready'
      AND visibility = 'public'
      AND file_hash IS NOT NULL
      AND original_path <> ''
      AND preview_path <> ''
      AND thumb_path <> ''
    ORDER BY original_filename, file_size, uploaded_at ASC, id ASC
),
matched_failed AS (
    SELECT
        p.id AS photo_id,
        p.album_id,
        c.file_hash,
        c.mime_type,
        c.original_path,
        c.preview_path,
        c.thumb_path,
        c.blurhash,
        c.width,
        c.height,
        c.camera_model,
        c.lens_model,
        c.taken_at,
        ROW_NUMBER() OVER (
            PARTITION BY p.album_id, c.file_hash
            ORDER BY p.uploaded_at ASC, p.id ASC
        ) AS rn
    FROM photos p
    JOIN canonical_ready c
      ON c.original_filename = p.original_filename
     AND c.file_size = p.file_size
    WHERE p.processing_status = 'failed'
      AND NOT EXISTS (
          SELECT 1
          FROM photos existing
          WHERE existing.album_id = p.album_id
            AND existing.file_hash = c.file_hash
            AND existing.visibility <> 'deleted'
      )
),
to_restore AS (
    SELECT * FROM matched_failed WHERE rn = 1
),
restored_photos AS (
    UPDATE photos p
    SET
        file_hash         = tr.file_hash,
        mime_type         = tr.mime_type,
        original_path     = tr.original_path,
        preview_path      = tr.preview_path,
        thumb_path        = tr.thumb_path,
        blurhash          = tr.blurhash,
        width             = tr.width,
        height            = tr.height,
        camera_model      = tr.camera_model,
        lens_model        = tr.lens_model,
        taken_at          = tr.taken_at,
        processing_status = 'ready',
        visibility        = 'public',
        updated_at        = NOW()
    FROM to_restore tr
    WHERE p.id = tr.photo_id
    RETURNING p.id
)
UPDATE image_jobs j
SET
    status      = 'done',
    last_error  = '',
    locked_at   = NULL,
    finished_at = COALESCE(j.finished_at, NOW())
FROM restored_photos rp
WHERE j.photo_id = rp.id
  AND j.status = 'failed';

-- 3. Track per-photo view counts (for cumulative Event views on /events & future For-You/Cache scoring)
ALTER TABLE photos
    ADD COLUMN IF NOT EXISTS view_count BIGINT NOT NULL DEFAULT 0;

WITH logged_views AS (
    SELECT
        p.id AS photo_id,
        COUNT(*)::bigint AS cnt
    FROM system_activity_logs sal
    JOIN photos p ON (p.id::text = sal.target_id OR p.short_code = sal.target_id)
    WHERE sal.action = 'photo_view'
      AND sal.target_id <> ''
    GROUP BY p.id
)
UPDATE photos p
SET view_count = GREATEST(p.view_count, lv.cnt)
FROM logged_views lv
WHERE p.id = lv.photo_id;

-- 4. Default-ON notification preferences for all logged-in users
ALTER TABLE user_notification_preferences
    ALTER COLUMN email_enabled SET DEFAULT TRUE,
    ALTER COLUMN browser_enabled SET DEFAULT TRUE;

INSERT INTO user_notification_preferences (
    user_id, email_enabled, email_uploads, email_announcements, email_account, browser_enabled
)
SELECT id, TRUE, TRUE, TRUE, TRUE, TRUE
FROM users
WHERE is_active = TRUE
ON CONFLICT (user_id) DO NOTHING;

-- 5. Sync any downloaded public photos that currently have 0 likes
INSERT INTO photo_likes (photo_id, actor_key, user_id)
SELECT p.id, 'dl_backfill:phase1', NULL
FROM photos p
WHERE p.processing_status = 'ready'
  AND p.visibility = 'public'
  AND p.download_count > 0
  AND p.like_count = 0
ON CONFLICT (photo_id, actor_key) DO NOTHING;

UPDATE photos p
SET like_count = sub.cnt
FROM (
    SELECT p2.id AS photo_id, COUNT(pl.id)::bigint AS cnt
    FROM photos p2
    LEFT JOIN photo_likes pl ON pl.photo_id = p2.id
    GROUP BY p2.id
) sub
WHERE p.id = sub.photo_id
  AND p.like_count <> sub.cnt;
