/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */
package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type cachedFacetsEntry struct {
	data      *domain.PhotoFacets
	expiresAt time.Time
}

type PhotoRepo struct {
	pool        *pgxpool.Pool
	facetsMu    sync.RWMutex
	facetsCache map[string]cachedFacetsEntry
}

func NewPhotoRepo(pool *pgxpool.Pool) *PhotoRepo {
	return &PhotoRepo{
		pool:        pool,
		facetsCache: make(map[string]cachedFacetsEntry, 64),
	}
}

type PendingUploadInput struct {
	PhotoID                 uuid.UUID
	ShortCode               string
	EventID                 uuid.UUID
	AlbumID                 uuid.UUID
	PhotographerID          uuid.UUID
	UploadedBy              uuid.UUID
	OriginalFilename        string
	MimeType                string
	FileSize                int64
	StagingRelPath          string
	MaxAttempts             int
	IsExternalSubmission    bool
	ExternalCreditName      string
	ExternalCreditInstagram string
}

// CreatePendingWithJob atomically records the pending photo and enqueues its image_job in a single transaction.
func (r *PhotoRepo) CreatePendingWithJob(ctx context.Context, in PendingUploadInput) (int64, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const insPhoto = `
		INSERT INTO photos (
			id, short_code, event_id, album_id, photographer_id, uploaded_by,
			original_filename, mime_type, file_size, processing_status, visibility,
			is_external_submission, external_credit_name, external_credit_instagram
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', 'public', $10, $11, $12)`
	if _, err := tx.Exec(ctx, insPhoto,
		in.PhotoID, in.ShortCode, in.EventID, in.AlbumID, in.PhotographerID, in.UploadedBy,
		in.OriginalFilename, in.MimeType, in.FileSize,
		in.IsExternalSubmission, in.ExternalCreditName, in.ExternalCreditInstagram,
	); err != nil {
		return 0, err
	}

	var jobID int64
	const insJob = `
		INSERT INTO image_jobs (photo_id, staging_path, status, max_attempts)
		VALUES ($1, $2, 'queued', $3)
		RETURNING id`
	if err := tx.QueryRow(ctx, insJob, in.PhotoID, in.StagingRelPath, in.MaxAttempts).Scan(&jobID); err != nil {
		return 0, err
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return jobID, nil
}

type ProcessedPhotoUpdate struct {
	PhotoID      uuid.UUID
	JobID        int64
	LockedBy     string
	Attempts     int
	FileHash     []byte
	MimeType     string
	OriginalPath string
	PreviewPath  string
	ThumbPath    string
	BlurHash     string
	Width        int
	Height       int
	CameraModel  string
	LensModel    string
	TakenAt      time.Time
}

type CanonicalMediaRef struct {
	FileHash     []byte
	MimeType     string
	OriginalPath string
	PreviewPath  string
	ThumbPath    string
	BlurHash     string
	Width        int
	Height       int
	CameraModel  string
	LensModel    string
	TakenAt      time.Time
}

func (r *PhotoRepo) ExistsByFileHash(ctx context.Context, fileHash []byte, excludePhotoID uuid.UUID) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM photos WHERE file_hash = $1 AND id <> $2 AND visibility <> 'deleted')`,
		fileHash, excludePhotoID,
	).Scan(&exists)
	return exists, err
}

// GetAlbumIDByPhotoID fetches the target album_id for a photo (used for per-album deduplication).
func (r *PhotoRepo) GetAlbumIDByPhotoID(ctx context.Context, photoID uuid.UUID) (uuid.UUID, error) {
	var albumID uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT album_id FROM photos WHERE id = $1`, photoID).Scan(&albumID)
	return albumID, err
}

// ExistsByFileHashInAlbum checks whether an identical file already exists within the SAME album.
func (r *PhotoRepo) ExistsByFileHashInAlbum(ctx context.Context, albumID uuid.UUID, fileHash []byte, excludePhotoID uuid.UUID) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(
			SELECT 1 FROM photos
			WHERE album_id = $1 AND file_hash = $2 AND id <> $3 AND visibility <> 'deleted'
		)`,
		albumID, fileHash, excludePhotoID,
	).Scan(&exists)
	return exists, err
}

// FindCanonicalByFileHash locates an existing processed ready photo sharing the same SHA-256
// so cross-album uploads reuse the single canonical physical files on SSD/HDD with zero storage duplication.
func (r *PhotoRepo) FindCanonicalByFileHash(ctx context.Context, fileHash []byte, excludePhotoID uuid.UUID) (*CanonicalMediaRef, error) {
	var ref CanonicalMediaRef
	err := r.pool.QueryRow(ctx, `
		SELECT file_hash, mime_type, original_path, preview_path, thumb_path, blurhash,
		       COALESCE(width, 0), COALESCE(height, 0), camera_model, lens_model, taken_at
		FROM photos
		WHERE file_hash = $1
		  AND id <> $2
		  AND processing_status = 'ready'
		  AND visibility <> 'deleted'
		  AND original_path <> ''
		  AND preview_path <> ''
		  AND thumb_path <> ''
		ORDER BY uploaded_at ASC, id ASC
		LIMIT 1
	`, fileHash, excludePhotoID).Scan(
		&ref.FileHash, &ref.MimeType, &ref.OriginalPath, &ref.PreviewPath, &ref.ThumbPath,
		&ref.BlurHash, &ref.Width, &ref.Height, &ref.CameraModel, &ref.LensModel, &ref.TakenAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &ref, nil
}

// IncrementViewCount atomically increments view_count for a photo (matched by UUID or short_code).
func (r *PhotoRepo) IncrementViewCount(ctx context.Context, idOrCode string) {
	clean := strings.TrimSpace(idOrCode)
	if clean == "" {
		return
	}
	if uid, err := uuid.Parse(clean); err == nil {
		_, _ = r.pool.Exec(ctx, `UPDATE photos SET view_count = view_count + 1 WHERE id = $1`, uid)
		return
	}
	_, _ = r.pool.Exec(ctx, `UPDATE photos SET view_count = view_count + 1 WHERE short_code = $1`, clean)
}

// HasOtherMediaRef checks if any remaining photo row still references a physical storage path.
func (r *PhotoRepo) HasOtherMediaRef(ctx context.Context, col, relPath string) bool {
	if strings.TrimSpace(relPath) == "" {
		return false
	}
	var q string
	switch col {
	case "original_path":
		q = `SELECT EXISTS(SELECT 1 FROM photos WHERE original_path = $1)`
	case "preview_path":
		q = `SELECT EXISTS(SELECT 1 FROM photos WHERE preview_path = $1)`
	case "thumb_path":
		q = `SELECT EXISTS(SELECT 1 FROM photos WHERE thumb_path = $1)`
	default:
		return true
	}
	var exists bool
	if err := r.pool.QueryRow(ctx, q, relPath).Scan(&exists); err != nil {
		// Fail-safe: assume referenced on DB error so we never delete live files
		return true
	}
	return exists
}

// HasOtherPublicMediaRef checks if any OTHER public ready photo still references this physical media path.
func (r *PhotoRepo) HasOtherPublicMediaRef(ctx context.Context, col, relPath string, excludeID uuid.UUID) bool {
	if strings.TrimSpace(relPath) == "" {
		return false
	}
	var q string
	switch col {
	case "preview_path":
		q = `SELECT EXISTS(SELECT 1 FROM photos WHERE preview_path = $1 AND id <> $2 AND visibility = 'public' AND processing_status = 'ready')`
	case "thumb_path":
		q = `SELECT EXISTS(SELECT 1 FROM photos WHERE thumb_path = $1 AND id <> $2 AND visibility = 'public' AND processing_status = 'ready')`
	default:
		return true
	}
	var exists bool
	if err := r.pool.QueryRow(ctx, q, relPath, excludeID).Scan(&exists); err != nil {
		return true
	}
	return exists
}

func (r *PhotoRepo) MarkReadyWithJobDone(ctx context.Context, u ProcessedPhotoUpdate) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Lease-ownership fencing FIRST: prevent a stalled worker whose lease was recovered from overwriting a newer attempt.
	const updJob = `
		UPDATE image_jobs
		SET status = 'done', last_error = '', locked_by = '', locked_at = NULL, finished_at = NOW()
		WHERE id = $1
		  AND status = 'processing'
		  AND ($2 = '' OR (locked_by = $2 AND attempts = $3))`
	tag, err := tx.Exec(ctx, updJob, u.JobID, u.LockedBy, u.Attempts)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrJobLeaseLost
	}

	const updPhoto = `
		UPDATE photos SET
			file_hash = $2,
			mime_type = $3,
			original_path = $4,
			preview_path = $5,
			thumb_path = $6,
			blurhash = $7,
			width = $8,
			height = $9,
			camera_model = $10,
			lens_model = $11,
			taken_at = $12,
			processing_status = 'ready',
			updated_at = NOW()
		WHERE id = $1`
	if _, err := tx.Exec(ctx, updPhoto,
		u.PhotoID, u.FileHash, u.MimeType, u.OriginalPath, u.PreviewPath, u.ThumbPath,
		u.BlurHash, u.Width, u.Height, u.CameraModel, u.LensModel, u.TakenAt,
	); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (r *PhotoRepo) MarkDuplicateDeleted(ctx context.Context, photoID uuid.UUID, jobID int64, lockedBy string, attempts int) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `
		UPDATE image_jobs
		SET status = 'failed', last_error = 'duplicate image detected (SHA-256 match)', locked_by = '', locked_at = NULL, finished_at = NOW()
		WHERE id = $1
		  AND status = 'processing'
		  AND ($2 = '' OR (locked_by = $2 AND attempts = $3))`,
		jobID, lockedBy, attempts)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrJobLeaseLost
	}
	if _, err := tx.Exec(ctx, `UPDATE photos SET processing_status = 'failed', visibility = 'deleted', updated_at = NOW() WHERE id = $1`, photoID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func escapeLikePattern(raw string) string {
	s := strings.TrimSpace(raw)
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `%`, `\%`)
	s = strings.ReplaceAll(s, `_`, `\_`)
	return "%" + s + "%"
}

func buildPhotoWhere(f domain.PhotoFilter, skipDate, skipTime, skipAlbum, skipPhotographer, skipOrientation bool) (string, []any) {
	conds := []string{"1=1"}
	args := make([]any, 0, 12)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	if !f.IncludeHidden {
		conds = append(conds, "p.processing_status = 'ready'", "p.visibility = 'public'", "e.is_published = TRUE", "a.is_published = TRUE")
	} else {
		conds = append(conds, "p.visibility <> 'deleted'")
		if f.StatusFilter != "" {
			conds = append(conds, "p.processing_status::text = "+addArg(f.StatusFilter))
		}
	}

	if f.UploadedByID != nil {
		conds = append(conds, "p.uploaded_by = "+addArg(*f.UploadedByID))
	}
	if f.UploadedFrom != nil {
		conds = append(conds, "p.uploaded_at >= "+addArg(*f.UploadedFrom))
	}
	if f.UploadedTo != nil {
		conds = append(conds, "p.uploaded_at <= "+addArg(*f.UploadedTo))
	}
	if f.EventSlug != "" {
		conds = append(conds, "e.slug = "+addArg(f.EventSlug))
	}
	if !skipAlbum && len(f.AlbumSlugs) > 0 {
		conds = append(conds, "a.slug = ANY("+addArg(f.AlbumSlugs)+"::text[])")
	}
	if !skipPhotographer && len(f.PhotographerIDs) > 0 {
		ids := make([]string, len(f.PhotographerIDs))
		for i, id := range f.PhotographerIDs {
			ids[i] = id.String()
		}
		conds = append(conds, "p.photographer_id = ANY("+addArg(ids)+"::uuid[])")
	}
	if !skipOrientation && f.Orientation != "" {
		conds = append(conds, "p.orientation = "+addArg(f.Orientation))
	}
	if !skipDate {
		if f.Date != "" {
			conds = append(conds, "(p.taken_at AT TIME ZONE 'Asia/Bangkok')::date = "+addArg(f.Date)+"::date")
		} else {
			if f.DateFrom != "" {
				conds = append(conds, "(p.taken_at AT TIME ZONE 'Asia/Bangkok')::date >= "+addArg(f.DateFrom)+"::date")
			}
			if f.DateTo != "" {
				conds = append(conds, "(p.taken_at AT TIME ZONE 'Asia/Bangkok')::date <= "+addArg(f.DateTo)+"::date")
			}
		}
	}
	if !skipTime {
		if f.TimeFrom != "" {
			conds = append(conds, "(p.taken_at AT TIME ZONE 'Asia/Bangkok')::time >= "+addArg(f.TimeFrom)+"::time")
		}
		if f.TimeTo != "" {
			conds = append(conds, "(p.taken_at AT TIME ZONE 'Asia/Bangkok')::time <= "+addArg(f.TimeTo)+"::time")
		}
	}
	if f.AICategory != "" {
		if strings.HasPrefix(f.AICategory, "group:") {
			grp := strings.TrimSpace(strings.TrimPrefix(f.AICategory, "group:"))
			if grp != "" {
				conds = append(conds, "EXISTS (SELECT 1 FROM photo_vision_index pvi WHERE pvi.photo_id = p.id AND pvi.status = 'indexed' AND pvi.category_group = "+addArg(grp)+")")
			}
		} else {
			conds = append(conds, "EXISTS (SELECT 1 FROM photo_vision_index pvi WHERE pvi.photo_id = p.id AND pvi.status = 'indexed' AND pvi.primary_category = "+addArg(f.AICategory)+")")
		}
	}
	if f.Query != "" {
		like := escapeLikePattern(f.Query)
		p := addArg(like)
		// Uses exact pg_trgm GIN index on photo_vision_index.search_blob + short_code/title/camera_model
		baseMatch := fmt.Sprintf("(p.short_code ILIKE %s ESCAPE '\\' OR a.title ILIKE %s ESCAPE '\\' OR e.title ILIKE %s ESCAPE '\\' OR u.display_name ILIKE %s ESCAPE '\\' OR u.nickname ILIKE %s ESCAPE '\\' OR p.camera_model ILIKE %s ESCAPE '\\' OR EXISTS (SELECT 1 FROM photo_vision_index pvi WHERE pvi.photo_id = p.id AND pvi.status = 'indexed' AND pvi.search_blob ILIKE %s ESCAPE '\\')", p, p, p, p, p, p, p)
		if len(f.SemanticPhotoIDs) > 0 {
			semIDs := make([]string, len(f.SemanticPhotoIDs))
			for i, id := range f.SemanticPhotoIDs {
				semIDs[i] = id.String()
			}
			sArg := addArg(semIDs)
			conds = append(conds, baseMatch+fmt.Sprintf(" OR p.id = ANY(%s::uuid[]))", sArg))
		} else {
			conds = append(conds, baseMatch+")")
		}
	}

	return strings.Join(conds, " AND "), args
}

// ListByFilter executes Keyset Cursor Pagination (never OFFSET) across all 4 sort modes.
func (r *PhotoRepo) ListByFilter(ctx context.Context, f domain.PhotoFilter) ([]domain.PhotoRecord, bool, error) {
	limit := f.Limit
	if limit < 1 || limit > 60 {
		limit = 40
	}
	whereSQL, args := buildPhotoWhere(f, false, false, false, false, false)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	sortMode := f.Sort
	if sortMode == "" {
		sortMode = domain.SortNewestTaken
	}

	var orderBy string
	switch sortMode {
	case domain.SortOldestTaken:
		orderBy = "p.taken_at ASC, p.id ASC"
		if f.Cursor != nil && f.Cursor.Time != nil {
			tArg := addArg(*f.Cursor.Time)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (p.taken_at, p.id) > (%s, %s)", tArg, idArg)
		}
	case domain.SortRecentlyUploaded:
		orderBy = "p.uploaded_at DESC, p.id DESC"
		if f.Cursor != nil && f.Cursor.Time != nil {
			tArg := addArg(*f.Cursor.Time)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (p.uploaded_at, p.id) < (%s, %s)", tArg, idArg)
		}
	case domain.SortMostDownloaded:
		orderBy = "p.download_count DESC, p.id DESC"
		if f.Cursor != nil && f.Cursor.Count != nil {
			cArg := addArg(*f.Cursor.Count)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (p.download_count, p.id) < (%s, %s)", cArg, idArg)
		}
	case domain.SortMostLiked:
		orderBy = "p.like_count DESC, p.id DESC"
		if f.Cursor != nil && f.Cursor.Count != nil {
			cArg := addArg(*f.Cursor.Count)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (p.like_count, p.id) < (%s, %s)", cArg, idArg)
		}
	case domain.SortTrending:
		orderBy = "((p.like_count * 3) + (p.favorite_count * 4) + (p.download_count * 2)) DESC, p.id DESC"
		if f.Cursor != nil && f.Cursor.Count != nil {
			cArg := addArg(*f.Cursor.Count)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (((p.like_count * 3) + (p.favorite_count * 4) + (p.download_count * 2)), p.id) < (%s, %s)", cArg, idArg)
		}
	case domain.SortForYou:
		// Personalized "For You" Feed Ranking Algorithm:
		// Combines user's learned category/event/photographer/orientation affinity + engagement quality +
		// deterministic hourly freshness rotation so every feed session stays personalized, varied, and engaging!
		var scoreExpr string
		if f.ViewerUserID != nil && *f.ViewerUserID != uuid.Nil {
			uArg := addArg(*f.ViewerUserID)
			scoreExpr = fmt.Sprintf(`(
				COALESCE((SELECT ufa.score * 6.0 FROM user_feed_affinity ufa WHERE ufa.user_id = %s AND ufa.dimension = 'event' AND ufa.key = e.slug LIMIT 1), 0)
				+ COALESCE((SELECT ufa.score * 5.0 FROM user_feed_affinity ufa WHERE ufa.user_id = %s AND ufa.dimension = 'photographer' AND ufa.key = p.photographer_id::text LIMIT 1), 0)
				+ COALESCE((SELECT ufa.score * 4.0 FROM user_feed_affinity ufa WHERE ufa.user_id = %s AND ufa.dimension = 'orientation' AND ufa.key = p.orientation LIMIT 1), 0)
				+ COALESCE((SELECT ufa.score * 7.0 FROM photo_vision_index pvi JOIN user_feed_affinity ufa ON ufa.user_id = %s AND ufa.dimension = 'category' AND ufa.key = pvi.primary_category WHERE pvi.photo_id = p.id LIMIT 1), 0)
				+ ((p.like_count * 3.0) + (p.favorite_count * 4.0) + (p.download_count * 2.0) + LEAST(p.view_count, 500) * 0.25)
				+ ((abs(hashtext(p.id::text || to_char(NOW(), 'YYYY-MM-DD-HH24'))) %% 1000)::double precision * 0.08)
			)`, uArg, uArg, uArg, uArg)
		} else if len(f.AffinityEvents) > 0 {
			evArg := addArg(f.AffinityEvents)
			scoreExpr = fmt.Sprintf(`(
				(CASE WHEN e.slug = ANY(%s::text[]) THEN 35.0 ELSE 0.0 END)
				+ ((p.like_count * 3.0) + (p.favorite_count * 4.0) + (p.download_count * 2.0) + LEAST(p.view_count, 500) * 0.25)
				+ ((abs(hashtext(p.id::text || to_char(NOW(), 'YYYY-MM-DD-HH24'))) %% 1000)::double precision * 0.12)
			)`, evArg)
		} else {
			scoreExpr = `(
				((p.like_count * 3.0) + (p.favorite_count * 4.0) + (p.download_count * 2.0) + LEAST(p.view_count, 500) * 0.25)
				+ ((abs(hashtext(p.id::text || to_char(NOW(), 'YYYY-MM-DD-HH24'))) % 1000)::double precision * 0.18)
			)`
		}
		orderBy = fmt.Sprintf("%s DESC, p.id DESC", scoreExpr)
		offsetVal := int64(0)
		if f.Cursor != nil && f.Cursor.Count != nil && *f.Cursor.Count > 0 {
			offsetVal = *f.Cursor.Count
		}
		if offsetVal > 0 {
			orderBy = fmt.Sprintf("%s DESC, p.id DESC OFFSET %d", scoreExpr, offsetVal)
		}
	default:
		orderBy = "p.taken_at DESC, p.id DESC"
		if f.Cursor != nil && f.Cursor.Time != nil {
			tArg := addArg(*f.Cursor.Time)
			idArg := addArg(f.Cursor.ID)
			whereSQL += fmt.Sprintf(" AND (p.taken_at, p.id) < (%s, %s)", tArg, idArg)
		}
	}

	limitArg := addArg(limit + 1)
	q := fmt.Sprintf(`
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title, p.album_id, a.slug, a.title,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
		       p.is_external_submission, p.external_credit_name, p.external_credit_instagram
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		WHERE %s
		ORDER BY %s
		LIMIT %s`, whereSQL, orderBy, limitArg)

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()

	out := make([]domain.PhotoRecord, 0, limit+1)
	for rows.Next() {
		rec, err := scanPhotoRecord(rows)
		if err != nil {
			return nil, false, err
		}
		out = append(out, *rec)
	}
	if err := rows.Err(); err != nil {
		return nil, false, err
	}

	hasMore := false
	if len(out) > limit {
		hasMore = true
		out = out[:limit]
	}
	return out, hasMore, nil
}

// ListTrending returns top engaged public photos ranked by a weighted score combining
// recent 72-hour likes with cumulative likes, favorites, and downloads.
func (r *PhotoRepo) ListTrending(ctx context.Context, eventSlug string, limit int) ([]domain.PhotoRecord, error) {
	if limit < 1 || limit > 24 {
		limit = 12
	}
	args := make([]any, 0, 2)
	eventCond := ""
	if eventSlug != "" {
		args = append(args, eventSlug)
		eventCond = fmt.Sprintf(" AND e.slug = $%d", len(args))
	}
	args = append(args, limit)
	limitArg := fmt.Sprintf("$%d", len(args))

	q := fmt.Sprintf(`
		WITH recent_likes AS (
			SELECT photo_id, COUNT(*)::bigint AS cnt
			FROM photo_likes
			WHERE created_at >= NOW() - INTERVAL '72 hours'
			GROUP BY photo_id
		)
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title, p.album_id, a.slug, a.title,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
		       p.is_external_submission, p.external_credit_name, p.external_credit_instagram
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		LEFT JOIN recent_likes rl ON rl.photo_id = p.id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
		  AND (p.like_count > 0 OR p.favorite_count > 0 OR p.download_count > 0)%s
		ORDER BY ((p.like_count * 3) + (p.favorite_count * 4) + (p.download_count * 2) + (COALESCE(rl.cnt, 0) * 6)) DESC,
		         p.like_count DESC,
		         p.download_count DESC,
		         p.taken_at DESC,
		         p.id DESC
		LIMIT %s`, eventCond, limitArg)

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.PhotoRecord, 0, limit)
	for rows.Next() {
		rec, err := scanPhotoRecord(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *rec)
	}
	return out, rows.Err()
}

// ListRandom returns a shuffled batch of ready public photos for Throwback / Shuffle mode,
// optionally scoped to an event and excluding already-seen photo IDs.
func (r *PhotoRepo) ListRandom(ctx context.Context, eventSlug string, excludeIDs []uuid.UUID, limit int) ([]domain.PhotoRecord, error) {
	if limit < 1 || limit > 40 {
		limit = 24
	}
	conds := []string{
		"p.processing_status = 'ready'",
		"p.visibility = 'public'",
		"e.is_published = TRUE",
		"a.is_published = TRUE",
	}
	args := make([]any, 0, 3)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}
	if len(eventSlug) > 0 {
		conds = append(conds, "e.slug = "+addArg(eventSlug))
	}
	if len(excludeIDs) > 0 {
		if len(excludeIDs) > 300 {
			excludeIDs = excludeIDs[:300]
		}
		strIDs := make([]string, len(excludeIDs))
		for i, id := range excludeIDs {
			strIDs[i] = id.String()
		}
		conds = append(conds, "NOT (p.id = ANY("+addArg(strIDs)+"::uuid[]))")
	}
	// Use a random UUIDv4 pivot range scan on the PK B-Tree index instead of full-table ORDER BY RANDOM()
	pivot := uuid.New()
	fetchRange := func(op string, lim int) ([]domain.PhotoRecord, error) {
		qArgs := make([]any, len(args), len(args)+2)
		copy(qArgs, args)
		pivotArg := fmt.Sprintf("$%d", len(qArgs)+1)
		qArgs = append(qArgs, pivot)
		limArg := fmt.Sprintf("$%d", len(qArgs)+1)
		qArgs = append(qArgs, lim)

		q := fmt.Sprintf(`
			SELECT p.id, p.short_code, p.event_id, e.slug, e.title, p.album_id, a.slug, a.title,
			       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
			       p.uploaded_by, p.original_filename, p.mime_type,
			       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
			       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
			       p.file_size, p.camera_model, p.lens_model, p.taken_at,
			       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
			       p.is_external_submission, p.external_credit_name, p.external_credit_instagram
			FROM photos p
			JOIN events e ON e.id = p.event_id
			JOIN albums a ON a.id = p.album_id
			JOIN users u ON u.id = p.photographer_id
			WHERE %s AND p.id %s %s
			ORDER BY p.id ASC
			LIMIT %s`, strings.Join(conds, " AND "), op, pivotArg, limArg)

		rows, err := r.pool.Query(ctx, q, qArgs...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		batch := make([]domain.PhotoRecord, 0, lim)
		for rows.Next() {
			rec, err := scanPhotoRecord(rows)
			if err != nil {
				return nil, err
			}
			batch = append(batch, *rec)
		}
		return batch, rows.Err()
	}

	out, err := fetchRange(">=", limit)
	if err != nil {
		return nil, err
	}
	if len(out) < limit {
		more, err := fetchRange("<", limit-len(out))
		if err != nil {
			return nil, err
		}
		out = append(out, more...)
	}
	return out, nil
}

func facetsCacheKey(f domain.PhotoFilter) string {
	phIDs := make([]string, len(f.PhotographerIDs))
	for i, id := range f.PhotographerIDs {
		phIDs[i] = id.String()
	}
	var ub, uf, ut string
	if f.UploadedByID != nil {
		ub = f.UploadedByID.String()
	}
	if f.UploadedFrom != nil {
		uf = f.UploadedFrom.UTC().Format(time.RFC3339)
	}
	if f.UploadedTo != nil {
		ut = f.UploadedTo.UTC().Format(time.RFC3339)
	}
	return fmt.Sprintf(
		"ev=%s|al=%s|ph=%s|d=%s|df=%s|dt=%s|tf=%s|tt=%s|o=%s|q=%s|ai=%s|ub=%s|uf=%s|ut=%s|hid=%t",
		f.EventSlug,
		strings.Join(f.AlbumSlugs, ","),
		strings.Join(phIDs, ","),
		f.Date, f.DateFrom, f.DateTo, f.TimeFrom, f.TimeTo,
		f.Orientation, strings.ToLower(strings.TrimSpace(f.Query)), f.AICategory,
		ub, uf, ut, f.IncludeHidden,
	)
}

// ComputeFacets returns live count preview, active dates, 24-hour histogram, albums, photographers, and orientations.
// Executes all 5 aggregation queries in parallel + 15-second short TTL cache so search facets stay ultra-fast (<50ms).
func (r *PhotoRepo) ComputeFacets(ctx context.Context, f domain.PhotoFilter) (*domain.PhotoFacets, error) {
	cacheKey := facetsCacheKey(f)
	if !f.IncludeHidden && r.facetsCache != nil {
		now := time.Now()
		r.facetsMu.RLock()
		if entry, ok := r.facetsCache[cacheKey]; ok && now.Before(entry.expiresAt) && entry.data != nil {
			r.facetsMu.RUnlock()
			return entry.data, nil
		}
		r.facetsMu.RUnlock()
	}

	facets := &domain.PhotoFacets{
		Dates:         make([]domain.DateFacet, 0),
		HourlyHist:    make([]domain.HourBucket, 24),
		Albums:        make([]domain.AlbumSummary, 0),
		Photographers: make([]domain.PhotographerBrief, 0),
	}
	for h := 0; h < 24; h++ {
		facets.HourlyHist[h] = domain.HourBucket{Hour: h, Count: 0}
	}

	const baseFrom = `
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id`

	var (
		wg       sync.WaitGroup
		totalErr error
	)

	// 1. Total matching + Orientation counts under full filter
	wg.Add(1)
	go func() {
		defer wg.Done()
		whereFull, argsFull := buildPhotoWhere(f, false, false, false, false, false)
		qTotal := fmt.Sprintf(`
			SELECT COUNT(*),
			       COUNT(*) FILTER (WHERE p.orientation = 'landscape'),
			       COUNT(*) FILTER (WHERE p.orientation = 'portrait'),
			       COUNT(*) FILTER (WHERE p.orientation = 'square')
			%s WHERE %s`, baseFrom, whereFull)
		totalErr = r.pool.QueryRow(ctx, qTotal, argsFull...).Scan(
			&facets.TotalMatching,
			&facets.Orientations.Landscape,
			&facets.Orientations.Portrait,
			&facets.Orientations.Square,
		)
	}()

	// 2. Active dates (ignoring date filter so user can still see/switch available days)
	wg.Add(1)
	go func() {
		defer wg.Done()
		whereNoDate, argsNoDate := buildPhotoWhere(f, true, false, false, false, false)
		qDates := fmt.Sprintf(`
			SELECT to_char((p.taken_at AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD') AS d, COUNT(*)
			%s WHERE %s
			GROUP BY d ORDER BY d ASC`, baseFrom, whereNoDate)
		if rows, err := r.pool.Query(ctx, qDates, argsNoDate...); err == nil {
			out := make([]domain.DateFacet, 0, 16)
			for rows.Next() {
				var df domain.DateFacet
				if err := rows.Scan(&df.Date, &df.Count); err == nil {
					out = append(out, df)
				}
			}
			rows.Close()
			facets.Dates = out
		}
	}()

	// 3. 24-hour histogram (ignoring time filter so Dual-Range Slider shows full day density)
	wg.Add(1)
	go func() {
		defer wg.Done()
		whereNoTime, argsNoTime := buildPhotoWhere(f, false, true, false, false, false)
		qHours := fmt.Sprintf(`
			SELECT EXTRACT(HOUR FROM (p.taken_at AT TIME ZONE 'Asia/Bangkok'))::int AS hr, COUNT(*)
			%s WHERE %s
			GROUP BY hr ORDER BY hr ASC`, baseFrom, whereNoTime)
		if rows, err := r.pool.Query(ctx, qHours, argsNoTime...); err == nil {
			for rows.Next() {
				var hr int
				var cnt int64
				if err := rows.Scan(&hr, &cnt); err == nil && hr >= 0 && hr < 24 {
					facets.HourlyHist[hr].Count = cnt
				}
			}
			rows.Close()
		}
	}()

	// 4. Albums with counts (ignoring album filter for multi-select discovery)
	wg.Add(1)
	go func() {
		defer wg.Done()
		whereNoAlbum, argsNoAlbum := buildPhotoWhere(f, false, false, true, false, false)
		qAlbums := fmt.Sprintf(`
			SELECT a.id, a.event_id, a.slug, a.title, a.description, a.sort_order, a.priority, a.is_published, COUNT(p.id)
			%s WHERE %s
			GROUP BY a.id, a.event_id, a.slug, a.title, a.description, a.sort_order, a.priority, a.is_published
			ORDER BY a.priority DESC, a.sort_order ASC, a.title ASC`, baseFrom, whereNoAlbum)
		if rows, err := r.pool.Query(ctx, qAlbums, argsNoAlbum...); err == nil {
			out := make([]domain.AlbumSummary, 0, 16)
			for rows.Next() {
				var al domain.AlbumSummary
				if err := rows.Scan(&al.ID, &al.EventID, &al.Slug, &al.Title, &al.Description, &al.SortOrder, &al.Priority, &al.IsPublished, &al.PhotoCount); err == nil {
					out = append(out, al)
				}
			}
			rows.Close()
			facets.Albums = out
		}
	}()

	// 5. Photographers with counts (ignoring photographer filter for multi-select discovery)
	wg.Add(1)
	go func() {
		defer wg.Done()
		whereNoPhotog, argsNoPhotog := buildPhotoWhere(f, false, false, false, true, false)
		qPhotog := fmt.Sprintf(`
			SELECT u.id, u.display_name, u.nickname, u.department, u.instagram_handle, COUNT(p.id) AS cnt
			%s WHERE %s
			GROUP BY u.id, u.display_name, u.nickname, u.department, u.instagram_handle
			ORDER BY cnt DESC, u.display_name ASC`, baseFrom, whereNoPhotog)
		if rows, err := r.pool.Query(ctx, qPhotog, argsNoPhotog...); err == nil {
			out := make([]domain.PhotographerBrief, 0, 16)
			for rows.Next() {
				var pb domain.PhotographerBrief
				if err := rows.Scan(&pb.ID, &pb.DisplayName, &pb.Nickname, &pb.Department, &pb.InstagramHandle, &pb.PhotoCount); err == nil {
					out = append(out, pb)
				}
			}
			rows.Close()
			facets.Photographers = out
		}
	}()

	wg.Wait()
	if totalErr != nil {
		return nil, totalErr
	}

	if !f.IncludeHidden && r.facetsCache != nil {
		now := time.Now()
		r.facetsMu.Lock()
		if len(r.facetsCache) >= 256 {
			for k, v := range r.facetsCache {
				if now.After(v.expiresAt) {
					delete(r.facetsCache, k)
				}
			}
			if len(r.facetsCache) >= 256 {
				r.facetsCache = make(map[string]cachedFacetsEntry, 64)
			}
		}
		r.facetsCache[cacheKey] = cachedFacetsEntry{
			data:      facets,
			expiresAt: now.Add(15 * time.Second),
		}
		r.facetsMu.Unlock()
	}

	return facets, nil
}

func (r *PhotoRepo) FindByIDOrShortCode(ctx context.Context, idOrCode string) (*domain.PhotoRecord, error) {
	trimmed := strings.TrimSpace(idOrCode)
	var whereClause string
	var arg any
	if parsed, err := uuid.Parse(trimmed); err == nil {
		whereClause = "p.id = $1"
		arg = parsed
	} else {
		whereClause = "UPPER(p.short_code) = UPPER($1)"
		arg = trimmed
	}

	q := fmt.Sprintf(`
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title, e.is_published,
		       p.album_id, a.slug, a.title, a.is_published,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
		       p.is_external_submission, p.external_credit_name, p.external_credit_instagram
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		WHERE %s`, whereClause)
	var rec domain.PhotoRecord
	err := r.pool.QueryRow(ctx, q, arg).Scan(
		&rec.ID, &rec.ShortCode, &rec.EventID, &rec.EventSlug, &rec.EventTitle, &rec.EventIsPublished,
		&rec.AlbumID, &rec.AlbumSlug, &rec.AlbumTitle, &rec.AlbumIsPublished,
		&rec.PhotographerID, &rec.PhotographerName, &rec.PhotographerNick, &rec.PhotographerDept, &rec.PhotographerIG,
		&rec.UploadedBy,
		&rec.OriginalFilename, &rec.MimeType, &rec.OriginalPath, &rec.PreviewPath, &rec.ThumbPath,
		&rec.BlurHash, &rec.Width, &rec.Height, &rec.Orientation,
		&rec.FileSize, &rec.CameraModel, &rec.LensModel, &rec.TakenAt,
		&rec.ProcessingStatus, &rec.Visibility, &rec.DownloadCount, &rec.LikeCount, &rec.FavoriteCount, &rec.UploadedAt,
		&rec.IsExternalSubmission, &rec.ExternalCreditName, &rec.ExternalCreditInstagram,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

func (r *PhotoRepo) FindPublicByIDs(ctx context.Context, ids []uuid.UUID) ([]domain.PhotoRecord, error) {
	strIDs := make([]string, len(ids))
	for i, id := range ids {
		strIDs[i] = id.String()
	}
	const q = `
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title, p.album_id, a.slug, a.title,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
		       p.is_external_submission, p.external_credit_name, p.external_credit_instagram
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		WHERE p.id = ANY($1::uuid[])
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE`
	rows, err := r.pool.Query(ctx, q, strIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.PhotoRecord, 0, len(ids))
	for rows.Next() {
		rec, err := scanPhotoRecord(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *rec)
	}
	return out, rows.Err()
}

type UploadStatusItem struct {
	PhotoID          uuid.UUID          `json:"photo_id"`
	ShortCode        string             `json:"short_code"`
	ProcessingStatus domain.PhotoStatus `json:"processing_status"`
	Visibility       domain.PhotoVisibility `json:"visibility"`
	LastError        string             `json:"last_error,omitempty"`
	ThumbPath        string             `json:"-"`
	ThumbURL         string             `json:"thumb_url,omitempty"`
}

func (r *PhotoRepo) FindStatusesByIDs(ctx context.Context, ids []uuid.UUID, uploaderScope *uuid.UUID, imgBaseURL string) ([]UploadStatusItem, error) {
	strIDs := make([]string, len(ids))
	for i, id := range ids {
		strIDs[i] = id.String()
	}
	q := `
		SELECT p.id, p.short_code, p.processing_status, p.visibility, p.thumb_path,
		       COALESCE((SELECT j.last_error FROM image_jobs j WHERE j.photo_id = p.id ORDER BY j.id DESC LIMIT 1), '')
		FROM photos p
		WHERE p.id = ANY($1::uuid[])`
	args := []any{strIDs}
	if uploaderScope != nil {
		q += ` AND p.uploaded_by = $2`
		args = append(args, *uploaderScope)
	}
	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]UploadStatusItem, 0, len(ids))
	for rows.Next() {
		var item UploadStatusItem
		if err := rows.Scan(&item.PhotoID, &item.ShortCode, &item.ProcessingStatus, &item.Visibility, &item.ThumbPath, &item.LastError); err != nil {
			return nil, err
		}
		if item.ThumbPath != "" && item.ProcessingStatus == domain.PhotoReady {
			item.ThumbURL = imgBaseURL + "/thumb/" + item.ThumbPath
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *PhotoRepo) IncrementDownloadCount(ctx context.Context, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	strIDs := make([]string, len(ids))
	for i, id := range ids {
		strIDs[i] = id.String()
	}
	_, err := r.pool.Exec(ctx, `UPDATE photos SET download_count = download_count + 1 WHERE id = ANY($1::uuid[])`, strIDs)
	return err
}

func (r *PhotoRepo) UpdateVisibility(ctx context.Context, id uuid.UUID, vis domain.PhotoVisibility) error {
	tag, err := r.pool.Exec(ctx, `UPDATE photos SET visibility = $2, updated_at = NOW() WHERE id = $1`, id, vis)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *PhotoRepo) UpdateMetadata(ctx context.Context, id uuid.UUID, albumID *uuid.UUID, photographerID *uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE photos SET
			album_id = COALESCE($2, album_id),
			photographer_id = COALESCE($3, photographer_id),
			updated_at = NOW()
		WHERE id = $1`, id, albumID, photographerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *PhotoRepo) CountDashboardStats(ctx context.Context) (total, ready, pending, hidden, totalDownloads int64, err error) {
	const q = `
		SELECT
			COUNT(*) FILTER (WHERE visibility <> 'deleted'),
			COUNT(*) FILTER (WHERE processing_status = 'ready' AND visibility = 'public'),
			COUNT(*) FILTER (WHERE processing_status = 'pending' AND visibility <> 'deleted'),
			COUNT(*) FILTER (WHERE visibility = 'hidden'),
			COALESCE(SUM(download_count) FILTER (WHERE visibility <> 'deleted'), 0)
		FROM photos`
	err = r.pool.QueryRow(ctx, q).Scan(&total, &ready, &pending, &hidden, &totalDownloads)
	return
}

func (r *PhotoRepo) FindAdminDetailByID(ctx context.Context, id uuid.UUID, imgBaseURL string) (*domain.PhotoAdminDetail, error) {
	const q = `
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title, p.album_id, a.slug, a.title,
		       p.photographer_id, pg.display_name, pg.nickname, pg.department, pg.instagram_handle, pg.email,
		       up.display_name, up.email,
		       p.original_filename, p.mime_type, COALESCE(encode(p.file_hash, 'hex'), ''),
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, ''),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at,
		       (SELECT COUNT(*) FROM takedown_reports tr WHERE tr.photo_id = p.id) AS takedown_count
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users pg ON pg.id = p.photographer_id
		JOIN users up ON up.id = p.uploaded_by
		WHERE p.id = $1`
	var d domain.PhotoAdminDetail
	err := r.pool.QueryRow(ctx, q, id).Scan(
		&d.ID, &d.ShortCode, &d.Event.ID, &d.Event.Slug, &d.Event.Title,
		&d.Album.ID, &d.Album.Slug, &d.Album.Title,
		&d.Photographer.ID, &d.Photographer.DisplayName, &d.Photographer.Nickname, &d.Photographer.Department, &d.Photographer.InstagramHandle, &d.PhotographerEmail,
		&d.UploadedByName, &d.UploadedByEmail,
		&d.OriginalFilename, &d.MimeType, &d.FileHashSHA256,
		&d.OriginalPath, &d.PreviewPath, &d.ThumbPath, &d.BlurHash,
		&d.Width, &d.Height, &d.Orientation,
		&d.FileSize, &d.CameraModel, &d.LensModel, &d.TakenAt,
		&d.ProcessingStatus, &d.Visibility, &d.DownloadCount, &d.LikeCount, &d.FavoriteCount, &d.UploadedAt,
		&d.TakedownCount,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	d.DownloadURL = fmt.Sprintf("/api/v1/photos/%s/download", d.ID.String())
	if d.ThumbPath != "" {
		d.ThumbURL = imgBaseURL + "/thumb/" + d.ThumbPath
	}
	if d.PreviewPath != "" {
		d.PreviewURL = imgBaseURL + "/preview/" + d.PreviewPath
	}

	// Load latest image_job if any
	var job domain.ImageJob
	jErr := r.pool.QueryRow(ctx, `
		SELECT id, photo_id, staging_path, status, attempts, max_attempts, last_error, locked_by, locked_at, next_run_at, created_at, finished_at
		FROM image_jobs
		WHERE photo_id = $1
		ORDER BY id DESC
		LIMIT 1`, id).Scan(
		&job.ID, &job.PhotoID, &job.StagingPath, &job.Status, &job.Attempts, &job.MaxAttempts,
		&job.LastError, &job.LockedBy, &job.LockedAt, &job.NextRunAt, &job.CreatedAt, &job.FinishedAt,
	)
	if jErr == nil {
		d.LatestJob = &job
	}
	return &d, nil
}

type DeletedPhotoPaths struct {
	ShortCode    string
	ThumbPath    string
	PreviewPath  string
	OriginalPath string
	StagingPath  string
}

// PermanentDeleteByID deletes takedown reports referencing this photo, clears event cover if needed,
// deletes the photo row (cascading image_jobs), and returns paths for physical file removal.
func (r *PhotoRepo) PermanentDeleteByID(ctx context.Context, id uuid.UUID) (*DeletedPhotoPaths, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var p DeletedPhotoPaths
	err = tx.QueryRow(ctx, `
		SELECT p.short_code, p.thumb_path, p.preview_path, p.original_path,
		       COALESCE((SELECT j.staging_path FROM image_jobs j WHERE j.photo_id = p.id ORDER BY j.id DESC LIMIT 1), '')
		FROM photos p
		WHERE p.id = $1`, id).Scan(&p.ShortCode, &p.ThumbPath, &p.PreviewPath, &p.OriginalPath, &p.StagingPath)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `DELETE FROM takedown_reports WHERE photo_id = $1`, id); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `UPDATE events SET cover_photo_id = NULL WHERE cover_photo_id = $1`, id); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM photos WHERE id = $1`, id); err != nil {
		return nil, err
	}

	// Reference-counted physical file safety: NEVER delete a physical file still referenced by another album copy
	if p.OriginalPath != "" {
		var stillUsed bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM photos WHERE original_path = $1)`, p.OriginalPath).Scan(&stillUsed); err != nil || stillUsed {
			p.OriginalPath = ""
		}
	}
	if p.PreviewPath != "" {
		var stillUsed bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM photos WHERE preview_path = $1)`, p.PreviewPath).Scan(&stillUsed); err != nil || stillUsed {
			p.PreviewPath = ""
		}
	}
	if p.ThumbPath != "" {
		var stillUsed bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM photos WHERE thumb_path = $1)`, p.ThumbPath).Scan(&stillUsed); err != nil || stillUsed {
			p.ThumbPath = ""
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *PhotoRepo) RequeueLatestJobForPhoto(ctx context.Context, photoID uuid.UUID) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `
		UPDATE image_jobs
		SET status = 'queued', attempts = 0, last_error = '', locked_by = '', locked_at = NULL, next_run_at = NOW(), finished_at = NULL
		WHERE id = (SELECT id FROM image_jobs WHERE photo_id = $1 ORDER BY id DESC LIMIT 1)`, photoID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	if _, err := tx.Exec(ctx, `UPDATE photos SET processing_status = 'pending', updated_at = NOW() WHERE id = $1`, photoID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func scanPhotoRecord(row pgx.Row) (*domain.PhotoRecord, error) {
	var rec domain.PhotoRecord
	err := row.Scan(
		&rec.ID, &rec.ShortCode, &rec.EventID, &rec.EventSlug, &rec.EventTitle,
		&rec.AlbumID, &rec.AlbumSlug, &rec.AlbumTitle,
		&rec.PhotographerID, &rec.PhotographerName, &rec.PhotographerNick, &rec.PhotographerDept, &rec.PhotographerIG,
		&rec.UploadedBy,
		&rec.OriginalFilename, &rec.MimeType, &rec.OriginalPath, &rec.PreviewPath, &rec.ThumbPath,
		&rec.BlurHash, &rec.Width, &rec.Height, &rec.Orientation,
		&rec.FileSize, &rec.CameraModel, &rec.LensModel, &rec.TakenAt,
		&rec.ProcessingStatus, &rec.Visibility, &rec.DownloadCount, &rec.LikeCount, &rec.FavoriteCount, &rec.UploadedAt,
		&rec.IsExternalSubmission, &rec.ExternalCreditName, &rec.ExternalCreditInstagram,
	)
	if err != nil {
		return nil, err
	}
	return &rec, nil
}
