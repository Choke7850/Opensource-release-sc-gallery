-- 000014_add_event_album_priority.up.sql
-- Add importance/priority ordering levels for events and albums (-1: low, 0: normal, 1: important, 2: pinned/high)

ALTER TABLE events
    ADD COLUMN IF NOT EXISTS priority SMALLINT NOT NULL DEFAULT 0;

ALTER TABLE albums
    ADD COLUMN IF NOT EXISTS priority SMALLINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_events_priority_date
    ON events (priority DESC, event_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_albums_event_priority_sort
    ON albums (event_id, priority DESC, sort_order ASC, created_at ASC);
