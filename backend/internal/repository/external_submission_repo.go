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
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type ExternalSubmissionRepo struct {
	pool *pgxpool.Pool
}

func NewExternalSubmissionRepo(pool *pgxpool.Pool) *ExternalSubmissionRepo {
	return &ExternalSubmissionRepo{pool: pool}
}

type CreateLinkInput struct {
	Slug           string
	IsRandomToken  bool
	Title          string
	Description    string
	CreatedBy      uuid.UUID
	RequireLogin   bool
	MaxPhotos      *int
	MaxPerUploader *int
	StartsAt       *time.Time
	ExpiresAt      *time.Time
	DefaultEventID *uuid.UUID
	DefaultAlbumID *uuid.UUID
	AINSFWMode     string
	IsActive       bool
}

type UpdateLinkInput struct {
	Title          *string
	Description    *string
	RequireLogin   *bool
	MaxPhotos      *int
	ClearMaxPhotos bool
	MaxPerUploader *int
	ClearMaxPerUp  bool
	StartsAt       *time.Time
	ClearStartsAt  bool
	ExpiresAt      *time.Time
	ClearExpiresAt bool
	DefaultEventID *uuid.UUID
	ClearDefEvent  bool
	DefaultAlbumID *uuid.UUID
	ClearDefAlbum  bool
	AINSFWMode     *string
	IsActive       *bool
}

func (r *ExternalSubmissionRepo) CreateLink(ctx context.Context, in CreateLinkInput) (*domain.ExternalUploadLink, error) {
	var id uuid.UUID
	err := r.pool.QueryRow(ctx, `
		INSERT INTO external_upload_links (
			slug, is_random_token, title, description, created_by, require_login,
			max_photos, max_per_uploader, starts_at, expires_at,
			default_event_id, default_album_id, ai_nsfw_mode, is_active
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
		RETURNING id`,
		in.Slug, in.IsRandomToken, in.Title, in.Description, in.CreatedBy, in.RequireLogin,
		in.MaxPhotos, in.MaxPerUploader, in.StartsAt, in.ExpiresAt,
		in.DefaultEventID, in.DefaultAlbumID, in.AINSFWMode, in.IsActive,
	).Scan(&id)
	if err != nil {
		return nil, err
	}
	return r.FindLinkByID(ctx, id)
}

func (r *ExternalSubmissionRepo) UpdateLink(ctx context.Context, id uuid.UUID, in UpdateLinkInput) (*domain.ExternalUploadLink, error) {
	sets := []string{"updated_at = NOW()"}
	args := []any{id}
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	if in.Title != nil {
		sets = append(sets, "title = "+addArg(*in.Title))
	}
	if in.Description != nil {
		sets = append(sets, "description = "+addArg(*in.Description))
	}
	if in.RequireLogin != nil {
		sets = append(sets, "require_login = "+addArg(*in.RequireLogin))
	}
	if in.ClearMaxPhotos {
		sets = append(sets, "max_photos = NULL")
	} else if in.MaxPhotos != nil {
		sets = append(sets, "max_photos = "+addArg(*in.MaxPhotos))
	}
	if in.ClearMaxPerUp {
		sets = append(sets, "max_per_uploader = NULL")
	} else if in.MaxPerUploader != nil {
		sets = append(sets, "max_per_uploader = "+addArg(*in.MaxPerUploader))
	}
	if in.ClearStartsAt {
		sets = append(sets, "starts_at = NULL")
	} else if in.StartsAt != nil {
		sets = append(sets, "starts_at = "+addArg(*in.StartsAt))
	}
	if in.ClearExpiresAt {
		sets = append(sets, "expires_at = NULL")
	} else if in.ExpiresAt != nil {
		sets = append(sets, "expires_at = "+addArg(*in.ExpiresAt))
	}
	if in.ClearDefEvent {
		sets = append(sets, "default_event_id = NULL", "default_album_id = NULL")
	} else if in.DefaultEventID != nil {
		sets = append(sets, "default_event_id = "+addArg(*in.DefaultEventID))
	}
	if in.ClearDefAlbum {
		sets = append(sets, "default_album_id = NULL")
	} else if in.DefaultAlbumID != nil {
		sets = append(sets, "default_album_id = "+addArg(*in.DefaultAlbumID))
	}
	if in.AINSFWMode != nil {
		sets = append(sets, "ai_nsfw_mode = "+addArg(*in.AINSFWMode))
	}
	if in.IsActive != nil {
		sets = append(sets, "is_active = "+addArg(*in.IsActive))
	}

	q := fmt.Sprintf("UPDATE external_upload_links SET %s WHERE id = $1", strings.Join(sets, ", "))
	tag, err := r.pool.Exec(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() < 1 {
		return nil, domain.ErrNotFound
	}
	return r.FindLinkByID(ctx, id)
}

func (r *ExternalSubmissionRepo) DeleteLink(ctx context.Context, id uuid.UUID) ([]struct{ StagingRel, ThumbRel string }, error) {
	rows, err := r.pool.Query(ctx, `SELECT staging_rel_path, thumb_rel_path FROM external_submissions WHERE link_id = $1`, id)
	if err != nil {
		return nil, err
	}
	var files []struct{ StagingRel, ThumbRel string }
	for rows.Next() {
		var f struct{ StagingRel, ThumbRel string }
		if err := rows.Scan(&f.StagingRel, &f.ThumbRel); err == nil {
			files = append(files, f)
		}
	}
	rows.Close()

	tag, err := r.pool.Exec(ctx, `DELETE FROM external_upload_links WHERE id = $1`, id)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() < 1 {
		return nil, domain.ErrNotFound
	}
	return files, nil
}

const linkSelectCols = `
	l.id, l.slug, l.is_random_token, l.title, l.description,
	l.created_by, COALESCE(u.display_name, ''),
	l.require_login, l.max_photos, l.max_per_uploader, l.uploaded_count,
	(SELECT COUNT(*)::int FROM external_submissions s WHERE s.link_id = l.id AND s.status = 'pending') AS pending_count,
	(SELECT COUNT(*)::int FROM external_submissions s WHERE s.link_id = l.id AND s.status = 'approved') AS approved_count,
	(SELECT COUNT(*)::int FROM external_submissions s WHERE s.link_id = l.id AND s.status = 'rejected') AS rejected_count,
	(SELECT COUNT(*)::int FROM external_submissions s WHERE s.link_id = l.id AND s.status = 'pending' AND s.nsfw_status IN ('warning', 'nsfw')) AS flagged_count,
	l.starts_at, l.expires_at,
	l.default_event_id, COALESCE(e.title, ''),
	l.default_album_id, COALESCE(a.title, ''),
	l.ai_nsfw_mode, l.is_active, l.created_at, l.updated_at
FROM external_upload_links l
LEFT JOIN users u ON u.id = l.created_by
LEFT JOIN events e ON e.id = l.default_event_id
LEFT JOIN albums a ON a.id = l.default_album_id`

func scanLink(row pgx.Row) (*domain.ExternalUploadLink, error) {
	var l domain.ExternalUploadLink
	err := row.Scan(
		&l.ID, &l.Slug, &l.IsRandomToken, &l.Title, &l.Description,
		&l.CreatedBy, &l.CreatedByName,
		&l.RequireLogin, &l.MaxPhotos, &l.MaxPerUploader, &l.UploadedCount,
		&l.PendingCount, &l.ApprovedCount, &l.RejectedCount, &l.FlaggedCount,
		&l.StartsAt, &l.ExpiresAt,
		&l.DefaultEventID, &l.DefaultEventTitle,
		&l.DefaultAlbumID, &l.DefaultAlbumTitle,
		&l.AINSFWMode, &l.IsActive, &l.CreatedAt, &l.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &l, nil
}

func (r *ExternalSubmissionRepo) FindLinkByID(ctx context.Context, id uuid.UUID) (*domain.ExternalUploadLink, error) {
	l, err := scanLink(r.pool.QueryRow(ctx, `SELECT `+linkSelectCols+` WHERE l.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return l, err
}

func (r *ExternalSubmissionRepo) FindLinkBySlug(ctx context.Context, slug string) (*domain.ExternalUploadLink, error) {
	l, err := scanLink(r.pool.QueryRow(ctx, `SELECT `+linkSelectCols+` WHERE LOWER(l.slug) = LOWER($1)`, strings.TrimSpace(slug)))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return l, err
}

func (r *ExternalSubmissionRepo) ListLinks(ctx context.Context) ([]domain.ExternalUploadLink, error) {
	rows, err := r.pool.Query(ctx, `SELECT `+linkSelectCols+` ORDER BY l.is_active DESC, l.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.ExternalUploadLink, 0)
	for rows.Next() {
		l, err := scanLink(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *l)
	}
	return out, rows.Err()
}

func (r *ExternalSubmissionRepo) CountUploaderSubmissions(ctx context.Context, linkID uuid.UUID, fingerprint string) (int, error) {
	if fingerprint == "" {
		return 0, nil
	}
	var cnt int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*)::int
		FROM external_submissions
		WHERE link_id = $1 AND uploader_fingerprint = $2`,
		linkID, fingerprint,
	).Scan(&cnt)
	return cnt, err
}

func (r *ExternalSubmissionRepo) ExistsDuplicateInLink(ctx context.Context, linkID uuid.UUID, fileDigest []byte) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM external_submissions
			WHERE link_id = $1 AND file_hash = $2 AND status IN ('pending', 'approved')
		)`, linkID, fileDigest,
	).Scan(&exists)
	return exists, err
}

type CreateSubmissionInput struct {
	ID                   uuid.UUID
	LinkID               uuid.UUID
	ContributorUserID    *uuid.UUID
	ContributorName      string
	ContributorInstagram string
	ShowCreditPublic     bool
	Note                 string
	OriginalFilename     string
	StagingRelPath       string
	ThumbRelPath         string
	MimeType             string
	FileSize             int64
	FileHash             []byte
	Width                int
	Height               int
	NSFWStatus           domain.NSFWStatus
	NSFWScore            float32
	NSFWLabels           []string
	AISuggestedCategory  string
	AITags               []domain.VisionTag
	AISceneSummary       string
	Status               domain.SubmissionStatus
	RejectReason         string
	UploaderFingerprint  string
	IPAddress            string
}

// CreateSubmissionAtomic locks the parent link row, validates quota/limits atomically, inserts the submission,
// and increments uploaded_count in a single transaction so concurrent bursts can never bypass limits.
func (r *ExternalSubmissionRepo) CreateSubmissionAtomic(ctx context.Context, in CreateSubmissionInput) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var isActive bool
	var maxPhotos *int
	var maxPerUploader *int
	var uploadedCount int
	var startsAt, expiresAt *time.Time
	err = tx.QueryRow(ctx, `
		SELECT is_active, max_photos, max_per_uploader, uploaded_count, starts_at, expires_at
		FROM external_upload_links
		WHERE id = $1
		FOR UPDATE`, in.LinkID,
	).Scan(&isActive, &maxPhotos, &maxPerUploader, &uploadedCount, &startsAt, &expiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound
	}
	if err != nil {
		return err
	}

	now := time.Now().UTC()
	if !isActive {
		return domain.NewError(http.StatusForbidden, "LINK_INACTIVE", "ลิงก์รับรูปภาพนี้ถูกปิดการใช้งานแล้ว", nil)
	}
	if startsAt != nil && now.Before(*startsAt) {
		return domain.NewError(http.StatusForbidden, "LINK_NOT_STARTED", "ยังไม่ถึงช่วงเวลาเปิดรับรูปภาพของลิงก์นี้", nil)
	}
	if expiresAt != nil && now.After(*expiresAt) {
		return domain.NewError(http.StatusForbidden, "LINK_EXPIRED", "หมดช่วงเวลารับรูปภาพของลิงก์นี้แล้ว", nil)
	}
	if maxPhotos != nil && uploadedCount >= *maxPhotos {
		return domain.NewError(http.StatusConflict, "LINK_QUOTA_FULL", "ลิงก์นี้รับรูปภาพครบตามจำนวนที่กำหนดแล้ว", nil)
	}
	if maxPerUploader != nil && in.UploaderFingerprint != "" {
		var userCnt int
		if err := tx.QueryRow(ctx, `
			SELECT COUNT(*)::int FROM external_submissions
			WHERE link_id = $1 AND uploader_fingerprint = $2`,
			in.LinkID, in.UploaderFingerprint,
		).Scan(&userCnt); err != nil {
			return err
		}
		if userCnt >= *maxPerUploader {
			return domain.NewError(http.StatusTooManyRequests, "UPLOADER_QUOTA_FULL", fmt.Sprintf("คุณส่งรูปครบตามสิทธิ์สูงสุด (%d รูปต่อคน) สำหรับลิงก์นี้แล้ว", *maxPerUploader), nil)
		}
	}

	labelsJSON, _ := json.Marshal(in.NSFWLabels)
	if len(in.NSFWLabels) == 0 {
		labelsJSON = []byte("[]")
	}
	tagsJSON, _ := json.Marshal(in.AITags)
	if len(in.AITags) == 0 {
		tagsJSON = []byte("[]")
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO external_submissions (
			id, link_id, contributor_user_id, contributor_name, contributor_instagram,
			show_credit_public, note, original_filename, staging_rel_path, thumb_rel_path,
			mime_type, file_size, file_hash, width, height,
			nsfw_status, nsfw_score, nsfw_labels, ai_suggested_category, ai_tags, ai_scene_summary,
			status, reject_reason, uploader_fingerprint, ip_address
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10,
			$11, $12, $13, $14, $15,
			$16, $17, $18::jsonb, $19, $20::jsonb, $21,
			$22, $23, $24, $25
		)`,
		in.ID, in.LinkID, in.ContributorUserID, in.ContributorName, in.ContributorInstagram,
		in.ShowCreditPublic, in.Note, in.OriginalFilename, in.StagingRelPath, in.ThumbRelPath,
		in.MimeType, in.FileSize, in.FileHash, in.Width, in.Height,
		in.NSFWStatus, in.NSFWScore, string(labelsJSON), in.AISuggestedCategory, string(tagsJSON), in.AISceneSummary,
		in.Status, in.RejectReason, in.UploaderFingerprint, in.IPAddress,
	); err != nil {
		return err
	}

	if in.Status != domain.SubmissionRejected {
		if _, err := tx.Exec(ctx, `
			UPDATE external_upload_links
			SET uploaded_count = uploaded_count + 1, updated_at = NOW()
			WHERE id = $1`, in.LinkID); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

func (r *ExternalSubmissionRepo) UpdateModerationResult(
	ctx context.Context,
	id uuid.UUID,
	width, height int,
	thumbRel string,
	nsfwStatus domain.NSFWStatus,
	nsfwScore float32,
	nsfwLabels []string,
	aiCat string,
	aiTags []domain.VisionTag,
	aiSummary string,
) error {
	labelsJSON, _ := json.Marshal(nsfwLabels)
	if len(nsfwLabels) == 0 {
		labelsJSON = []byte("[]")
	}
	tagsJSON, _ := json.Marshal(aiTags)
	if len(aiTags) == 0 {
		tagsJSON = []byte("[]")
	}
	_, err := r.pool.Exec(ctx, `
		UPDATE external_submissions SET
			width = CASE WHEN $2 > 0 THEN $2 ELSE width END,
			height = CASE WHEN $3 > 0 THEN $3 ELSE height END,
			thumb_rel_path = CASE WHEN $4 <> '' THEN $4 ELSE thumb_rel_path END,
			nsfw_status = $5,
			nsfw_score = $6,
			nsfw_labels = $7::jsonb,
			ai_suggested_category = $8,
			ai_tags = $9::jsonb,
			ai_scene_summary = $10
		WHERE id = $1`,
		id, width, height, thumbRel, nsfwStatus, nsfwScore, string(labelsJSON), aiCat, string(tagsJSON), aiSummary,
	)
	return err
}

const subSelectCols = `
	s.id, s.link_id, COALESCE(l.slug, ''), COALESCE(l.title, ''),
	s.contributor_user_id, COALESCE(cu.email, ''),
	s.contributor_name, s.contributor_instagram, s.show_credit_public, s.note,
	s.original_filename, s.staging_rel_path, s.thumb_rel_path,
	s.mime_type, s.file_size, s.width, s.height,
	s.nsfw_status, s.nsfw_score, s.nsfw_labels,
	s.ai_suggested_category, s.ai_tags, s.ai_scene_summary,
	s.status, s.reviewed_by, COALESCE(ru.display_name, ''), s.reviewed_at, s.reject_reason,
	s.promoted_photo_id, COALESCE(p.short_code, ''), s.promoted_event_id, s.promoted_album_id,
	l.default_event_id, l.default_album_id, s.created_at
FROM external_submissions s
LEFT JOIN external_upload_links l ON l.id = s.link_id
LEFT JOIN users cu ON cu.id = s.contributor_user_id
LEFT JOIN users ru ON ru.id = s.reviewed_by
LEFT JOIN photos p ON p.id = s.promoted_photo_id`

func scanSubmission(row pgx.Row) (*domain.ExternalSubmission, error) {
	var s domain.ExternalSubmission
	var labelsRaw, tagsRaw []byte
	err := row.Scan(
		&s.ID, &s.LinkID, &s.LinkSlug, &s.LinkTitle,
		&s.ContributorUserID, &s.ContributorEmail,
		&s.ContributorName, &s.ContributorInstagram, &s.ShowCreditPublic, &s.Note,
		&s.OriginalFilename, &s.StagingRelPath, &s.ThumbRelPath,
		&s.MimeType, &s.FileSize, &s.Width, &s.Height,
		&s.NSFWStatus, &s.NSFWScore, &labelsRaw,
		&s.AISuggestedCategory, &tagsRaw, &s.AISceneSummary,
		&s.Status, &s.ReviewedBy, &s.ReviewedByName, &s.ReviewedAt, &s.RejectReason,
		&s.PromotedPhotoID, &s.PromotedShortCode, &s.PromotedEventID, &s.PromotedAlbumID,
		&s.DefaultEventID, &s.DefaultAlbumID, &s.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	s.NSFWLabels = []string{}
	if len(labelsRaw) > 0 {
		_ = json.Unmarshal(labelsRaw, &s.NSFWLabels)
	}
	s.AITags = []domain.VisionTag{}
	if len(tagsRaw) > 0 {
		_ = json.Unmarshal(tagsRaw, &s.AITags)
	}
	s.PreviewURL = fmt.Sprintf("/api/v1/admin/submissions/%s/media?kind=thumb", s.ID.String())
	s.OriginalURL = fmt.Sprintf("/api/v1/admin/submissions/%s/media?kind=original", s.ID.String())
	return &s, nil
}

func (r *ExternalSubmissionRepo) FindSubmissionByID(ctx context.Context, id uuid.UUID) (*domain.ExternalSubmission, error) {
	s, err := scanSubmission(r.pool.QueryRow(ctx, `SELECT `+subSelectCols+` WHERE s.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return s, err
}

type ListSubmissionsFilter struct {
	LinkID     *uuid.UUID
	Status     string
	NSFWStatus string
	Limit      int
	Offset     int
}

func (r *ExternalSubmissionRepo) ListSubmissions(ctx context.Context, f ListSubmissionsFilter) ([]domain.ExternalSubmission, int64, error) {
	limit := f.Limit
	if limit < 1 || limit > 120 {
		limit = 60
	}
	offset := f.Offset
	if offset < 0 {
		offset = 0
	}

	conds := []string{"1=1"}
	args := make([]any, 0, 5)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	if f.LinkID != nil {
		conds = append(conds, "s.link_id = "+addArg(*f.LinkID))
	}
	if f.Status != "" && f.Status != "all" {
		conds = append(conds, "s.status = "+addArg(f.Status))
	}
	if f.NSFWStatus != "" && f.NSFWStatus != "all" {
		if f.NSFWStatus == "flagged" {
			conds = append(conds, "s.nsfw_status IN ('warning', 'nsfw')")
		} else {
			conds = append(conds, "s.nsfw_status = "+addArg(f.NSFWStatus))
		}
	}

	whereSQL := strings.Join(conds, " AND ")

	var total int64
	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM external_submissions s WHERE `+whereSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	limArg := addArg(limit)
	offArg := addArg(offset)
	q := fmt.Sprintf(`SELECT %s WHERE %s ORDER BY s.created_at DESC LIMIT %s OFFSET %s`, subSelectCols, whereSQL, limArg, offArg)
	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]domain.ExternalSubmission, 0, limit)
	for rows.Next() {
		s, err := scanSubmission(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, *s)
	}
	return out, total, rows.Err()
}

func (r *ExternalSubmissionRepo) GetStats(ctx context.Context) (*domain.ExternalSubmissionStats, error) {
	var st domain.ExternalSubmissionStats
	err := r.pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM external_upload_links),
			(SELECT COUNT(*) FROM external_upload_links WHERE is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW())),
			COUNT(*) FILTER (WHERE status = 'pending'),
			COUNT(*) FILTER (WHERE status = 'pending' AND nsfw_status IN ('warning', 'nsfw')),
			COUNT(*) FILTER (WHERE status = 'approved'),
			COUNT(*) FILTER (WHERE status = 'rejected')
		FROM external_submissions`,
	).Scan(&st.TotalLinks, &st.ActiveLinks, &st.PendingCount, &st.FlaggedPendingCount, &st.ApprovedCount, &st.RejectedCount)
	if err != nil {
		return nil, err
	}
	return &st, nil
}

func (r *ExternalSubmissionRepo) MarkApproved(ctx context.Context, subID, reviewerID, photoID, eventID, albumID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE external_submissions
		SET status = 'approved',
		    reviewed_by = $2,
		    reviewed_at = NOW(),
		    promoted_photo_id = $3,
		    promoted_event_id = $4,
		    promoted_album_id = $5,
		    staging_rel_path = '',
		    thumb_rel_path = ''
		WHERE id = $1 AND status = 'pending'`,
		subID, reviewerID, photoID, eventID, albumID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.NewError(http.StatusConflict, "SUBMISSION_ALREADY_REVIEWED", "รายการนี้ได้รับการตรวจสอบไปแล้ว", nil)
	}
	return nil
}

func (r *ExternalSubmissionRepo) MarkRejected(ctx context.Context, subID, reviewerID uuid.UUID, reason string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE external_submissions
		SET status = 'rejected',
		    reviewed_by = $2,
		    reviewed_at = NOW(),
		    reject_reason = $3,
		    staging_rel_path = '',
		    thumb_rel_path = ''
		WHERE id = $1 AND status = 'pending'`,
		subID, reviewerID, reason,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() < 1 {
		return domain.NewError(http.StatusConflict, "SUBMISSION_ALREADY_REVIEWED", "รายการนี้ได้รับการตรวจสอบไปแล้ว", nil)
	}
	return nil
}

// FindOrCreateAlbumBySlug finds an existing album under eventID by slug or creates a new published album for AI auto-categorization.
func (r *ExternalSubmissionRepo) FindOrCreateAlbumBySlug(ctx context.Context, eventID uuid.UUID, slug, title, description string) (uuid.UUID, error) {
	var albumID uuid.UUID
	err := r.pool.QueryRow(ctx, `
		SELECT id FROM albums WHERE event_id = $1 AND LOWER(slug) = LOWER($2) LIMIT 1`,
		eventID, slug,
	).Scan(&albumID)
	if err == nil {
		return albumID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, err
	}

	err = r.pool.QueryRow(ctx, `
		INSERT INTO albums (event_id, slug, title, description, sort_order, priority, is_published)
		VALUES ($1, $2, $3, $4, 50, 0, TRUE)
		ON CONFLICT (event_id, slug) DO UPDATE SET updated_at = NOW()
		RETURNING id`,
		eventID, slug, title, description,
	).Scan(&albumID)
	return albumID, err
}
