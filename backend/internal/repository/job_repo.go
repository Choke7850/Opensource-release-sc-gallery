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
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type JobRepo struct {
	pool *pgxpool.Pool
}

func NewJobRepo(pool *pgxpool.Pool) *JobRepo {
	return &JobRepo{pool: pool}
}

// ClaimNext atomically grabs one queued job using FOR UPDATE SKIP LOCKED.
func (r *JobRepo) ClaimNext(ctx context.Context, workerID string) (*domain.ImageJob, error) {
	const q = `
		WITH next_job AS (
			SELECT id
			FROM image_jobs
			WHERE status = 'queued'
			  AND next_run_at <= NOW()
			ORDER BY next_run_at ASC, id ASC
			FOR UPDATE SKIP LOCKED
			LIMIT 1
		)
		UPDATE image_jobs j
		SET status = 'processing',
		    attempts = j.attempts + 1,
		    locked_by = $1,
		    locked_at = NOW()
		FROM next_job
		WHERE j.id = next_job.id
		RETURNING j.id, j.photo_id, j.staging_path, j.status, j.attempts, j.max_attempts,
		          j.last_error, j.locked_by, j.locked_at, j.next_run_at, j.created_at, j.finished_at`
	var job domain.ImageJob
	err := r.pool.QueryRow(ctx, q, workerID).Scan(
		&job.ID, &job.PhotoID, &job.StagingPath, &job.Status, &job.Attempts, &job.MaxAttempts,
		&job.LastError, &job.LockedBy, &job.LockedAt, &job.NextRunAt, &job.CreatedAt, &job.FinishedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &job, nil
}

func (r *JobRepo) Heartbeat(ctx context.Context, jobID int64, workerID string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE image_jobs SET locked_at = NOW() WHERE id = $1 AND locked_by = $2 AND status = 'processing'`,
		jobID, workerID,
	)
	return err
}

func (r *JobRepo) MarkRetryOrFailed(ctx context.Context, jobID int64, errMsg string, permanent bool) error {
	if permanent {
		tx, err := r.pool.Begin(ctx)
		if err != nil {
			return err
		}
		defer func() { _ = tx.Rollback(ctx) }()
		var photoID string
		if err := tx.QueryRow(ctx, `
			UPDATE image_jobs
			SET status = 'failed', last_error = $2, locked_at = NULL, finished_at = NOW()
			WHERE id = $1
			RETURNING photo_id::text`, jobID, errMsg).Scan(&photoID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE photos SET processing_status = 'failed', updated_at = NOW() WHERE id = $1::uuid`, photoID); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}

	const q = `
		UPDATE image_jobs
		SET status = CASE WHEN attempts >= max_attempts THEN 'failed'::image_job_status ELSE 'queued'::image_job_status END,
		    last_error = $2,
		    locked_at = NULL,
		    next_run_at = CASE WHEN attempts >= max_attempts THEN next_run_at ELSE NOW() + (attempts * INTERVAL '20 seconds') END,
		    finished_at = CASE WHEN attempts >= max_attempts THEN NOW() ELSE NULL END
		WHERE id = $1
		RETURNING status, photo_id::text`
	var newStatus domain.JobStatus
	var photoID string
	if err := r.pool.QueryRow(ctx, q, jobID, errMsg).Scan(&newStatus, &photoID); err != nil {
		return err
	}
	if newStatus == domain.JobFailed {
		_, _ = r.pool.Exec(ctx, `UPDATE photos SET processing_status = 'failed', updated_at = NOW() WHERE id = $1::uuid`, photoID)
	}
	return nil
}

// RecoverStuckJobs re-queues jobs stuck in processing longer than stuckTimeout (or fails them after max_attempts).
func (r *JobRepo) RecoverStuckJobs(ctx context.Context, stuckTimeout time.Duration) (int64, error) {
	cutoff := time.Now().Add(-stuckTimeout)
	const q = `
		WITH stuck AS (
			SELECT id, photo_id, attempts, max_attempts
			FROM image_jobs
			WHERE status = 'processing'
			  AND locked_at < $1
			FOR UPDATE SKIP LOCKED
		),
		updated_jobs AS (
			UPDATE image_jobs j
			SET status = CASE WHEN s.attempts >= s.max_attempts THEN 'failed'::image_job_status ELSE 'queued'::image_job_status END,
			    last_error = 'worker heartbeat timeout (recovered by reaper)',
			    locked_by = '',
			    locked_at = NULL,
			    next_run_at = NOW(),
			    finished_at = CASE WHEN s.attempts >= s.max_attempts THEN NOW() ELSE NULL END
			FROM stuck s
			WHERE j.id = s.id
			RETURNING j.photo_id, j.status
		)
		UPDATE photos p
		SET processing_status = 'failed', updated_at = NOW()
		FROM updated_jobs uj
		WHERE p.id = uj.photo_id AND uj.status = 'failed'`
	tag, err := r.pool.Exec(ctx, q, cutoff)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (r *JobRepo) Counts(ctx context.Context) (domain.JobCounts, error) {
	const q = `
		SELECT
			COUNT(*) FILTER (WHERE status = 'queued'),
			COUNT(*) FILTER (WHERE status = 'processing'),
			COUNT(*) FILTER (WHERE status = 'done'),
			COUNT(*) FILTER (WHERE status = 'failed')
		FROM image_jobs`
	var c domain.JobCounts
	err := r.pool.QueryRow(ctx, q).Scan(&c.Queued, &c.Processing, &c.Done, &c.Failed)
	return c, err
}

func (r *JobRepo) List(ctx context.Context, statusFilter string, limit int) ([]domain.ImageJob, error) {
	if limit < 1 || limit > 200 {
		limit = 50
	}
	const q = `
		SELECT j.id, j.photo_id, p.short_code, j.staging_path, j.status, j.attempts, j.max_attempts,
		       j.last_error, j.locked_by, j.locked_at, j.next_run_at, j.created_at, j.finished_at
		FROM image_jobs j
		JOIN photos p ON p.id = j.photo_id
		WHERE ($1 = '' OR j.status::text = $1)
		ORDER BY j.created_at DESC
		LIMIT $2`
	rows, err := r.pool.Query(ctx, q, statusFilter, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.ImageJob, 0)
	for rows.Next() {
		var job domain.ImageJob
		if err := rows.Scan(
			&job.ID, &job.PhotoID, &job.ShortCode, &job.StagingPath, &job.Status, &job.Attempts, &job.MaxAttempts,
			&job.LastError, &job.LockedBy, &job.LockedAt, &job.NextRunAt, &job.CreatedAt, &job.FinishedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, job)
	}
	return out, rows.Err()
}

func (r *JobRepo) RetryJob(ctx context.Context, jobID int64) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var photoID string
	err = tx.QueryRow(ctx, `
		UPDATE image_jobs
		SET status = 'queued', attempts = 0, last_error = '', locked_by = '', locked_at = NULL, next_run_at = NOW(), finished_at = NULL
		WHERE id = $1 AND status = 'failed'
		RETURNING photo_id::text`, jobID).Scan(&photoID)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE photos SET processing_status = 'pending', updated_at = NOW() WHERE id = $1::uuid`, photoID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *JobRepo) RetryAllFailed(ctx context.Context) (int64, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	rows, err := tx.Query(ctx, `
		UPDATE image_jobs
		SET status = 'queued', attempts = 0, last_error = '', locked_by = '', locked_at = NULL, next_run_at = NOW(), finished_at = NULL
		WHERE status = 'failed'
		RETURNING photo_id`)
	if err != nil {
		return 0, err
	}
	var count int64
	var photoIDs []string
	for rows.Next() {
		var pid string
		if err := rows.Scan(&pid); err != nil {
			rows.Close()
			return 0, err
		}
		photoIDs = append(photoIDs, pid)
		count++
	}
	rows.Close()
	if count > 0 {
		if _, err := tx.Exec(ctx, `UPDATE photos SET processing_status = 'pending', updated_at = NOW() WHERE id = ANY($1::uuid[])`, photoIDs); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return count, nil
}
