-- 000024 down: remove synthetic download backfill likes and re-sync like_count
DELETE FROM photo_likes
WHERE actor_key LIKE 'dl_backfill:%' OR actor_key LIKE 'dl:%';

UPDATE photos p
SET like_count = COALESCE(sub.cnt, 0)
FROM (
    SELECT p2.id AS photo_id, COUNT(pl.id)::bigint AS cnt
    FROM photos p2
    LEFT JOIN photo_likes pl ON pl.photo_id = p2.id
    GROUP BY p2.id
) sub
WHERE p.id = sub.photo_id
  AND p.like_count <> sub.cnt;
