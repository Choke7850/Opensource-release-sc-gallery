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
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type EngagementRepo struct {
	pool *pgxpool.Pool
}

func NewEngagementRepo(pool *pgxpool.Pool) *EngagementRepo {
	return &EngagementRepo{pool: pool}
}

type ToggleLikeResult struct {
	Liked     bool  `json:"liked"`
	LikeCount int64 `json:"like_count"`
}

type ToggleFavoriteResult struct {
	Favorited     bool  `json:"favorited"`
	FavoriteCount int64 `json:"favorite_count"`
}

type EngagementMine struct {
	LikedIDs     []string `json:"liked_ids"`
	FavoritedIDs []string `json:"favorited_ids"`
}

type PhotoEngagementCounts struct {
	LikeCount     int64 `json:"like_count"`
	FavoriteCount int64 `json:"favorite_count"`
}

type UserActivitySummary struct {
	TotalLikes     int64 `json:"total_likes"`
	TotalFavorites int64 `json:"total_favorites"`
	TotalDownloads int64 `json:"total_downloads"`
}

type UserActivityItem struct {
	ID             int64      `json:"id"`
	Action         string     `json:"action"`
	PhotoID        *uuid.UUID `json:"photo_id,omitempty"`
	PhotoShortCode string     `json:"photo_short_code"`
	ThumbURL       string     `json:"thumb_url,omitempty"`
	EventTitle     string     `json:"event_title,omitempty"`
	AlbumTitle     string     `json:"album_title,omitempty"`
	Detail         string     `json:"detail"`
	CreatedAt      time.Time  `json:"created_at"`
}

type UserActivityFeed struct {
	Summary UserActivitySummary `json:"summary"`
	Items   []UserActivityItem  `json:"items"`
}

type ClientErrorReportInput struct {
	ErrorCode      string
	HTTPStatus     int
	PhotoID        *uuid.UUID
	PhotoShortCode string
	DownloadKind   string
	UserID         *uuid.UUID
	UserEmail      string
	IPAddress      string
	UserAgent      string
	Detail         string
}

func (r *EngagementRepo) ToggleLike(ctx context.Context, photoID uuid.UUID, actorKey string, userID *uuid.UUID) (*ToggleLikeResult, string, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var shortCode string
	if err := tx.QueryRow(ctx, `
		SELECT p.short_code FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		WHERE p.id = $1
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
	`, photoID).Scan(&shortCode); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, "", domain.ErrNotFound
		}
		return nil, "", err
	}

	// Atomic toggle: attempt DELETE first; only decrement if a row was actually deleted.
	// Otherwise attempt INSERT ON CONFLICT DO NOTHING; only increment if a row was actually inserted.
	var deletedID int64
	delErr := tx.QueryRow(ctx, `
		DELETE FROM photo_likes WHERE photo_id = $1 AND actor_key = $2 RETURNING id
	`, photoID, actorKey).Scan(&deletedID)

	liked := false
	delta := int64(0)
	if delErr == nil {
		liked = false
		delta = -1
	} else if errors.Is(delErr, pgx.ErrNoRows) {
		var insertedID int64
		insErr := tx.QueryRow(ctx, `
			INSERT INTO photo_likes (photo_id, actor_key, user_id)
			VALUES ($1, $2, $3)
			ON CONFLICT (photo_id, actor_key) DO NOTHING
			RETURNING id
		`, photoID, actorKey, userID).Scan(&insertedID)
		if insErr == nil {
			liked = true
			delta = 1
		} else if errors.Is(insErr, pgx.ErrNoRows) {
			// Concurrent insert already succeeded
			liked = true
			delta = 0
		} else {
			return nil, "", insErr
		}
	} else {
		return nil, "", delErr
	}

	var likeCount int64
	if err := tx.QueryRow(ctx, `
		UPDATE photos
		SET like_count = GREATEST(0, like_count + $2)
		WHERE id = $1
		RETURNING like_count
	`, photoID, delta).Scan(&likeCount); err != nil {
		return nil, "", err
	}

	if userID != nil {
		act := "unlike"
		if liked {
			act = "like"
		}
		_, _ = tx.Exec(ctx, `
			INSERT INTO user_activity_logs (user_id, action, photo_id, photo_short_code, detail)
			VALUES ($1, $2, $3, $4, '')
		`, *userID, act, photoID, shortCode)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, "", err
	}
	return &ToggleLikeResult{Liked: liked, LikeCount: likeCount}, shortCode, nil
}

// EnsureLikedBatch idempotently marks every public/ready photo in photoIDs as liked by actorKey
// (incrementing photos.like_count ONLY when a new photo_likes row is inserted, never toggling off).
func (r *EngagementRepo) EnsureLikedBatch(ctx context.Context, photoIDs []uuid.UUID, actorKey string, userID *uuid.UUID, logUserActivity bool) error {
	actorKey = strings.TrimSpace(actorKey)
	if len(photoIDs) == 0 || actorKey == "" {
		return nil
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rows, err := tx.Query(ctx, `
		WITH candidates AS (
			SELECT DISTINCT p.id AS photo_id
			FROM photos p
			JOIN events e ON e.id = p.event_id
			JOIN albums a ON a.id = p.album_id
			WHERE p.id = ANY($1::uuid[])
			  AND p.processing_status = 'ready'
			  AND p.visibility = 'public'
			  AND e.is_published = TRUE
			  AND a.is_published = TRUE
		),
		inserted AS (
			INSERT INTO photo_likes (photo_id, actor_key, user_id)
			SELECT c.photo_id, $2, $3
			FROM candidates c
			ON CONFLICT (photo_id, actor_key) DO NOTHING
			RETURNING photo_id
		),
		updated AS (
			UPDATE photos p
			SET like_count = p.like_count + 1
			FROM inserted i
			WHERE p.id = i.photo_id
			RETURNING p.id, p.short_code
		)
		SELECT id, short_code FROM updated
	`, photoIDs, actorKey, userID)
	if err != nil {
		return err
	}

	type likedPhoto struct {
		id        uuid.UUID
		shortCode string
	}
	newlyLiked := make([]likedPhoto, 0, len(photoIDs))
	for rows.Next() {
		var lp likedPhoto
		if scanErr := rows.Scan(&lp.id, &lp.shortCode); scanErr == nil {
			newlyLiked = append(newlyLiked, lp)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	if userID != nil && logUserActivity && len(newlyLiked) > 0 {
		for _, lp := range newlyLiked {
			_, _ = tx.Exec(ctx, `
				INSERT INTO user_activity_logs (user_id, action, photo_id, photo_short_code, detail)
				VALUES ($1, 'like', $2, $3, 'ถูกใจอัตโนมัติจากการดาวน์โหลด')
			`, *userID, lp.id, lp.shortCode)
		}
	}

	return tx.Commit(ctx)
}

func (r *EngagementRepo) ToggleFavorite(ctx context.Context, photoID uuid.UUID, userID uuid.UUID) (*ToggleFavoriteResult, string, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var shortCode string
	if err := tx.QueryRow(ctx, `
		SELECT p.short_code FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		WHERE p.id = $1
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
	`, photoID).Scan(&shortCode); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, "", domain.ErrNotFound
		}
		return nil, "", err
	}

	// Atomic toggle: attempt DELETE first; only decrement if a row was actually deleted.
	var deletedID int64
	delErr := tx.QueryRow(ctx, `
		DELETE FROM photo_favorites WHERE photo_id = $1 AND user_id = $2 RETURNING id
	`, photoID, userID).Scan(&deletedID)

	favorited := false
	delta := int64(0)
	if delErr == nil {
		favorited = false
		delta = -1
	} else if errors.Is(delErr, pgx.ErrNoRows) {
		var insertedID int64
		insErr := tx.QueryRow(ctx, `
			INSERT INTO photo_favorites (photo_id, user_id)
			VALUES ($1, $2)
			ON CONFLICT (photo_id, user_id) DO NOTHING
			RETURNING id
		`, photoID, userID).Scan(&insertedID)
		if insErr == nil {
			favorited = true
			delta = 1
		} else if errors.Is(insErr, pgx.ErrNoRows) {
			favorited = true
			delta = 0
		} else {
			return nil, "", insErr
		}
	} else {
		return nil, "", delErr
	}

	var favCount int64
	if err := tx.QueryRow(ctx, `
		UPDATE photos
		SET favorite_count = GREATEST(0, favorite_count + $2)
		WHERE id = $1
		RETURNING favorite_count
	`, photoID, delta).Scan(&favCount); err != nil {
		return nil, "", err
	}

	act := "unfavorite"
	if favorited {
		act = "favorite"
	}
	_, _ = tx.Exec(ctx, `
		INSERT INTO user_activity_logs (user_id, action, photo_id, photo_short_code, detail)
		VALUES ($1, $2, $3, $4, '')
	`, userID, act, photoID, shortCode)

	if err := tx.Commit(ctx); err != nil {
		return nil, "", err
	}
	return &ToggleFavoriteResult{Favorited: favorited, FavoriteCount: favCount}, shortCode, nil
}

func (r *EngagementRepo) GetMine(ctx context.Context, actorKeys []string, userID *uuid.UUID) (*EngagementMine, error) {
	out := &EngagementMine{
		LikedIDs:     make([]string, 0),
		FavoritedIDs: make([]string, 0),
	}

	if len(actorKeys) > 0 {
		rows, err := r.pool.Query(ctx, `
			SELECT DISTINCT photo_id::text
			FROM photo_likes
			WHERE actor_key = ANY($1::text[])
			LIMIT 2000
		`, actorKeys)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err == nil {
				out.LikedIDs = append(out.LikedIDs, id)
			}
		}
		rows.Close()
	}

	if userID != nil {
		rows, err := r.pool.Query(ctx, `
			SELECT photo_id::text
			FROM photo_favorites
			WHERE user_id = $1
			ORDER BY created_at DESC
			LIMIT 2000
		`, *userID)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err == nil {
				out.FavoritedIDs = append(out.FavoritedIDs, id)
			}
		}
		rows.Close()
	}

	return out, nil
}

func (r *EngagementRepo) GetCountsByPhotoIDs(ctx context.Context, ids []uuid.UUID) (map[string]PhotoEngagementCounts, error) {
	out := make(map[string]PhotoEngagementCounts, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, like_count, favorite_count
		FROM photos
		WHERE id = ANY($1::uuid[])
		  AND processing_status = 'ready'
		  AND visibility = 'public'
	`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var id string
		var c PhotoEngagementCounts
		if err := rows.Scan(&id, &c.LikeCount, &c.FavoriteCount); err != nil {
			return nil, err
		}
		out[id] = c
	}
	return out, rows.Err()
}

// ClaimVisitorLikes merges any anonymous visitor likes (scphoto_vid cookie) into the logged-in user's account
// so likes made before signing in appear in /favorites and never double-count.
func (r *EngagementRepo) ClaimVisitorLikes(ctx context.Context, visitorKey string, userID uuid.UUID) error {
	if len(visitorKey) == 0 {
		return nil
	}
	userActorKey := "u:" + userID.String()

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Quick check: any rows for this visitorKey?
	var pending int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM photo_likes WHERE actor_key = $1`, visitorKey).Scan(&pending); err != nil {
		return err
	}
	if pending == 0 {
		return nil
	}

	// 1. Delete visitor likes that duplicate an existing user like, and decrement photo.like_count accordingly.
	_, err = tx.Exec(ctx, `
		WITH dup AS (
			DELETE FROM photo_likes v
			USING photo_likes u
			WHERE v.actor_key = $1
			  AND u.actor_key = $2
			  AND v.photo_id = u.photo_id
			RETURNING v.photo_id
		)
		UPDATE photos p
		SET like_count = GREATEST(0, p.like_count - 1)
		FROM dup
		WHERE p.id = dup.photo_id
	`, visitorKey, userActorKey)
	if err != nil {
		return err
	}

	// 2. Transfer remaining visitor likes to the logged-in user and log activity.
	_, err = tx.Exec(ctx, `
		WITH moved AS (
			UPDATE photo_likes
			SET actor_key = $2, user_id = $3
			WHERE actor_key = $1
			RETURNING photo_id
		)
		INSERT INTO user_activity_logs (user_id, action, photo_id, photo_short_code, detail)
		SELECT $3, 'like', m.photo_id, COALESCE(p.short_code, ''), ''
		FROM moved m
		LEFT JOIN photos p ON p.id = m.photo_id
	`, visitorKey, userActorKey, userID)
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (r *EngagementRepo) ListLikedPhotos(ctx context.Context, userID uuid.UUID, limit int) ([]domain.PhotoRecord, error) {
	if limit < 1 || limit > 200 {
		limit = 100
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title,
		       p.album_id, a.slug, a.title,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, 'landscape'),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at
		FROM photo_likes l
		JOIN photos p ON p.id = l.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		WHERE l.user_id = $1
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
		ORDER BY l.created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.PhotoRecord, 0)
	for rows.Next() {
		var rec domain.PhotoRecord
		var statusStr, visStr string
		if err := rows.Scan(
			&rec.ID, &rec.ShortCode, &rec.EventID, &rec.EventSlug, &rec.EventTitle,
			&rec.AlbumID, &rec.AlbumSlug, &rec.AlbumTitle,
			&rec.PhotographerID, &rec.PhotographerName, &rec.PhotographerNick, &rec.PhotographerDept, &rec.PhotographerIG,
			&rec.UploadedBy, &rec.OriginalFilename, &rec.MimeType,
			&rec.OriginalPath, &rec.PreviewPath, &rec.ThumbPath, &rec.BlurHash,
			&rec.Width, &rec.Height, &rec.Orientation,
			&rec.FileSize, &rec.CameraModel, &rec.LensModel, &rec.TakenAt,
			&statusStr, &visStr, &rec.DownloadCount, &rec.LikeCount, &rec.FavoriteCount, &rec.UploadedAt,
		); err != nil {
			return nil, err
		}
		rec.ProcessingStatus = domain.PhotoStatus(statusStr)
		rec.Visibility = domain.PhotoVisibility(visStr)
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (r *EngagementRepo) ListFavoritePhotos(ctx context.Context, userID uuid.UUID, limit int) ([]domain.PhotoRecord, error) {
	if limit < 1 || limit > 200 {
		limit = 100
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.short_code, p.event_id, e.slug, e.title,
		       p.album_id, a.slug, a.title,
		       p.photographer_id, u.display_name, u.nickname, u.department, u.instagram_handle,
		       p.uploaded_by, p.original_filename, p.mime_type,
		       p.original_path, p.preview_path, p.thumb_path, p.blurhash,
		       COALESCE(p.width, 0), COALESCE(p.height, 0), COALESCE(p.orientation, 'landscape'),
		       p.file_size, p.camera_model, p.lens_model, p.taken_at,
		       p.processing_status, p.visibility, p.download_count, p.like_count, p.favorite_count, p.uploaded_at
		FROM photo_favorites f
		JOIN photos p ON p.id = f.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		JOIN users u ON u.id = p.photographer_id
		WHERE f.user_id = $1
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
		ORDER BY f.created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.PhotoRecord, 0)
	for rows.Next() {
		var rec domain.PhotoRecord
		var statusStr, visStr string
		if err := rows.Scan(
			&rec.ID, &rec.ShortCode, &rec.EventID, &rec.EventSlug, &rec.EventTitle,
			&rec.AlbumID, &rec.AlbumSlug, &rec.AlbumTitle,
			&rec.PhotographerID, &rec.PhotographerName, &rec.PhotographerNick, &rec.PhotographerDept, &rec.PhotographerIG,
			&rec.UploadedBy, &rec.OriginalFilename, &rec.MimeType,
			&rec.OriginalPath, &rec.PreviewPath, &rec.ThumbPath, &rec.BlurHash,
			&rec.Width, &rec.Height, &rec.Orientation,
			&rec.FileSize, &rec.CameraModel, &rec.LensModel, &rec.TakenAt,
			&statusStr, &visStr, &rec.DownloadCount, &rec.LikeCount, &rec.FavoriteCount, &rec.UploadedAt,
		); err != nil {
			return nil, err
		}
		rec.ProcessingStatus = domain.PhotoStatus(statusStr)
		rec.Visibility = domain.PhotoVisibility(visStr)
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (r *EngagementRepo) RecordActivity(ctx context.Context, userID uuid.UUID, action string, photoID *uuid.UUID, shortCode, detail string) {
	_, _ = r.pool.Exec(ctx, `
		INSERT INTO user_activity_logs (user_id, action, photo_id, photo_short_code, detail)
		VALUES ($1, $2, $3, $4, $5)
	`, userID, strings.TrimSpace(action), photoID, strings.TrimSpace(shortCode), strings.TrimSpace(detail))
}

func (r *EngagementRepo) GetUserActivity(ctx context.Context, userID uuid.UUID, imgBaseURL string, limit int) (*UserActivityFeed, error) {
	if limit < 1 || limit > 150 {
		limit = 80
	}
	feed := &UserActivityFeed{
		Items: make([]UserActivityItem, 0),
	}

	_ = r.pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM photo_likes WHERE user_id = $1),
			(SELECT COUNT(*) FROM photo_favorites WHERE user_id = $1),
			(SELECT COUNT(*) FROM user_activity_logs WHERE user_id = $1 AND action IN ('download', 'download_zip'))
	`, userID).Scan(&feed.Summary.TotalLikes, &feed.Summary.TotalFavorites, &feed.Summary.TotalDownloads)

	rows, err := r.pool.Query(ctx, `
		SELECT l.id, l.action, l.photo_id,
		       COALESCE(NULLIF(l.photo_short_code, ''), COALESCE(p.short_code, '')),
		       COALESCE(p.thumb_path, ''),
		       COALESCE(e.title, ''),
		       COALESCE(a.title, ''),
		       l.detail, l.created_at
		FROM user_activity_logs l
		LEFT JOIN photos p ON p.id = l.photo_id AND p.visibility = 'public' AND p.processing_status = 'ready'
		LEFT JOIN events e ON e.id = p.event_id
		LEFT JOIN albums a ON a.id = p.album_id
		WHERE l.user_id = $1
		ORDER BY l.created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var it UserActivityItem
		var thumbRel string
		if err := rows.Scan(
			&it.ID, &it.Action, &it.PhotoID, &it.PhotoShortCode,
			&thumbRel, &it.EventTitle, &it.AlbumTitle, &it.Detail, &it.CreatedAt,
		); err != nil {
			return nil, err
		}
		if thumbRel != "" {
			it.ThumbURL = imgBaseURL + "/thumb/" + thumbRel
		}
		feed.Items = append(feed.Items, it)
	}
	return feed, rows.Err()
}

// InsertErrorReport records a verified client download error and returns true if admins should be alerted
// (deduplicated per error_code + photo_short_code within the last 10 minutes to prevent spam).
func (r *EngagementRepo) InsertErrorReport(ctx context.Context, in ClientErrorReportInput) (shouldAlert bool, err error) {
	var recentCount int
	_ = r.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM client_error_reports
		WHERE error_code = $1
		  AND photo_short_code = $2
		  AND created_at >= NOW() - INTERVAL '10 minutes'
	`, in.ErrorCode, in.PhotoShortCode).Scan(&recentCount)

	_, err = r.pool.Exec(ctx, `
		INSERT INTO client_error_reports (
			error_code, http_status, photo_id, photo_short_code, download_kind,
			user_id, user_email, ip_address, user_agent, detail
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, in.ErrorCode, in.HTTPStatus, in.PhotoID, in.PhotoShortCode, in.DownloadKind,
		in.UserID, in.UserEmail, in.IPAddress, in.UserAgent, in.Detail)
	if err != nil {
		return false, err
	}
	return recentCount == 0, nil
}

type WrappedTopEvent struct {
	Slug          string `json:"slug"`
	Title         string `json:"title"`
	Count         int64  `json:"count"`
	CoverThumbURL string `json:"cover_thumb_url,omitempty"`
}

type WrappedTopPhotographer struct {
	DisplayName     string `json:"display_name"`
	Nickname        string `json:"nickname,omitempty"`
	Department      string `json:"department,omitempty"`
	InstagramHandle string `json:"instagram_handle,omitempty"`
	Count           int64  `json:"count"`
}

type WrappedPhotoHighlight struct {
	ID         uuid.UUID `json:"id"`
	ShortCode  string    `json:"short_code"`
	ThumbURL   string    `json:"thumb_url"`
	PreviewURL string    `json:"preview_url"`
	EventTitle string    `json:"event_title"`
	AlbumTitle string    `json:"album_title"`
}

type UserWrappedStats struct {
	YearBE              int                     `json:"year_be"`
	DisplayName         string                  `json:"display_name"`
	ClassRoom           string                  `json:"class_room,omitempty"`
	StudyPlan           string                  `json:"study_plan,omitempty"`
	StudentID           string                  `json:"student_id,omitempty"`
	TotalLikes          int64                   `json:"total_likes"`
	TotalFavorites      int64                   `json:"total_favorites"`
	TotalDownloads      int64                   `json:"total_downloads"`
	TotalInteractions   int64                   `json:"total_interactions"`
	ActiveDays          int64                   `json:"active_days"`
	PeakHour            int                     `json:"peak_hour"`
	HasPeakHour         bool                    `json:"has_peak_hour"`
	PersonaTitle        string                  `json:"persona_title"`
	PersonaSubtitle     string                  `json:"persona_subtitle"`
	FavoriteOrientation string                  `json:"favorite_orientation"`
	TopPercentile       int                     `json:"top_percentile"`
	FirstActivityAt     *time.Time              `json:"first_activity_at,omitempty"`
	TopEvent            *WrappedTopEvent        `json:"top_event,omitempty"`
	TopPhotographer     *WrappedTopPhotographer `json:"top_photographer,omitempty"`
	HighlightPhotos     []WrappedPhotoHighlight `json:"highlight_photos"`
}

func computeWrappedPersona(hasPeak bool, hour int, downloads, likes, favs int64) (string, string) {
	total := downloads + likes + favs
	if total == 0 {
		return "นักสำรวจหน้าใหม่", "เพิ่งเริ่มต้นเก็บความทรงจำในคลังภาพโรงเรียนของคุณ (Your School)"
	}
	if downloads >= 15 && downloads >= likes {
		return "สายเก็บภาพตัวจริง", "เจอรูปสวยเมื่อไหร่ โหลดเก็บความละเอียดต้นฉบับไว้ครบทุกช็อต"
	}
	if favs >= 8 {
		return "นักสะสมความทรงจำ", "ปักหมุดภาพโปรดไว้เป็นคอลเลกชันส่วนตัวแบบไม่พลาดสักโมเมนต์"
	}
	if hasPeak {
		switch {
		case hour >= 22 || hour < 5:
			return "สายไถคลังภาพยามดึก", "ยิ่งดึกยิ่งอิน ชอบเปิดย้อนดูรูปกิจกรรมโรงเรียนก่อนนอน"
		case hour >= 5 && hour < 10:
			return "สายเช็กไวรับเช้าวันใหม่", "ตื่นปุ๊บเปิดส่องภาพกิจกรรมปั๊บ ทันทุกอัปเดตก่อนใคร"
		case hour >= 16 && hour < 22:
			return "สายส่องหลังเลิกเรียน", "จบคาบเรียนหรือจบงานปุ๊บ รีบเข้ามาตามเก็บภาพประทับใจทันที"
		default:
			return "สายพักเที่ยงส่องรูปเพื่อน", "ใช้เวลาว่างระหว่างวันเปิดดูภาพและส่งต่อความทรงจำกับเพื่อน"
		}
	}
	return "คนรักความทรงจำสภานักเรียน", "ทุกกิจกรรมโรงเรียนมีเรื่องราวที่คุณร่วมเก็บไว้ในคลังภาพ"
}

func (r *EngagementRepo) GetUserWrapped(ctx context.Context, user *domain.User, imgBaseURL string) (*UserWrappedStats, error) {
	nowBkk := time.Now().In(time.FixedZone("ICT", 7*3600))
	stats := &UserWrappedStats{
		YearBE:          nowBkk.Year() + 543,
		DisplayName:     user.DisplayName,
		ClassRoom:       user.ClassRoom,
		StudyPlan:       user.StudyPlan,
		StudentID:       user.StudentID,
		HighlightPhotos: make([]WrappedPhotoHighlight, 0, 4),
	}

	// 1. Core counts
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM photo_likes WHERE user_id = $1`, user.ID).Scan(&stats.TotalLikes)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM photo_favorites WHERE user_id = $1`, user.ID).Scan(&stats.TotalFavorites)
	_ = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM user_activity_logs
		WHERE user_id = $1 AND action IN ('download', 'download_zip')
	`, user.ID).Scan(&stats.TotalDownloads)
	stats.TotalInteractions = stats.TotalLikes + stats.TotalFavorites + stats.TotalDownloads

	// 2. Active days & first memory timestamp across likes, favorites, and logs
	var firstAt *time.Time
	_ = r.pool.QueryRow(ctx, `
		WITH all_ts AS (
			SELECT created_at FROM user_activity_logs WHERE user_id = $1
			UNION ALL
			SELECT created_at FROM photo_likes WHERE user_id = $1
			UNION ALL
			SELECT created_at FROM photo_favorites WHERE user_id = $1
		)
		SELECT COUNT(DISTINCT (created_at AT TIME ZONE 'Asia/Bangkok')::date), MIN(created_at)
		FROM all_ts
	`, user.ID).Scan(&stats.ActiveDays, &firstAt)
	stats.FirstActivityAt = firstAt

	// 3. Peak active hour (Asia/Bangkok)
	var peakHr int
	var peakCnt int64
	if err := r.pool.QueryRow(ctx, `
		WITH all_ts AS (
			SELECT created_at FROM user_activity_logs WHERE user_id = $1
			UNION ALL
			SELECT created_at FROM photo_likes WHERE user_id = $1
			UNION ALL
			SELECT created_at FROM photo_favorites WHERE user_id = $1
		)
		SELECT EXTRACT(HOUR FROM (created_at AT TIME ZONE 'Asia/Bangkok'))::int AS hr, COUNT(*) AS cnt
		FROM all_ts
		GROUP BY hr
		ORDER BY cnt DESC, hr DESC
		LIMIT 1
	`, user.ID).Scan(&peakHr, &peakCnt); err == nil && peakCnt > 0 {
		stats.PeakHour = peakHr
		stats.HasPeakHour = true
	}

	// 4. Top Event interacted with
	var topEv WrappedTopEvent
	var evThumb string
	if err := r.pool.QueryRow(ctx, `
		WITH touched AS (
			SELECT photo_id FROM photo_likes WHERE user_id = $1
			UNION ALL
			SELECT photo_id FROM photo_favorites WHERE user_id = $1
			UNION ALL
			SELECT photo_id FROM user_activity_logs WHERE user_id = $1 AND photo_id IS NOT NULL AND action IN ('download', 'download_zip')
		)
		SELECT e.slug, e.title, COUNT(*) AS cnt, COALESCE(cp.thumb_path, '')
		FROM touched t
		JOIN photos p ON p.id = t.photo_id AND p.visibility = 'public' AND p.processing_status = 'ready'
		JOIN events e ON e.id = p.event_id AND e.is_published = TRUE
		LEFT JOIN photos cp ON cp.id = e.cover_photo_id AND cp.visibility = 'public' AND cp.processing_status = 'ready'
		GROUP BY e.id, e.slug, e.title, cp.thumb_path
		ORDER BY cnt DESC, e.event_date DESC
		LIMIT 1
	`, user.ID).Scan(&topEv.Slug, &topEv.Title, &topEv.Count, &evThumb); err == nil && topEv.Count > 0 {
		if len(evThumb) > 0 {
			topEv.CoverThumbURL = imgBaseURL + "/thumb/" + evThumb
		}
		stats.TopEvent = &topEv
	}

	// 5. Favorite Photographer
	var topPh WrappedTopPhotographer
	if err := r.pool.QueryRow(ctx, `
		WITH touched AS (
			SELECT photo_id FROM photo_likes WHERE user_id = $1
			UNION ALL
			SELECT photo_favorites.photo_id FROM photo_favorites WHERE user_id = $1
			UNION ALL
			SELECT photo_id FROM user_activity_logs WHERE user_id = $1 AND photo_id IS NOT NULL AND action IN ('download', 'download_zip')
		)
		SELECT u.display_name, u.nickname, u.department, u.instagram_handle, COUNT(*) AS cnt
		FROM touched t
		JOIN photos p ON p.id = t.photo_id AND p.visibility = 'public' AND p.processing_status = 'ready'
		JOIN users u ON u.id = p.photographer_id
		GROUP BY u.id, u.display_name, u.nickname, u.department, u.instagram_handle
		ORDER BY cnt DESC
		LIMIT 1
	`, user.ID).Scan(&topPh.DisplayName, &topPh.Nickname, &topPh.Department, &topPh.InstagramHandle, &topPh.Count); err == nil && topPh.Count > 0 {
		stats.TopPhotographer = &topPh
	}

	// 6. Preferred Photo Orientation
	var orient string
	if err := r.pool.QueryRow(ctx, `
		WITH touched AS (
			SELECT photo_id FROM photo_likes WHERE user_id = $1
			UNION ALL
			SELECT photo_id FROM photo_favorites WHERE user_id = $1
			UNION ALL
			SELECT photo_id FROM user_activity_logs WHERE user_id = $1 AND photo_id IS NOT NULL AND action IN ('download', 'download_zip')
		)
		SELECT COALESCE(p.orientation, 'landscape') AS ori
		FROM touched t
		JOIN photos p ON p.id = t.photo_id AND p.visibility = 'public' AND p.processing_status = 'ready'
		GROUP BY ori
		ORDER BY COUNT(*) DESC
		LIMIT 1
	`, user.ID).Scan(&orient); err == nil {
		stats.FavoriteOrientation = orient
	}

	// 7. Relative Top Percentile among active logged-in users
	var totalUsers, higherUsers int64
	_ = r.pool.QueryRow(ctx, `
		WITH scores AS (
			SELECT user_id, COUNT(*)::bigint AS score
			FROM (
				SELECT user_id FROM photo_likes WHERE user_id IS NOT NULL
				UNION ALL
				SELECT user_id FROM photo_favorites
				UNION ALL
				SELECT user_id FROM user_activity_logs WHERE action IN ('download', 'download_zip')
			) s
			GROUP BY user_id
		)
		SELECT COUNT(*), COUNT(*) FILTER (WHERE score > $1)
		FROM scores
	`, stats.TotalInteractions).Scan(&totalUsers, &higherUsers)
	if stats.TotalInteractions > 0 && totalUsers > 0 {
		pct := int(((higherUsers + 1) * 100) / totalUsers)
		if pct < 1 {
			pct = 1
		}
		if pct > 100 {
			pct = 100
		}
		stats.TopPercentile = pct
	}

	// 8. Up to 4 Highlight Photos (prioritizing Favorites -> Likes -> Downloads)
	rows, err := r.pool.Query(ctx, `
		WITH ranked AS (
			SELECT photo_id, MAX(weight) AS w, MAX(ts) AS last_ts
			FROM (
				SELECT photo_id, 3 AS weight, created_at AS ts FROM photo_favorites WHERE user_id = $1
				UNION ALL
				SELECT photo_id, 2 AS weight, created_at AS ts FROM photo_likes WHERE user_id = $1
				UNION ALL
				SELECT photo_id, 1 AS weight, created_at AS ts FROM user_activity_logs WHERE user_id = $1 AND photo_id IS NOT NULL AND action IN ('download', 'download_zip')
			) src
			GROUP BY photo_id
		)
		SELECT p.id, p.short_code, COALESCE(p.thumb_path, ''), COALESCE(p.preview_path, ''), e.title, a.title
		FROM ranked r
		JOIN photos p ON p.id = r.photo_id AND p.visibility = 'public' AND p.processing_status = 'ready'
		JOIN events e ON e.id = p.event_id AND e.is_published = TRUE
		JOIN albums a ON a.id = p.album_id AND a.is_published = TRUE
		ORDER BY r.w DESC, r.last_ts DESC
		LIMIT 4
	`, user.ID)
	if err == nil {
		for rows.Next() {
			var hp WrappedPhotoHighlight
			var thumbRel, prevRel string
			if err := rows.Scan(&hp.ID, &hp.ShortCode, &thumbRel, &prevRel, &hp.EventTitle, &hp.AlbumTitle); err == nil {
				if len(thumbRel) > 0 {
					hp.ThumbURL = imgBaseURL + "/thumb/" + thumbRel
				}
				if len(prevRel) > 0 {
					hp.PreviewURL = imgBaseURL + "/preview/" + prevRel
				}
				stats.HighlightPhotos = append(stats.HighlightPhotos, hp)
			}
		}
		rows.Close()
	}

	stats.PersonaTitle, stats.PersonaSubtitle = computeWrappedPersona(
		stats.HasPeakHour, stats.PeakHour, stats.TotalDownloads, stats.TotalLikes, stats.TotalFavorites,
	)
	return stats, nil
}
