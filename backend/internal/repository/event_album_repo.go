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
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type EventAlbumRepo struct {
	pool *pgxpool.Pool
}

func NewEventAlbumRepo(pool *pgxpool.Pool) *EventAlbumRepo {
	return &EventAlbumRepo{pool: pool}
}

type PhotoCleanupRef struct {
	ID               uuid.UUID
	ThumbPath        string
	PreviewPath      string
	OriginalPath     string
	ProcessingStatus domain.PhotoStatus
	Visibility       domain.PhotoVisibility
}

func mapPGSlugError(err error, entityLabel string) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return domain.NewError(
			http.StatusConflict,
			"DUPLICATE_SLUG",
			"รหัสลิงก์ (slug) ของ"+entityLabel+"นี้ถูกใช้งานแล้ว กรุณาเปลี่ยน slug ไม่ให้ซ้ำกัน",
			nil,
		)
	}
	return err
}

func (r *EventAlbumRepo) ListEvents(ctx context.Context, onlyPublished bool, imgBaseURL string) ([]domain.EventSummary, error) {
	const q = `
		SELECT e.id, e.slug, e.title, e.description, to_char(e.event_date, 'YYYY-MM-DD'),
		       e.cover_photo_id, COALESCE(cp.thumb_path, fp.thumb_path, ''), COALESCE(cp.blurhash, fp.blurhash, ''),
		       e.priority, e.is_published,
		       COALESCE(ps.photo_count, 0),
		       COALESCE(ps.total_likes, 0),
		       COALESCE(ps.total_downloads, 0),
		       COALESCE(ps.total_views, 0),
		       (SELECT COUNT(*) FROM event_drop_alerts da WHERE da.event_id = e.id AND da.notified_at IS NULL) AS alert_count,
		       e.created_at
		FROM events e
		LEFT JOIN photos cp ON cp.id = e.cover_photo_id AND cp.processing_status = 'ready' AND cp.visibility = 'public'
		LEFT JOIN LATERAL (
			SELECT
				COUNT(*)::bigint AS photo_count,
				COALESCE(SUM(p.like_count), 0)::bigint AS total_likes,
				COALESCE(SUM(p.download_count), 0)::bigint AS total_downloads,
				COALESCE(SUM(p.view_count), 0)::bigint AS total_views
			FROM photos p
			WHERE p.event_id = e.id
			  AND p.processing_status = 'ready'
			  AND p.visibility = 'public'
		) ps ON TRUE
		LEFT JOIN LATERAL (
			SELECT p.thumb_path, p.blurhash
			FROM photos p
			JOIN albums a ON a.id = p.album_id
			WHERE p.event_id = e.id
			  AND p.processing_status = 'ready'
			  AND p.visibility = 'public'
			  AND ($1 = FALSE OR a.is_published = TRUE)
			ORDER BY p.like_count DESC, p.download_count DESC, p.taken_at DESC, p.id DESC
			LIMIT 1
		) fp ON cp.id IS NULL
		WHERE ($1 = FALSE OR e.is_published = TRUE)
		ORDER BY e.priority DESC, e.event_date DESC, e.created_at DESC`
	rows, err := r.pool.Query(ctx, q, onlyPublished)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.EventSummary, 0)
	for rows.Next() {
		var ev domain.EventSummary
		var thumbRel string
		if err := rows.Scan(
			&ev.ID, &ev.Slug, &ev.Title, &ev.Description, &ev.EventDate,
			&ev.CoverPhotoID, &thumbRel, &ev.CoverBlur, &ev.Priority, &ev.IsPublished,
			&ev.PhotoCount, &ev.TotalLikes, &ev.TotalDownloads, &ev.TotalViews, &ev.AlertCount, &ev.CreatedAt,
		); err != nil {
			return nil, err
		}
		if thumbRel != "" {
			ev.CoverThumb = imgBaseURL + "/thumb/" + thumbRel
		}
		out = append(out, ev)
	}
	return out, rows.Err()
}

func (r *EventAlbumRepo) FindEventBySlug(ctx context.Context, slug string, onlyPublished bool, imgBaseURL string) (*domain.EventDetail, error) {
	const q = `
		SELECT e.id, e.slug, e.title, e.description, to_char(e.event_date, 'YYYY-MM-DD'),
		       e.cover_photo_id, COALESCE(cp.thumb_path, fp.thumb_path, ''), COALESCE(cp.blurhash, fp.blurhash, ''),
		       e.priority, e.is_published,
		       COALESCE(ps.photo_count, 0),
		       COALESCE(ps.total_likes, 0),
		       COALESCE(ps.total_downloads, 0),
		       COALESCE(ps.total_views, 0),
		       (SELECT COUNT(*) FROM event_drop_alerts da WHERE da.event_id = e.id AND da.notified_at IS NULL) AS alert_count,
		       e.created_at
		FROM events e
		LEFT JOIN photos cp ON cp.id = e.cover_photo_id AND cp.processing_status = 'ready' AND cp.visibility = 'public'
		LEFT JOIN LATERAL (
			SELECT
				COUNT(*)::bigint AS photo_count,
				COALESCE(SUM(p.like_count), 0)::bigint AS total_likes,
				COALESCE(SUM(p.download_count), 0)::bigint AS total_downloads,
				COALESCE(SUM(p.view_count), 0)::bigint AS total_views
			FROM photos p
			WHERE p.event_id = e.id
			  AND p.processing_status = 'ready'
			  AND p.visibility = 'public'
		) ps ON TRUE
		LEFT JOIN LATERAL (
			SELECT p.thumb_path, p.blurhash
			FROM photos p
			JOIN albums a ON a.id = p.album_id
			WHERE p.event_id = e.id
			  AND p.processing_status = 'ready'
			  AND p.visibility = 'public'
			  AND ($2 = FALSE OR a.is_published = TRUE)
			ORDER BY p.like_count DESC, p.download_count DESC, p.taken_at DESC, p.id DESC
			LIMIT 1
		) fp ON cp.id IS NULL
		WHERE e.slug = $1 AND ($2 = FALSE OR e.is_published = TRUE)`
	var detail domain.EventDetail
	var thumbRel string
	err := r.pool.QueryRow(ctx, q, strings.TrimSpace(slug), onlyPublished).Scan(
		&detail.ID, &detail.Slug, &detail.Title, &detail.Description, &detail.EventDate,
		&detail.CoverPhotoID, &thumbRel, &detail.CoverBlur, &detail.Priority, &detail.IsPublished,
		&detail.PhotoCount, &detail.TotalLikes, &detail.TotalDownloads, &detail.TotalViews, &detail.AlertCount, &detail.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if thumbRel != "" {
		detail.CoverThumb = imgBaseURL + "/thumb/" + thumbRel
	}
	albums, err := r.ListAlbumsByEvent(ctx, detail.ID, onlyPublished)
	if err != nil {
		return nil, err
	}
	detail.Albums = albums
	return &detail, nil
}

func (r *EventAlbumRepo) ListAlbumsByEvent(ctx context.Context, eventID uuid.UUID, onlyPublished bool) ([]domain.AlbumSummary, error) {
	const q = `
		SELECT a.id, a.event_id, a.slug, a.title, a.description, a.sort_order, a.priority, a.is_published,
		       (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id AND p.processing_status = 'ready' AND p.visibility = 'public') AS photo_count
		FROM albums a
		WHERE a.event_id = $1 AND ($2 = FALSE OR a.is_published = TRUE)
		ORDER BY a.priority DESC, a.sort_order ASC, a.created_at ASC`
	rows, err := r.pool.Query(ctx, q, eventID, onlyPublished)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.AlbumSummary, 0)
	for rows.Next() {
		var al domain.AlbumSummary
		if err := rows.Scan(&al.ID, &al.EventID, &al.Slug, &al.Title, &al.Description, &al.SortOrder, &al.Priority, &al.IsPublished, &al.PhotoCount); err != nil {
			return nil, err
		}
		out = append(out, al)
	}
	return out, rows.Err()
}

func (r *EventAlbumRepo) CreateEvent(ctx context.Context, slug, title, description, eventDate string, priority int, isPublished bool, createdBy uuid.UUID) (*domain.EventSummary, error) {
	const q = `
		INSERT INTO events (slug, title, description, event_date, priority, is_published, created_by)
		VALUES ($1, $2, $3, $4::date, $5, $6, $7)
		RETURNING id, slug, title, description, to_char(event_date, 'YYYY-MM-DD'), cover_photo_id, priority, is_published, created_at`
	var ev domain.EventSummary
	err := r.pool.QueryRow(ctx, q,
		strings.ToLower(strings.TrimSpace(slug)),
		strings.TrimSpace(title),
		strings.TrimSpace(description),
		eventDate, priority, isPublished, createdBy,
	).Scan(
		&ev.ID, &ev.Slug, &ev.Title, &ev.Description, &ev.EventDate, &ev.CoverPhotoID, &ev.Priority, &ev.IsPublished, &ev.CreatedAt,
	)
	if err != nil {
		return nil, mapPGSlugError(err, "อีเวนต์")
	}
	return &ev, nil
}

func (r *EventAlbumRepo) UpdateEvent(
	ctx context.Context,
	id uuid.UUID,
	slug, title, description, eventDate *string,
	coverPhotoID *uuid.UUID,
	clearCover bool,
	priority *int,
	isPublished *bool,
) (*domain.EventSummary, error) {
	var cleanSlug *string
	if slug != nil {
		s := strings.ToLower(strings.TrimSpace(*slug))
		if len(s) > 0 {
			cleanSlug = &s
		}
	}
	const q = `
		UPDATE events SET
			slug = COALESCE($2, slug),
			title = COALESCE($3, title),
			description = COALESCE($4, description),
			event_date = COALESCE($5::date, event_date),
			cover_photo_id = CASE WHEN $7 THEN NULL ELSE COALESCE($6, cover_photo_id) END,
			priority = COALESCE($8, priority),
			is_published = COALESCE($9, is_published),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, slug, title, description, to_char(event_date, 'YYYY-MM-DD'), cover_photo_id, priority, is_published, created_at`
	var ev domain.EventSummary
	err := r.pool.QueryRow(ctx, q, id, cleanSlug, title, description, eventDate, coverPhotoID, clearCover, priority, isPublished).Scan(
		&ev.ID, &ev.Slug, &ev.Title, &ev.Description, &ev.EventDate, &ev.CoverPhotoID, &ev.Priority, &ev.IsPublished, &ev.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, mapPGSlugError(err, "อีเวนต์")
	}
	return &ev, nil
}

func (r *EventAlbumRepo) ListPhotoRefsByEvent(ctx context.Context, eventID uuid.UUID) ([]PhotoCleanupRef, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, thumb_path, preview_path, original_path, processing_status, visibility
		FROM photos
		WHERE event_id = $1
	`, eventID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]PhotoCleanupRef, 0)
	for rows.Next() {
		var p PhotoCleanupRef
		var ps, vis string
		if err := rows.Scan(&p.ID, &p.ThumbPath, &p.PreviewPath, &p.OriginalPath, &ps, &vis); err != nil {
			return nil, err
		}
		p.ProcessingStatus = domain.PhotoStatus(ps)
		p.Visibility = domain.PhotoVisibility(vis)
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *EventAlbumRepo) ListPhotoRefsByAlbum(ctx context.Context, albumID uuid.UUID) ([]PhotoCleanupRef, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, thumb_path, preview_path, original_path, processing_status, visibility
		FROM photos
		WHERE album_id = $1
	`, albumID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]PhotoCleanupRef, 0)
	for rows.Next() {
		var p PhotoCleanupRef
		var ps, vis string
		if err := rows.Scan(&p.ID, &p.ThumbPath, &p.PreviewPath, &p.OriginalPath, &ps, &vis); err != nil {
			return nil, err
		}
		p.ProcessingStatus = domain.PhotoStatus(ps)
		p.Visibility = domain.PhotoVisibility(vis)
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *EventAlbumRepo) DeleteEventWithPhotos(ctx context.Context, eventID uuid.UUID) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var lockedID uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM events WHERE id = $1 FOR UPDATE`, eventID).Scan(&lockedID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrNotFound
		}
		return err
	}
	_, _ = tx.Exec(ctx, `UPDATE events SET cover_photo_id = NULL WHERE id = $1`, eventID)
	if _, err := tx.Exec(ctx, `DELETE FROM takedown_reports WHERE photo_id IN (SELECT id FROM photos WHERE event_id = $1)`, eventID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM photos WHERE event_id = $1`, eventID); err != nil {
		return err
	}
	tag, err := tx.Exec(ctx, `DELETE FROM events WHERE id = $1`, eventID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return tx.Commit(ctx)
}

func (r *EventAlbumRepo) DeleteAlbumWithPhotos(ctx context.Context, albumID uuid.UUID) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var lockedID uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM albums WHERE id = $1 FOR UPDATE`, albumID).Scan(&lockedID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrNotFound
		}
		return err
	}
	_, _ = tx.Exec(ctx, `
		UPDATE events SET cover_photo_id = NULL
		WHERE cover_photo_id IN (SELECT id FROM photos WHERE album_id = $1)
	`, albumID)
	if _, err := tx.Exec(ctx, `DELETE FROM takedown_reports WHERE photo_id IN (SELECT id FROM photos WHERE album_id = $1)`, albumID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM photos WHERE album_id = $1`, albumID); err != nil {
		return err
	}
	tag, err := tx.Exec(ctx, `DELETE FROM albums WHERE id = $1`, albumID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return tx.Commit(ctx)
}

func (r *EventAlbumRepo) CreateAlbum(ctx context.Context, eventID uuid.UUID, slug, title, description string, sortOrder, priority int, isPublished bool) (*domain.AlbumSummary, error) {
	const q = `
		INSERT INTO albums (event_id, slug, title, description, sort_order, priority, is_published)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, event_id, slug, title, description, sort_order, priority, is_published`
	var al domain.AlbumSummary
	err := r.pool.QueryRow(ctx, q,
		eventID,
		strings.ToLower(strings.TrimSpace(slug)),
		strings.TrimSpace(title),
		strings.TrimSpace(description),
		sortOrder, priority, isPublished,
	).Scan(
		&al.ID, &al.EventID, &al.Slug, &al.Title, &al.Description, &al.SortOrder, &al.Priority, &al.IsPublished,
	)
	if err != nil {
		return nil, mapPGSlugError(err, "อัลบั้ม")
	}
	return &al, nil
}

func (r *EventAlbumRepo) UpdateAlbum(
	ctx context.Context,
	id uuid.UUID,
	slug, title, description *string,
	sortOrder, priority *int,
	isPublished *bool,
) (*domain.AlbumSummary, error) {
	var cleanSlug *string
	if slug != nil {
		s := strings.ToLower(strings.TrimSpace(*slug))
		if len(s) > 0 {
			cleanSlug = &s
		}
	}
	const q = `
		UPDATE albums SET
			slug = COALESCE($2, slug),
			title = COALESCE($3, title),
			description = COALESCE($4, description),
			sort_order = COALESCE($5, sort_order),
			priority = COALESCE($6, priority),
			is_published = COALESCE($7, is_published),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, event_id, slug, title, description, sort_order, priority, is_published`
	var al domain.AlbumSummary
	err := r.pool.QueryRow(ctx, q, id, cleanSlug, title, description, sortOrder, priority, isPublished).Scan(
		&al.ID, &al.EventID, &al.Slug, &al.Title, &al.Description, &al.SortOrder, &al.Priority, &al.IsPublished,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, mapPGSlugError(err, "อัลบั้ม")
	}
	return &al, nil
}

func (r *EventAlbumRepo) AlbumBelongsToEvent(ctx context.Context, albumID, eventID uuid.UUID) (bool, error) {
	var ok bool
	err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM albums WHERE id = $1 AND event_id = $2)`, albumID, eventID).Scan(&ok)
	return ok, err
}

func (r *EventAlbumRepo) FindEventSummaryByID(ctx context.Context, eventID uuid.UUID) (slug, title string, isPublished bool, err error) {
	err = r.pool.QueryRow(ctx, `SELECT slug, title, is_published FROM events WHERE id = $1`, eventID).Scan(&slug, &title, &isPublished)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", false, nil
	}
	return slug, title, isPublished, err
}

func (r *EventAlbumRepo) FindEventAndAlbumNames(ctx context.Context, eventID, albumID uuid.UUID) (eventSlug, eventTitle, albumSlug, albumTitle string, isPublished bool, err error) {
	const q = `
		SELECT e.slug, e.title, a.slug, a.title, (e.is_published AND a.is_published)
		FROM events e
		JOIN albums a ON a.event_id = e.id
		WHERE e.id = $1 AND a.id = $2`
	err = r.pool.QueryRow(ctx, q, eventID, albumID).Scan(&eventSlug, &eventTitle, &albumSlug, &albumTitle, &isPublished)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", "", "", false, nil
	}
	return eventSlug, eventTitle, albumSlug, albumTitle, isPublished, err
}

type DropAlertSubscriber struct {
	UserID uuid.UUID
	Email  string
}

type ToggleDropAlertResult struct {
	Subscribed bool  `json:"subscribed"`
	AlertCount int64 `json:"alert_count"`
}

func (r *EventAlbumRepo) ToggleEventDropAlert(ctx context.Context, eventID, userID uuid.UUID, email string) (*ToggleDropAlertResult, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM events WHERE id = $1 AND is_published = TRUE)`, eventID).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, domain.ErrNotFound
	}

	var existingID int64
	var notified bool
	err = tx.QueryRow(ctx, `
		SELECT id, (notified_at IS NOT NULL)
		FROM event_drop_alerts
		WHERE event_id = $1 AND user_id = $2
	`, eventID, userID).Scan(&existingID, &notified)

	subscribed := false
	if errors.Is(err, pgx.ErrNoRows) {
		if _, err := tx.Exec(ctx, `
			INSERT INTO event_drop_alerts (event_id, user_id, email, notified_at)
			VALUES ($1, $2, $3, NULL)
		`, eventID, userID, email); err != nil {
			return nil, err
		}
		subscribed = true
	} else if err != nil {
		return nil, err
	} else if notified {
		// Re-arm alert for the next drop on this event
		if _, err := tx.Exec(ctx, `
			UPDATE event_drop_alerts
			SET notified_at = NULL, email = $2, created_at = NOW()
			WHERE id = $1
		`, existingID, email); err != nil {
			return nil, err
		}
		subscribed = true
	} else {
		// Unsubscribe active pending alert
		if _, err := tx.Exec(ctx, `DELETE FROM event_drop_alerts WHERE id = $1`, existingID); err != nil {
			return nil, err
		}
		subscribed = false
	}

	var count int64
	if err := tx.QueryRow(ctx, `
		SELECT COUNT(*) FROM event_drop_alerts WHERE event_id = $1 AND notified_at IS NULL
	`, eventID).Scan(&count); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ToggleDropAlertResult{Subscribed: subscribed, AlertCount: count}, nil
}

func (r *EventAlbumRepo) ListUserPendingDropAlerts(ctx context.Context, userID uuid.UUID) ([]string, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT event_id::text
		FROM event_drop_alerts
		WHERE user_id = $1 AND notified_at IS NULL
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err == nil {
			out = append(out, id)
		}
	}
	return out, rows.Err()
}

// ClaimPendingDropAlertSubscribers atomically marks pending subscribers on an event as notified
// and returns them so NotificationService can dispatch real-time in-app + email drop alerts.
func (r *EventAlbumRepo) ClaimPendingDropAlertSubscribers(ctx context.Context, eventID uuid.UUID) ([]DropAlertSubscriber, error) {
	rows, err := r.pool.Query(ctx, `
		UPDATE event_drop_alerts
		SET notified_at = NOW()
		WHERE event_id = $1 AND notified_at IS NULL
		RETURNING user_id, email
	`, eventID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]DropAlertSubscriber, 0)
	for rows.Next() {
		var sub DropAlertSubscriber
		if err := rows.Scan(&sub.UserID, &sub.Email); err == nil {
			out = append(out, sub)
		}
	}
	return out, rows.Err()
}
