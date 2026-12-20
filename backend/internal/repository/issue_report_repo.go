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
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type IssueReportRepo struct {
	pool *pgxpool.Pool
}

func NewIssueReportRepo(pool *pgxpool.Pool) *IssueReportRepo {
	return &IssueReportRepo{pool: pool}
}

type CreateIssueReportInput struct {
	ID                uuid.UUID
	TicketCode        string
	TrackingTokenHash string
	Source            domain.IssueReportSource
	Urgency           domain.IssueReportUrgency
	Category          string
	Title             string
	Description       string
	TechnicalDetails  string
	AttachmentNote    string
	PageURL           string
	ErrorFingerprint  string
	ErrorStack        string
	ReporterUserID    *uuid.UUID
	ReporterName      string
	ReporterEmail     string
	ReporterIP        string
	UserAgent         string
}

type IssueReportTrackingRecord struct {
	TrackingTokenHash string
	View              domain.IssueReportTrackingView
}

type CreateAttachmentInput struct {
	ID        uuid.UUID
	ReportID  uuid.UUID
	MediaType string
	Filename  string
	MimeType  string
	SizeBytes int64
	RelPath   string
}

func (r *IssueReportRepo) Create(ctx context.Context, in CreateIssueReportInput, atts []CreateAttachmentInput) (*domain.IssueReport, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const qRep = `
		INSERT INTO issue_reports (
			id, ticket_code, tracking_token_hash, source, urgency, category, title, description, technical_details, attachment_note,
			page_url, error_fingerprint, error_stack, status,
			reporter_user_id, reporter_name, reporter_email, reporter_ip, user_agent
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'open', $14, $15, $16, $17, $18)
		RETURNING id, ticket_code, source, urgency, category, title, description, technical_details, attachment_note,
		          page_url, error_fingerprint, error_stack, status,
		          reporter_user_id, reporter_name, reporter_email, reporter_ip, user_agent,
		          admin_note, resolved_by, resolved_at, occurrence_count, last_occurred_at, created_at, updated_at`

	var rep domain.IssueReport
	if err := tx.QueryRow(ctx, qRep,
		in.ID, in.TicketCode, in.TrackingTokenHash, string(in.Source), string(in.Urgency), in.Category,
		in.Title, in.Description, in.TechnicalDetails, in.AttachmentNote,
		in.PageURL, in.ErrorFingerprint, in.ErrorStack,
		in.ReporterUserID, in.ReporterName, in.ReporterEmail, in.ReporterIP, in.UserAgent,
	).Scan(
		&rep.ID, &rep.TicketCode, &rep.Source, &rep.Urgency, &rep.Category,
		&rep.Title, &rep.Description, &rep.TechnicalDetails, &rep.AttachmentNote,
		&rep.PageURL, &rep.ErrorFingerprint, &rep.ErrorStack, &rep.Status,
		&rep.ReporterUserID, &rep.ReporterName, &rep.ReporterEmail, &rep.ReporterIP, &rep.UserAgent,
		&rep.AdminNote, &rep.ResolvedBy, &rep.ResolvedAt, &rep.OccurrenceCount, &rep.LastOccurredAt, &rep.CreatedAt, &rep.UpdatedAt,
	); err != nil {
		return nil, err
	}

	rep.Attachments = make([]domain.IssueReportAttachment, 0, len(atts))
	const qAtt = `
		INSERT INTO issue_report_attachments (id, report_id, media_type, filename, mime_type, size_bytes, rel_path)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING created_at`
	for _, a := range atts {
		var created time.Time
		if err := tx.QueryRow(ctx, qAtt, a.ID, rep.ID, a.MediaType, a.Filename, a.MimeType, a.SizeBytes, a.RelPath).Scan(&created); err != nil {
			return nil, err
		}
		rep.Attachments = append(rep.Attachments, domain.IssueReportAttachment{
			ID:        a.ID,
			ReportID:  rep.ID,
			MediaType: a.MediaType,
			Filename:  a.Filename,
			MimeType:  a.MimeType,
			SizeBytes: a.SizeBytes,
			RelPath:   a.RelPath,
			MediaURL:  fmt.Sprintf("/api/v1/admin/reports/%s/attachments/%s", rep.ID.String(), a.ID.String()),
			CreatedAt: created,
		})
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &rep, nil
}

// IncrementRecentAutoByFingerprint checks if an open/investigating auto report with the same fingerprint
// occurred within the last 60 minutes; if found, increments occurrence_count and returns it.
func (r *IssueReportRepo) IncrementRecentAutoByFingerprint(ctx context.Context, fingerprint string) (*domain.IssueReport, error) {
	if strings.TrimSpace(fingerprint) == "" {
		return nil, nil
	}
	const q = `
		UPDATE issue_reports
		SET occurrence_count = occurrence_count + 1,
		    last_occurred_at = NOW(),
		    updated_at = NOW()
		WHERE id = (
			SELECT id FROM issue_reports
			WHERE source = 'auto'
			  AND error_fingerprint = $1
			  AND status IN ('open', 'investigating')
			  AND last_occurred_at >= NOW() - INTERVAL '60 minutes'
			ORDER BY last_occurred_at DESC
			LIMIT 1
		)
		RETURNING id, ticket_code, source, urgency, category, title, description, technical_details, attachment_note,
		          page_url, error_fingerprint, error_stack, status,
		          reporter_user_id, reporter_name, reporter_email, reporter_ip, user_agent,
		          admin_note, resolved_by, resolved_at, occurrence_count, last_occurred_at, created_at, updated_at`

	var rep domain.IssueReport
	err := r.pool.QueryRow(ctx, q, fingerprint).Scan(
		&rep.ID, &rep.TicketCode, &rep.Source, &rep.Urgency, &rep.Category,
		&rep.Title, &rep.Description, &rep.TechnicalDetails, &rep.AttachmentNote,
		&rep.PageURL, &rep.ErrorFingerprint, &rep.ErrorStack, &rep.Status,
		&rep.ReporterUserID, &rep.ReporterName, &rep.ReporterEmail, &rep.ReporterIP, &rep.UserAgent,
		&rep.AdminNote, &rep.ResolvedBy, &rep.ResolvedAt, &rep.OccurrenceCount, &rep.LastOccurredAt, &rep.CreatedAt, &rep.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rep.Attachments = []domain.IssueReportAttachment{}
	return &rep, nil
}

func (r *IssueReportRepo) GetStats(ctx context.Context) (domain.IssueReportSummaryStats, error) {
	const q = `
		SELECT
			COUNT(*)::int AS total,
			COUNT(*) FILTER (WHERE status = 'open')::int AS open_count,
			COUNT(*) FILTER (WHERE status = 'investigating')::int AS investigating_count,
			COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_count,
			COUNT(*) FILTER (WHERE urgency = 'urgent' AND status IN ('open', 'investigating'))::int AS urgent_open,
			COUNT(*) FILTER (WHERE source = 'auto')::int AS auto_detected
		FROM issue_reports`
	var st domain.IssueReportSummaryStats
	err := r.pool.QueryRow(ctx, q).Scan(&st.Total, &st.Open, &st.Investigating, &st.Resolved, &st.UrgentOpen, &st.AutoDetected)
	return st, err
}

func (r *IssueReportRepo) ListAdmin(ctx context.Context, status, source, urgency, search string, limit int) ([]domain.IssueReport, error) {
	if limit <= 0 || limit > 200 {
		limit = 80
	}
	where := make([]string, 0, 4)
	args := make([]any, 0, 5)
	idx := 1

	if s := strings.TrimSpace(status); s != "" && s != "all" {
		where = append(where, fmt.Sprintf("status = $%d", idx))
		args = append(args, s)
		idx++
	}
	if src := strings.TrimSpace(source); src != "" && src != "all" {
		where = append(where, fmt.Sprintf("source = $%d", idx))
		args = append(args, src)
		idx++
	}
	if u := strings.TrimSpace(urgency); u != "" && u != "all" {
		where = append(where, fmt.Sprintf("urgency = $%d", idx))
		args = append(args, u)
		idx++
	}
	if qStr := strings.TrimSpace(search); qStr != "" {
		where = append(where, fmt.Sprintf("(ticket_code ILIKE $%d OR title ILIKE $%d OR description ILIKE $%d OR reporter_email ILIKE $%d OR reporter_name ILIKE $%d OR page_url ILIKE $%d)", idx, idx, idx, idx, idx, idx))
		args = append(args, "%"+qStr+"%")
		idx++
	}

	clause := ""
	if len(where) > 0 {
		clause = "WHERE " + strings.Join(where, " AND ")
	}
	args = append(args, limit)

	query := fmt.Sprintf(`
		SELECT id, ticket_code, source, urgency, category, title, description, technical_details, attachment_note,
		       page_url, error_fingerprint, error_stack, status,
		       reporter_user_id, reporter_name, reporter_email, reporter_ip, user_agent,
		       admin_note, resolved_by, resolved_at, occurrence_count, last_occurred_at, created_at, updated_at
		FROM issue_reports
		%s
		ORDER BY
			CASE WHEN urgency = 'urgent' AND status IN ('open', 'investigating') THEN 0 ELSE 1 END ASC,
			CASE WHEN status = 'open' THEN 0 WHEN status = 'investigating' THEN 1 ELSE 2 END ASC,
			last_occurred_at DESC
		LIMIT $%d`, clause, idx)

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	reports := make([]domain.IssueReport, 0, 32)
	reportIDs := make([]uuid.UUID, 0, 32)
	idToIdx := make(map[uuid.UUID]int, 32)

	for rows.Next() {
		var rep domain.IssueReport
		if err := rows.Scan(
			&rep.ID, &rep.TicketCode, &rep.Source, &rep.Urgency, &rep.Category,
			&rep.Title, &rep.Description, &rep.TechnicalDetails, &rep.AttachmentNote,
			&rep.PageURL, &rep.ErrorFingerprint, &rep.ErrorStack, &rep.Status,
			&rep.ReporterUserID, &rep.ReporterName, &rep.ReporterEmail, &rep.ReporterIP, &rep.UserAgent,
			&rep.AdminNote, &rep.ResolvedBy, &rep.ResolvedAt, &rep.OccurrenceCount, &rep.LastOccurredAt, &rep.CreatedAt, &rep.UpdatedAt,
		); err != nil {
			return nil, err
		}
		rep.Attachments = []domain.IssueReportAttachment{}
		idToIdx[rep.ID] = len(reports)
		reportIDs = append(reportIDs, rep.ID)
		reports = append(reports, rep)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(reportIDs) > 0 {
		const qAtt = `
			SELECT id, report_id, media_type, filename, mime_type, size_bytes, rel_path, created_at
			FROM issue_report_attachments
			WHERE report_id = ANY($1)
			ORDER BY created_at ASC`
		attRows, err := r.pool.Query(ctx, qAtt, reportIDs)
		if err != nil {
			return nil, err
		}
		defer attRows.Close()
		for attRows.Next() {
			var a domain.IssueReportAttachment
			if err := attRows.Scan(&a.ID, &a.ReportID, &a.MediaType, &a.Filename, &a.MimeType, &a.SizeBytes, &a.RelPath, &a.CreatedAt); err != nil {
				return nil, err
			}
			a.MediaURL = fmt.Sprintf("/api/v1/admin/reports/%s/attachments/%s", a.ReportID.String(), a.ID.String())
			if pos, ok := idToIdx[a.ReportID]; ok {
				reports[pos].Attachments = append(reports[pos].Attachments, a)
			}
		}
	}

	return reports, nil
}

func (r *IssueReportRepo) UpdateAdminStatus(ctx context.Context, reportID uuid.UUID, status domain.IssueReportStatus, adminNote string, adminID uuid.UUID) (*domain.IssueReport, error) {
	var resolvedBy *uuid.UUID
	var resolvedAt *time.Time
	if status == domain.IssueStatusResolved || status == domain.IssueStatusDismissed {
		now := time.Now().UTC()
		resolvedBy = &adminID
		resolvedAt = &now
	}

	const q = `
		UPDATE issue_reports
		SET status = $2,
		    admin_note = $3,
		    resolved_by = $4,
		    resolved_at = $5,
		    updated_at = NOW()
		WHERE id = $1
		RETURNING id, ticket_code, source, urgency, category, title, description, technical_details, attachment_note,
		          page_url, error_fingerprint, error_stack, status,
		          reporter_user_id, reporter_name, reporter_email, reporter_ip, user_agent,
		          admin_note, resolved_by, resolved_at, occurrence_count, last_occurred_at, created_at, updated_at`

	var rep domain.IssueReport
	err := r.pool.QueryRow(ctx, q, reportID, string(status), strings.TrimSpace(adminNote), resolvedBy, resolvedAt).Scan(
		&rep.ID, &rep.TicketCode, &rep.Source, &rep.Urgency, &rep.Category,
		&rep.Title, &rep.Description, &rep.TechnicalDetails, &rep.AttachmentNote,
		&rep.PageURL, &rep.ErrorFingerprint, &rep.ErrorStack, &rep.Status,
		&rep.ReporterUserID, &rep.ReporterName, &rep.ReporterEmail, &rep.ReporterIP, &rep.UserAgent,
		&rep.AdminNote, &rep.ResolvedBy, &rep.ResolvedAt, &rep.OccurrenceCount, &rep.LastOccurredAt, &rep.CreatedAt, &rep.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	rep.Attachments = []domain.IssueReportAttachment{}
	return &rep, nil
}

func (r *IssueReportRepo) FindAttachment(ctx context.Context, reportID, attID uuid.UUID) (*domain.IssueReportAttachment, error) {
	const q = `
		SELECT id, report_id, media_type, filename, mime_type, size_bytes, rel_path, created_at
		FROM issue_report_attachments
		WHERE report_id = $1 AND id = $2`
	var a domain.IssueReportAttachment
	err := r.pool.QueryRow(ctx, q, reportID, attID).Scan(
		&a.ID, &a.ReportID, &a.MediaType, &a.Filename, &a.MimeType, &a.SizeBytes, &a.RelPath, &a.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// FindByTicketCodeForTracking returns the hashed guest tracking token and a PII-free status view.
func (r *IssueReportRepo) FindByTicketCodeForTracking(ctx context.Context, ticketCode string) (*IssueReportTrackingRecord, error) {
	const q = `
		SELECT r.tracking_token_hash, r.ticket_code, r.urgency, r.category, r.title, r.status,
		       r.admin_note, r.resolved_at, r.created_at, r.updated_at,
		       (SELECT COUNT(*)::int FROM issue_report_attachments a WHERE a.report_id = r.id) AS att_count
		FROM issue_reports r
		WHERE r.ticket_code = $1 AND r.source = 'manual'
		LIMIT 1`
	var rec IssueReportTrackingRecord
	err := r.pool.QueryRow(ctx, q, ticketCode).Scan(
		&rec.TrackingTokenHash,
		&rec.View.TicketCode,
		&rec.View.Urgency,
		&rec.View.Category,
		&rec.View.Title,
		&rec.View.Status,
		&rec.View.AdminNote,
		&rec.View.ResolvedAt,
		&rec.View.CreatedAt,
		&rec.View.UpdatedAt,
		&rec.View.AttachmentCount,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

// --- Persistent DB-Backed Chunked Video Report Sessions ---

func (r *IssueReportRepo) CreateVideoSession(ctx context.Context, s *domain.ReportVideoSession) error {
	const q = `
		INSERT INTO report_video_sessions (
			id, user_id, original_name, total_size, total_chunks, chunk_size,
			duration_sec, uploaded_chunks, completed, final_abs_path, detected_mime, detected_ext
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, '{}', FALSE, '', $8, '')`
	_, err := r.pool.Exec(ctx, q,
		s.ID, s.UserID, s.OriginalName, s.TotalSize, s.TotalChunks, s.ChunkSize, s.DurationSec, s.DetectedMime,
	)
	return err
}

func (r *IssueReportRepo) FindVideoSession(ctx context.Context, id uuid.UUID) (*domain.ReportVideoSession, error) {
	const q = `
		SELECT id, user_id, original_name, total_size, total_chunks, chunk_size,
		       duration_sec, uploaded_chunks, completed, final_abs_path, detected_mime, detected_ext,
		       created_at, updated_at
		FROM report_video_sessions
		WHERE id = $1`
	var s domain.ReportVideoSession
	err := r.pool.QueryRow(ctx, q, id).Scan(
		&s.ID, &s.UserID, &s.OriginalName, &s.TotalSize, &s.TotalChunks, &s.ChunkSize,
		&s.DurationSec, &s.UploadedChunks, &s.Completed, &s.FinalAbsPath, &s.DetectedMime, &s.DetectedExt,
		&s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *IssueReportRepo) CountVideoSessions(ctx context.Context, userID uuid.UUID) (globalCount int, userCount int, err error) {
	const q = `
		SELECT COUNT(*)::int,
		       COUNT(*) FILTER (WHERE user_id = $1)::int
		FROM report_video_sessions`
	err = r.pool.QueryRow(ctx, q, userID).Scan(&globalCount, &userCount)
	return globalCount, userCount, err
}

func (r *IssueReportRepo) RecordVideoChunkUploaded(ctx context.Context, id uuid.UUID, index int) error {
	const q = `
		UPDATE report_video_sessions
		SET uploaded_chunks = CASE
				WHEN NOT ($2 = ANY(uploaded_chunks)) THEN array_append(uploaded_chunks, $2)
				ELSE uploaded_chunks
			END,
		    updated_at = NOW()
		WHERE id = $1 AND completed = FALSE`
	_, err := r.pool.Exec(ctx, q, id, index)
	return err
}

func (r *IssueReportRepo) MarkVideoSessionCompleted(ctx context.Context, id uuid.UUID, finalPath, mimeType, ext string, totalSize int64) error {
	const q = `
		UPDATE report_video_sessions
		SET completed = TRUE,
		    final_abs_path = $2,
		    detected_mime = $3,
		    detected_ext = $4,
		    total_size = $5,
		    updated_at = NOW()
		WHERE id = $1`
	_, err := r.pool.Exec(ctx, q, id, finalPath, mimeType, ext, totalSize)
	return err
}

// ConsumeReadyVideoSession atomically claims and removes a completed video session for the owning user.
func (r *IssueReportRepo) ConsumeReadyVideoSession(ctx context.Context, id uuid.UUID, userID uuid.UUID) (*domain.ReportVideoSession, error) {
	const q = `
		DELETE FROM report_video_sessions
		WHERE id = $1 AND user_id = $2 AND completed = TRUE
		RETURNING id, user_id, original_name, total_size, total_chunks, chunk_size,
		          duration_sec, uploaded_chunks, completed, final_abs_path, detected_mime, detected_ext,
		          created_at, updated_at`
	var s domain.ReportVideoSession
	err := r.pool.QueryRow(ctx, q, id, userID).Scan(
		&s.ID, &s.UserID, &s.OriginalName, &s.TotalSize, &s.TotalChunks, &s.ChunkSize,
		&s.DurationSec, &s.UploadedChunks, &s.Completed, &s.FinalAbsPath, &s.DetectedMime, &s.DetectedExt,
		&s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *IssueReportRepo) DeleteVideoSession(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM report_video_sessions WHERE id = $1`, id)
	return err
}

func (r *IssueReportRepo) PurgeExpiredVideoSessions(ctx context.Context, olderThan time.Time) ([]uuid.UUID, error) {
	rows, err := r.pool.Query(ctx, `
		DELETE FROM report_video_sessions
		WHERE updated_at < $1
		RETURNING id`, olderThan)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (r *IssueReportRepo) ListActiveVideoSessionIDs(ctx context.Context) (map[uuid.UUID]struct{}, error) {
	rows, err := r.pool.Query(ctx, `SELECT id FROM report_video_sessions`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[uuid.UUID]struct{})
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = struct{}{}
	}
	return out, rows.Err()
}
