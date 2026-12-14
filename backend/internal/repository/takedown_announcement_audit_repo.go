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
	"encoding/json"
	"errors"
	"net/netip"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type TakedownRepo struct {
	pool *pgxpool.Pool
}

func NewTakedownRepo(pool *pgxpool.Pool) *TakedownRepo {
	return &TakedownRepo{pool: pool}
}

func (r *TakedownRepo) Create(ctx context.Context, photoID, reporterUserID uuid.UUID, reporterEmail, category, detail string) (*domain.TakedownReport, error) {
	// Prevent duplicate open takedown spam by the same reporter on the same photo
	var existingID uuid.UUID
	dupErr := r.pool.QueryRow(ctx, `
		SELECT id FROM takedown_reports
		WHERE photo_id = $1 AND reporter_user_id = $2 AND status = 'open'
		LIMIT 1
	`, photoID, reporterUserID).Scan(&existingID)
	if dupErr == nil {
		return nil, domain.NewError(409, "TAKEDOWN_ALREADY_OPEN", "คุณได้ส่งคำร้องขอลบรูปภาพนี้ไว้แล้ว และกำลังอยู่ระหว่างการตรวจสอบโดยแอดมิน", nil)
	}
	if !errors.Is(dupErr, pgx.ErrNoRows) {
		return nil, dupErr
	}

	const q = `
		INSERT INTO takedown_reports (photo_id, reporter_user_id, reporter_email, reason_category, reason_detail, status)
		VALUES ($1, $2, $3, $4, $5, 'open')
		RETURNING id, photo_id, reporter_user_id, reporter_email, reason_category, reason_detail, status, reviewed_by, review_note, created_at, resolved_at`
	var tr domain.TakedownReport
	err := r.pool.QueryRow(ctx, q, photoID, reporterUserID, reporterEmail, category, detail).Scan(
		&tr.ID, &tr.PhotoID, &tr.ReporterUserID, &tr.ReporterEmail,
		&tr.ReasonCategory, &tr.ReasonDetail, &tr.Status,
		&tr.ReviewedBy, &tr.ReviewNote, &tr.CreatedAt, &tr.ResolvedAt,
	)
	if err != nil {
		return nil, err
	}
	return &tr, nil
}

func (r *TakedownRepo) FindByID(ctx context.Context, id uuid.UUID, imgBaseURL string) (*domain.TakedownReport, error) {
	const q = `
		SELECT t.id, t.photo_id, p.short_code, p.thumb_path, e.title, a.title,
		       t.reporter_user_id, t.reporter_email, t.reason_category, t.reason_detail,
		       t.status, t.reviewed_by, COALESCE(rev.email, ''), t.review_note, t.created_at, t.resolved_at
		FROM takedown_reports t
		JOIN photos p ON p.id = t.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		LEFT JOIN users rev ON rev.id = t.reviewed_by
		WHERE t.id = $1`
	var tr domain.TakedownReport
	var thumbRel string
	err := r.pool.QueryRow(ctx, q, id).Scan(
		&tr.ID, &tr.PhotoID, &tr.PhotoShortCode, &thumbRel, &tr.EventTitle, &tr.AlbumTitle,
		&tr.ReporterUserID, &tr.ReporterEmail, &tr.ReasonCategory, &tr.ReasonDetail,
		&tr.Status, &tr.ReviewedBy, &tr.ReviewerEmail, &tr.ReviewNote, &tr.CreatedAt, &tr.ResolvedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if thumbRel != "" {
		tr.PhotoThumbURL = imgBaseURL + "/thumb/" + thumbRel
	}
	return &tr, nil
}

func (r *TakedownRepo) ListByReporter(ctx context.Context, reporterUserID uuid.UUID) ([]domain.TakedownReport, error) {
	const q = `
		SELECT t.id, t.photo_id, p.short_code, e.title, a.title,
		       t.reporter_user_id, t.reporter_email, t.reason_category, t.reason_detail,
		       t.status, t.reviewed_by, t.review_note, t.created_at, t.resolved_at
		FROM takedown_reports t
		JOIN photos p ON p.id = t.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		WHERE t.reporter_user_id = $1
		ORDER BY t.created_at DESC`
	rows, err := r.pool.Query(ctx, q, reporterUserID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.TakedownReport, 0)
	for rows.Next() {
		var tr domain.TakedownReport
		if err := rows.Scan(
			&tr.ID, &tr.PhotoID, &tr.PhotoShortCode, &tr.EventTitle, &tr.AlbumTitle,
			&tr.ReporterUserID, &tr.ReporterEmail, &tr.ReasonCategory, &tr.ReasonDetail,
			&tr.Status, &tr.ReviewedBy, &tr.ReviewNote, &tr.CreatedAt, &tr.ResolvedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, tr)
	}
	return out, rows.Err()
}

func (r *TakedownRepo) ListAdmin(ctx context.Context, statusFilter string, imgBaseURL string) ([]domain.TakedownReport, error) {
	const q = `
		SELECT t.id, t.photo_id, p.short_code, p.thumb_path, e.title, a.title,
		       t.reporter_user_id, t.reporter_email, t.reason_category, t.reason_detail,
		       t.status, t.reviewed_by, COALESCE(rev.email, ''), t.review_note, t.created_at, t.resolved_at
		FROM takedown_reports t
		JOIN photos p ON p.id = t.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		LEFT JOIN users rev ON rev.id = t.reviewed_by
		WHERE ($1 = '' OR t.status::text = $1)
		ORDER BY CASE WHEN t.status = 'open' THEN 0 ELSE 1 END, t.created_at ASC`
	rows, err := r.pool.Query(ctx, q, statusFilter)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.TakedownReport, 0)
	for rows.Next() {
		var tr domain.TakedownReport
		var thumbRel string
		if err := rows.Scan(
			&tr.ID, &tr.PhotoID, &tr.PhotoShortCode, &thumbRel, &tr.EventTitle, &tr.AlbumTitle,
			&tr.ReporterUserID, &tr.ReporterEmail, &tr.ReasonCategory, &tr.ReasonDetail,
			&tr.Status, &tr.ReviewedBy, &tr.ReviewerEmail, &tr.ReviewNote, &tr.CreatedAt, &tr.ResolvedAt,
		); err != nil {
			return nil, err
		}
		if thumbRel != "" {
			tr.PhotoThumbURL = imgBaseURL + "/thumb/" + thumbRel
		}
		out = append(out, tr)
	}
	return out, rows.Err()
}

func (r *TakedownRepo) ApproveAndHidePhoto(ctx context.Context, reportID, reviewerID uuid.UUID, reviewNote string) (uuid.UUID, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var photoID uuid.UUID
	err = tx.QueryRow(ctx, `
		UPDATE takedown_reports
		SET status = 'approved', reviewed_by = $2, review_note = $3, resolved_at = NOW()
		WHERE id = $1 AND status = 'open'
		RETURNING photo_id`, reportID, reviewerID, reviewNote).Scan(&photoID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, domain.ErrNotFound
	}
	if err != nil {
		return uuid.Nil, err
	}

	if _, err := tx.Exec(ctx, `UPDATE photos SET visibility = 'hidden', face_indexed_at = NULL, face_count = 0, updated_at = NOW() WHERE id = $1`, photoID); err != nil {
		return uuid.Nil, err
	}
	// Delete biometric face vectors of PDPA-hidden photo immediately
	if _, err := tx.Exec(ctx, `DELETE FROM photo_faces WHERE photo_id = $1`, photoID); err != nil {
		return uuid.Nil, err
	}
	// Resolve any other open reports for the same photo atomically
	if _, err := tx.Exec(ctx, `
		UPDATE takedown_reports
		SET status = 'approved', reviewed_by = $2, review_note = COALESCE(NULLIF(review_note, ''), $3), resolved_at = NOW()
		WHERE photo_id = $1 AND status = 'open'
	`, photoID, reviewerID, reviewNote); err != nil {
		return uuid.Nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return uuid.Nil, err
	}
	return photoID, nil
}

func (r *TakedownRepo) Reject(ctx context.Context, reportID, reviewerID uuid.UUID, reviewNote string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE takedown_reports
		SET status = 'rejected', reviewed_by = $2, review_note = $3, resolved_at = NOW()
		WHERE id = $1 AND status = 'open'`, reportID, reviewerID, reviewNote)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *TakedownRepo) CountOpen(ctx context.Context) (int64, error) {
	var cnt int64
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM takedown_reports WHERE status = 'open'`).Scan(&cnt)
	return cnt, err
}

// --- Announcements ---

type AnnouncementRepo struct {
	pool *pgxpool.Pool
}

func NewAnnouncementRepo(pool *pgxpool.Pool) *AnnouncementRepo {
	return &AnnouncementRepo{pool: pool}
}

func (r *AnnouncementRepo) ListActive(ctx context.Context) ([]domain.Announcement, error) {
	const q = `
		SELECT id, title, content, level, is_pinned, starts_at, expires_at, created_by, created_at, updated_at
		FROM announcements
		WHERE starts_at <= NOW() AND (expires_at IS NULL OR expires_at > NOW())
		ORDER BY is_pinned DESC, starts_at DESC`
	return r.queryAnnouncements(ctx, q)
}

func (r *AnnouncementRepo) ListAll(ctx context.Context) ([]domain.Announcement, error) {
	const q = `
		SELECT id, title, content, level, is_pinned, starts_at, expires_at, created_by, created_at, updated_at
		FROM announcements
		ORDER BY is_pinned DESC, created_at DESC`
	return r.queryAnnouncements(ctx, q)
}

func (r *AnnouncementRepo) queryAnnouncements(ctx context.Context, q string) ([]domain.Announcement, error) {
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.Announcement, 0)
	for rows.Next() {
		var a domain.Announcement
		if err := rows.Scan(&a.ID, &a.Title, &a.Content, &a.Level, &a.IsPinned, &a.StartsAt, &a.ExpiresAt, &a.CreatedBy, &a.CreatedAt, &a.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (r *AnnouncementRepo) Create(ctx context.Context, title, content string, level domain.AnnouncementLevel, isPinned bool, startsAt time.Time, expiresAt *time.Time, createdBy uuid.UUID) (*domain.Announcement, error) {
	const q = `
		INSERT INTO announcements (title, content, level, is_pinned, starts_at, expires_at, created_by)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, title, content, level, is_pinned, starts_at, expires_at, created_by, created_at, updated_at`
	var a domain.Announcement
	err := r.pool.QueryRow(ctx, q, title, content, level, isPinned, startsAt, expiresAt, createdBy).Scan(
		&a.ID, &a.Title, &a.Content, &a.Level, &a.IsPinned, &a.StartsAt, &a.ExpiresAt, &a.CreatedBy, &a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (r *AnnouncementRepo) Update(ctx context.Context, id uuid.UUID, title, content *string, level *domain.AnnouncementLevel, isPinned *bool, startsAt, expiresAt *time.Time, clearExpiry bool) (*domain.Announcement, error) {
	const q = `
		UPDATE announcements SET
			title = COALESCE($2, title),
			content = COALESCE($3, content),
			level = COALESCE($4, level),
			is_pinned = COALESCE($5, is_pinned),
			starts_at = COALESCE($6, starts_at),
			expires_at = CASE WHEN $8 THEN NULL ELSE COALESCE($7, expires_at) END,
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, title, content, level, is_pinned, starts_at, expires_at, created_by, created_at, updated_at`
	var a domain.Announcement
	err := r.pool.QueryRow(ctx, q, id, title, content, level, isPinned, startsAt, expiresAt, clearExpiry).Scan(
		&a.ID, &a.Title, &a.Content, &a.Level, &a.IsPinned, &a.StartsAt, &a.ExpiresAt, &a.CreatedBy, &a.CreatedAt, &a.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (r *AnnouncementRepo) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM announcements WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.ErrNotFound
	}
	return nil
}

// --- Audit Logs ---

type AuditRepo struct {
	pool *pgxpool.Pool
}

func NewAuditRepo(pool *pgxpool.Pool) *AuditRepo {
	return &AuditRepo{pool: pool}
}

func (r *AuditRepo) Insert(ctx context.Context, actorID *uuid.UUID, actorEmail, action, targetType, targetID string, metadata map[string]any, ip, reqID string) error {
	metaBytes := []byte("{}")
	if metadata != nil {
		if b, err := json.Marshal(metadata); err == nil {
			metaBytes = b
		}
	}
	var ipParam any
	if addr, err := netip.ParseAddr(ip); err == nil {
		ipParam = addr
	}
	const q = `
		INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, metadata, ip_address, request_id)
		VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`
	_, err := r.pool.Exec(ctx, q, actorID, actorEmail, action, targetType, targetID, metaBytes, ipParam, reqID)
	return err
}

func (r *AuditRepo) List(ctx context.Context, actionFilter, targetType string, limit int) ([]domain.AuditLog, error) {
	if limit < 1 || limit > 200 {
		limit = 100
	}
	const q = `
		SELECT id, actor_id, actor_email, action, target_type, target_id, metadata,
		       COALESCE(host(ip_address), ''), request_id, created_at
		FROM audit_logs
		WHERE ($1 = '' OR action = $1)
		  AND ($2 = '' OR target_type = $2)
		ORDER BY created_at DESC
		LIMIT $3`
	rows, err := r.pool.Query(ctx, q, actionFilter, targetType, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.AuditLog, 0)
	for rows.Next() {
		var al domain.AuditLog
		if err := rows.Scan(&al.ID, &al.ActorID, &al.ActorEmail, &al.Action, &al.TargetType, &al.TargetID, &al.Metadata, &al.IPAddress, &al.RequestID, &al.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, al)
	}
	return out, rows.Err()
}
