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
	"sort"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type ZIPUploadRepo struct {
	pool *pgxpool.Pool
}

func NewZIPUploadRepo(pool *pgxpool.Pool) *ZIPUploadRepo {
	return &ZIPUploadRepo{pool: pool}
}

func scanZIPSession(row pgx.Row) (*domain.ZIPUploadSession, error) {
	var s domain.ZIPUploadSession
	var chunksRaw []byte
	var statusStr string
	err := row.Scan(
		&s.ID, &s.UserID, &s.EventID, &s.AlbumID, &s.PhotographerID,
		&s.Filename, &s.FileFingerprint, &s.TotalSize, &s.ChunkSize, &s.TotalChunks,
		&chunksRaw, &s.UploadedBytes, &statusStr,
		&s.ExtractedTotal, &s.EnqueuedCount, &s.SkippedCount, &s.FailedCount,
		&s.ErrorMessage, &s.CreatedAt, &s.UpdatedAt, &s.CompletedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	s.Status = domain.ZIPUploadStatus(statusStr)
	s.UploadedChunks = []int{}
	if len(chunksRaw) > 0 {
		_ = json.Unmarshal(chunksRaw, &s.UploadedChunks)
	}
	return &s, nil
}

const zipSessionColumns = `
	id, user_id, event_id, album_id, photographer_id,
	filename, file_fingerprint, total_size, chunk_size, total_chunks,
	uploaded_chunks, uploaded_bytes, status,
	extracted_total, enqueued_count, skipped_count, failed_count,
	error_message, created_at, updated_at, completed_at
`

func (r *ZIPUploadRepo) Create(ctx context.Context, s *domain.ZIPUploadSession) (*domain.ZIPUploadSession, error) {
	row := r.pool.QueryRow(ctx, `
		INSERT INTO zip_upload_sessions (
			user_id, event_id, album_id, photographer_id,
			filename, file_fingerprint, total_size, chunk_size, total_chunks,
			uploaded_chunks, uploaded_bytes, status
		) VALUES (
			$1, $2, $3, $4,
			$5, $6, $7, $8, $9,
			'[]'::jsonb, 0, 'uploading'
		)
		RETURNING `+zipSessionColumns,
		s.UserID, s.EventID, s.AlbumID, s.PhotographerID,
		s.Filename, s.FileFingerprint, s.TotalSize, s.ChunkSize, s.TotalChunks,
	)
	return scanZIPSession(row)
}

func (r *ZIPUploadRepo) FindByID(ctx context.Context, id uuid.UUID) (*domain.ZIPUploadSession, error) {
	row := r.pool.QueryRow(ctx, `SELECT `+zipSessionColumns+` FROM zip_upload_sessions WHERE id = $1`, id)
	return scanZIPSession(row)
}

func (r *ZIPUploadRepo) FindActiveByFingerprint(ctx context.Context, userID uuid.UUID, fingerprint string, totalSize int64) (*domain.ZIPUploadSession, error) {
	row := r.pool.QueryRow(ctx, `
		SELECT `+zipSessionColumns+`
		FROM zip_upload_sessions
		WHERE user_id = $1 AND file_fingerprint = $2 AND total_size = $3 AND status = 'uploading'
		ORDER BY updated_at DESC
		LIMIT 1
	`, userID, fingerprint, totalSize)
	return scanZIPSession(row)
}

func (r *ZIPUploadRepo) ListByUser(ctx context.Context, userID uuid.UUID, limit int) ([]domain.ZIPUploadSession, error) {
	if limit <= 0 || limit > 30 {
		limit = 15
	}
	rows, err := r.pool.Query(ctx, `
		SELECT `+zipSessionColumns+`
		FROM zip_upload_sessions
		WHERE user_id = $1 AND status != 'cancelled'
		ORDER BY updated_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]domain.ZIPUploadSession, 0, limit)
	for rows.Next() {
		s, err := scanZIPSession(rows)
		if err != nil {
			return nil, err
		}
		if s != nil {
			items = append(items, *s)
		}
	}
	return items, rows.Err()
}

func (r *ZIPUploadRepo) RecordChunkUploaded(ctx context.Context, id uuid.UUID, chunkIndex int, chunkBytes int64) (*domain.ZIPUploadSession, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	row := tx.QueryRow(ctx, `
		SELECT `+zipSessionColumns+`
		FROM zip_upload_sessions
		WHERE id = $1
		FOR UPDATE
	`, id)
	sess, err := scanZIPSession(row)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, nil
	}
	if sess.Status != domain.ZIPStatusUploading {
		return nil, domain.NewError(409, "ZIP_SESSION_NOT_UPLOADING", "เซสชันอัปโหลดนี้ไม่ได้อยู่ในสถานะรอรับชิ้นส่วนแล้ว", nil)
	}

	already := false
	for _, idx := range sess.UploadedChunks {
		if idx == chunkIndex {
			already = true
			break
		}
	}
	if !already {
		sess.UploadedChunks = append(sess.UploadedChunks, chunkIndex)
		sort.Ints(sess.UploadedChunks)
		sess.UploadedBytes += chunkBytes
		if sess.UploadedBytes > sess.TotalSize {
			sess.UploadedBytes = sess.TotalSize
		}
	}

	raw, err := json.Marshal(sess.UploadedChunks)
	if err != nil {
		return nil, err
	}

	updatedRow := tx.QueryRow(ctx, `
		UPDATE zip_upload_sessions
		SET uploaded_chunks = $2::jsonb,
		    uploaded_bytes = $3,
		    updated_at = NOW()
		WHERE id = $1 AND status = 'uploading'
		RETURNING `+zipSessionColumns,
		id, string(raw), sess.UploadedBytes,
	)
	updated, err := scanZIPSession(updatedRow)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

// ClaimForAssembly atomically transitions a ZIP session from 'uploading' to 'assembling'.
// Only one API instance succeeds (claimed=true), preventing duplicate extraction across horizontal replicas.
func (r *ZIPUploadRepo) ClaimForAssembly(ctx context.Context, id uuid.UUID) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		UPDATE zip_upload_sessions
		SET status = 'assembling',
		    updated_at = NOW()
		WHERE id = $1 AND status = 'uploading'
	`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (r *ZIPUploadRepo) UpdateProgress(
	ctx context.Context,
	id uuid.UUID,
	status domain.ZIPUploadStatus,
	extractedTotal, enqueued, skipped, failed int,
	errMsg string,
	markCompleted bool,
) error {
	if markCompleted {
		_, err := r.pool.Exec(ctx, `
			UPDATE zip_upload_sessions
			SET status = $2,
			    extracted_total = $3,
			    enqueued_count = $4,
			    skipped_count = $5,
			    failed_count = $6,
			    error_message = $7,
			    completed_at = NOW(),
			    updated_at = NOW()
			WHERE id = $1
		`, id, string(status), extractedTotal, enqueued, skipped, failed, errMsg)
		return err
	}
	_, err := r.pool.Exec(ctx, `
		UPDATE zip_upload_sessions
		SET status = $2,
		    extracted_total = $3,
		    enqueued_count = $4,
		    skipped_count = $5,
		    failed_count = $6,
		    error_message = $7,
		    updated_at = NOW()
		WHERE id = $1
	`, id, string(status), extractedTotal, enqueued, skipped, failed, errMsg)
	return err
}

func (r *ZIPUploadRepo) ListStaleUploading(ctx context.Context, olderThan time.Duration) ([]uuid.UUID, error) {
	cutoff := time.Now().UTC().Add(-olderThan)
	rows, err := r.pool.Query(ctx, `
		SELECT id FROM zip_upload_sessions
		WHERE status = 'uploading' AND updated_at < $1
	`, cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := make([]uuid.UUID, 0)
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
