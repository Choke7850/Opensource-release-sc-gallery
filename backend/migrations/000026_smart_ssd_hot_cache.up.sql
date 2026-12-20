-- 000026: Smart Adaptive Hot-File SSD Cache (30/90-Day LFU/LRU + Auto-Promote HDD -> SSD)

CREATE TABLE IF NOT EXISTS media_hot_cache (
    original_path    TEXT PRIMARY KEY,
    file_size        BIGINT NOT NULL DEFAULT 0,
    access_count     BIGINT NOT NULL DEFAULT 0,
    heat_score       DOUBLE PRECISION NOT NULL DEFAULT 0,
    last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cached_on_ssd    BOOLEAN NOT NULL DEFAULT FALSE,
    archived_on_hdd  BOOLEAN NOT NULL DEFAULT FALSE,
    promoted_at      TIMESTAMPTZ,
    evicted_at       TIMESTAMPTZ,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_hot_cache_promote
    ON media_hot_cache (heat_score DESC, last_accessed_at DESC)
    WHERE cached_on_ssd = FALSE AND archived_on_hdd = TRUE;

CREATE INDEX IF NOT EXISTS idx_media_hot_cache_evict
    ON media_hot_cache (heat_score ASC, last_accessed_at ASC)
    WHERE cached_on_ssd = TRUE AND archived_on_hdd = TRUE;

-- Seed initial heat scores from already-popular downloaded photos so hot photos auto-promote to SSD
INSERT INTO media_hot_cache (
    original_path, file_size, access_count, heat_score, last_accessed_at,
    cached_on_ssd, archived_on_hdd, updated_at
)
SELECT
    original_path,
    MAX(file_size),
    SUM(download_count),
    (SUM(download_count) * 2.5) + (SUM(view_count) * 0.25) + (SUM(like_count) * 0.5),
    MAX(updated_at),
    FALSE,
    TRUE,
    NOW()
FROM photos
WHERE processing_status = 'ready'
  AND visibility = 'public'
  AND original_path <> ''
  AND (download_count >= 2 OR view_count >= 10)
GROUP BY original_path
ON CONFLICT (original_path) DO NOTHING;
