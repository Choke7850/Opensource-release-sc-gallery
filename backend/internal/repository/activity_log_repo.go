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
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type ActivityLogRepo struct {
	pool *pgxpool.Pool
}

func NewActivityLogRepo(pool *pgxpool.Pool) *ActivityLogRepo {
	return &ActivityLogRepo{pool: pool}
}

func (r *ActivityLogRepo) BatchInsert(ctx context.Context, entries []domain.SystemActivityLog) error {
	if len(entries) == 0 {
		return nil
	}
	rows := make([][]any, 0, len(entries))
	for _, e := range entries {
		ts := e.CreatedAt
		if ts.IsZero() {
			ts = time.Now().UTC()
		}
		var detailJSON []byte
		if len(e.Detail) > 0 {
			if b, err := json.Marshal(e.Detail); err == nil {
				detailJSON = b
			}
		}
		if len(detailJSON) == 0 {
			detailJSON = []byte("{}")
		}
		rows = append(rows, []any{
			ts.UTC(), e.Category, e.Severity, e.Action, e.ActorType,
			e.ActorUserID, e.ActorEmail, e.ActorName, e.ActorRole, e.VisitorKey,
			e.Method, e.Path, e.QueryString, e.StatusCode, e.LatencyMs, e.BytesSent,
			e.IPAddress, e.UserAgent, e.DeviceType, e.BrowserName, e.OSName,
			e.Referer, e.RequestID, e.TargetType, e.TargetID, detailJSON,
		})
	}
	cols := []string{
		"created_at", "category", "severity", "action", "actor_type",
		"actor_user_id", "actor_email", "actor_name", "actor_role", "visitor_key",
		"method", "path", "query_string", "status_code", "latency_ms", "bytes_sent",
		"ip_address", "user_agent", "device_type", "browser_name", "os_name",
		"referer", "request_id", "target_type", "target_id", "detail",
	}
	_, err := r.pool.CopyFrom(ctx, pgx.Identifier{"system_activity_logs"}, cols, pgx.CopyFromRows(rows))
	return err
}

func (r *ActivityLogRepo) QueryLogs(ctx context.Context, f domain.ActivityLogFilter) ([]domain.SystemActivityLog, bool, error) {
	limit := f.Limit
	if limit <= 0 || limit > 200 {
		limit = 80
	}
	conds := []string{"1=1"}
	args := make([]any, 0, 10)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	if !f.Since.IsZero() {
		conds = append(conds, "created_at >= "+addArg(f.Since.UTC()))
	}
	if len(f.Category) > 0 && f.Category != "all" {
		conds = append(conds, "category = "+addArg(f.Category))
	}
	if len(f.Severity) > 0 && f.Severity != "all" {
		conds = append(conds, "severity = "+addArg(f.Severity))
	}
	if len(f.Actor) > 0 {
		like := escapeLikePattern(f.Actor)
		p := addArg(like)
		conds = append(conds, fmt.Sprintf("(actor_email ILIKE %s ESCAPE '\\' OR actor_name ILIKE %s ESCAPE '\\' OR visitor_key ILIKE %s ESCAPE '\\' OR ip_address ILIKE %s ESCAPE '\\')", p, p, p, p))
	}
	if len(f.IP) > 0 {
		conds = append(conds, "ip_address = "+addArg(strings.TrimSpace(f.IP)))
	}
	if len(f.Action) > 0 {
		conds = append(conds, "action ILIKE "+addArg(escapeLikePattern(f.Action))+" ESCAPE '\\'")
	}
	if f.StatusMin > 0 {
		conds = append(conds, "status_code >= "+addArg(f.StatusMin))
	}
	if len(f.Query) > 0 {
		like := escapeLikePattern(f.Query)
		p := addArg(like)
		conds = append(conds, fmt.Sprintf("(path ILIKE %s ESCAPE '\\' OR action ILIKE %s ESCAPE '\\' OR actor_email ILIKE %s ESCAPE '\\' OR actor_name ILIKE %s ESCAPE '\\' OR ip_address ILIKE %s ESCAPE '\\' OR target_id ILIKE %s ESCAPE '\\' OR request_id ILIKE %s ESCAPE '\\')", p, p, p, p, p, p, p))
	}
	if f.BeforeID > 0 {
		conds = append(conds, "id < "+addArg(f.BeforeID))
	}

	limArg := addArg(limit + 1)
	q := fmt.Sprintf(`
		SELECT id, created_at, category, severity, action, actor_type,
		       actor_user_id, actor_email, actor_name, actor_role, visitor_key,
		       method, path, query_string, status_code, latency_ms, bytes_sent,
		       ip_address, user_agent, device_type, browser_name, os_name,
		       referer, request_id, target_type, target_id, detail
		FROM system_activity_logs
		WHERE %s
		ORDER BY id DESC
		LIMIT %s`, strings.Join(conds, " AND "), limArg)

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()

	out := make([]domain.SystemActivityLog, 0, limit+1)
	for rows.Next() {
		var item domain.SystemActivityLog
		var detailRaw []byte
		if err := rows.Scan(
			&item.ID, &item.CreatedAt, &item.Category, &item.Severity, &item.Action, &item.ActorType,
			&item.ActorUserID, &item.ActorEmail, &item.ActorName, &item.ActorRole, &item.VisitorKey,
			&item.Method, &item.Path, &item.QueryString, &item.StatusCode, &item.LatencyMs, &item.BytesSent,
			&item.IPAddress, &item.UserAgent, &item.DeviceType, &item.BrowserName, &item.OSName,
			&item.Referer, &item.RequestID, &item.TargetType, &item.TargetID, &detailRaw,
		); err != nil {
			return nil, false, err
		}
		if len(detailRaw) > 2 {
			var m map[string]any
			if err := json.Unmarshal(detailRaw, &m); err == nil {
				item.Detail = m
			}
		}
		out = append(out, item)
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

func (r *ActivityLogRepo) ListTrackedUsers(ctx context.Context, since time.Time, roleFilter, search string, limit int) ([]domain.TrackedUserSummary, error) {
	if limit <= 0 || limit > 150 {
		limit = 60
	}
	conds := []string{"created_at >= $1"}
	args := []any{since.UTC()}
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}
	if len(roleFilter) > 0 && roleFilter != "all" {
		if roleFilter == "staff" {
			conds = append(conds, "actor_type IN ('photographer', 'admin', 'super_admin')")
		} else {
			conds = append(conds, "actor_type = "+addArg(roleFilter))
		}
	}
	if len(search) > 0 {
		like := "%" + strings.TrimSpace(search) + "%"
		p := addArg(like)
		conds = append(conds, fmt.Sprintf("(actor_email ILIKE %s OR actor_name ILIKE %s OR ip_address ILIKE %s OR visitor_key ILIKE %s)", p, p, p, p))
	}
	limArg := addArg(limit)

	q := fmt.Sprintf(`
		WITH grouped AS (
			SELECT
				CASE
					WHEN actor_user_id IS NOT NULL THEN 'u:' || actor_user_id::text
					WHEN visitor_key <> '' THEN 'v:' || visitor_key
					ELSE 'ip:' || ip_address
				END AS actor_key,
				(ARRAY_AGG(actor_type ORDER BY created_at DESC))[1] AS actor_type,
				(ARRAY_AGG(actor_user_id ORDER BY created_at DESC) FILTER (WHERE actor_user_id IS NOT NULL))[1] AS user_id,
				COALESCE((ARRAY_AGG(actor_name ORDER BY created_at DESC) FILTER (WHERE actor_name <> ''))[1], '') AS display_name,
				COALESCE((ARRAY_AGG(actor_email ORDER BY created_at DESC) FILTER (WHERE actor_email <> ''))[1], '') AS actor_email,
				COALESCE((ARRAY_AGG(actor_role ORDER BY created_at DESC) FILTER (WHERE actor_role <> ''))[1], 'guest') AS actor_role,
				COALESCE((ARRAY_AGG(visitor_key ORDER BY created_at DESC) FILTER (WHERE visitor_key <> ''))[1], '') AS visitor_key,
				COUNT(*)::bigint AS total_events,
				COUNT(*) FILTER (WHERE action IN ('page_view', 'gallery_browse', 'events_browse', 'wrapped_view'))::bigint AS page_views,
				COUNT(*) FILTER (WHERE category = 'download')::bigint AS downloads,
				COUNT(*) FILTER (WHERE action IN ('photo_like', 'photo_favorite', 'photo_unlike', 'photo_unfavorite'))::bigint AS likes_favs,
				COUNT(*) FILTER (WHERE category IN ('admin_action', 'upload'))::bigint AS admin_actions,
				COUNT(*) FILTER (WHERE status_code >= 400 OR severity IN ('error', 'critical'))::bigint AS error_count,
				COALESCE(AVG(latency_ms) FILTER (WHERE latency_ms > 0), 0)::double precision AS avg_latency_ms,
				COALESCE(SUM(bytes_sent), 0)::bigint AS total_bytes,
				COALESCE((ARRAY_AGG(ip_address ORDER BY created_at DESC) FILTER (WHERE ip_address <> ''))[1], '') AS last_ip,
				COALESCE((ARRAY_AGG(device_type ORDER BY created_at DESC) FILTER (WHERE device_type <> ''))[1], 'unknown') AS last_device,
				COALESCE((ARRAY_AGG(browser_name ORDER BY created_at DESC) FILTER (WHERE browser_name <> ''))[1], 'unknown') AS last_browser,
				COALESCE((ARRAY_AGG(os_name ORDER BY created_at DESC) FILTER (WHERE os_name <> ''))[1], 'unknown') AS last_os,
				(ARRAY_AGG(action ORDER BY created_at DESC))[1] AS last_action,
				(ARRAY_AGG(path ORDER BY created_at DESC))[1] AS last_path,
				MIN(created_at) AS first_seen_at,
				MAX(created_at) AS last_seen_at
			FROM system_activity_logs
			WHERE %s
			GROUP BY actor_key
		)
		SELECT actor_key, actor_type, user_id, display_name, actor_email, actor_role, visitor_key,
		       total_events, page_views, downloads, likes_favs, admin_actions, error_count,
		       avg_latency_ms, total_bytes, last_ip, last_device, last_browser, last_os,
		       last_action, last_path, first_seen_at, last_seen_at
		FROM grouped
		ORDER BY last_seen_at DESC
		LIMIT %s`, strings.Join(conds, " AND "), limArg)

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.TrackedUserSummary, 0, limit)
	for rows.Next() {
		var u domain.TrackedUserSummary
		if err := rows.Scan(
			&u.ActorKey, &u.ActorType, &u.UserID, &u.DisplayName, &u.Email, &u.Role, &u.VisitorKey,
			&u.TotalEvents, &u.PageViews, &u.Downloads, &u.LikesFavs, &u.AdminActions, &u.ErrorCount,
			&u.AvgLatencyMs, &u.TotalBytes, &u.LastIP, &u.LastDevice, &u.LastBrowser, &u.LastOS,
			&u.LastAction, &u.LastPath, &u.FirstSeenAt, &u.LastSeenAt,
		); err != nil {
			return nil, err
		}
		if len(u.DisplayName) == 0 {
			if len(u.Email) > 0 {
				u.DisplayName = u.Email
			} else if len(u.LastIP) > 0 {
				u.DisplayName = "ผู้เยี่ยมชม (" + u.LastIP + ")"
			} else {
				u.DisplayName = "ผู้เยี่ยมชมทั่วไป"
			}
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

func (r *ActivityLogRepo) ComputeRangeAnalytics(ctx context.Context, since time.Time) (*domain.RangeAnalytics, error) {
	return r.ComputeRangeAnalyticsBetween(ctx, since, time.Now().UTC())
}

func (r *ActivityLogRepo) ComputeRangeAnalyticsBetween(ctx context.Context, fromUTC, toUTC time.Time) (*domain.RangeAnalytics, error) {
	an := &domain.RangeAnalytics{
		Endpoints:        make([]domain.EndpointMetric, 0),
		Devices:          make([]domain.BreakdownItem, 0),
		Browsers:         make([]domain.BreakdownItem, 0),
		OperatingSystems: make([]domain.BreakdownItem, 0),
		Categories:       make([]domain.BreakdownItem, 0),
	}

	sinceUTC := fromUTC.UTC()
	untilUTC := toUTC.UTC()

	// 1. Totals & HTTP Status Breakdown
	_ = r.pool.QueryRow(ctx, `
		SELECT
			COUNT(*)::bigint,
			COUNT(DISTINCT actor_user_id) FILTER (WHERE actor_user_id IS NOT NULL)::bigint,
			COUNT(DISTINCT ip_address) FILTER (WHERE ip_address <> '')::bigint,
			COUNT(*) FILTER (WHERE status_code BETWEEN 200 AND 299)::bigint,
			COUNT(*) FILTER (WHERE status_code BETWEEN 300 AND 399)::bigint,
			COUNT(*) FILTER (WHERE status_code BETWEEN 400 AND 499)::bigint,
			COUNT(*) FILTER (WHERE status_code >= 500)::bigint,
			COUNT(*) FILTER (WHERE status_code = 429)::bigint
		FROM system_activity_logs
		WHERE created_at >= $1 AND created_at <= $2
	`, sinceUTC, untilUTC).Scan(
		&an.TotalLogEvents, &an.UniqueLoggedUsers, &an.UniqueIPs,
		&an.StatusCodes.OK2xx, &an.StatusCodes.Redir3xx, &an.StatusCodes.Client4xx,
		&an.StatusCodes.Server5xx, &an.StatusCodes.RateLimit,
	)

	// 2. Top Endpoints with P95 latency & error rates
	if rows, err := r.pool.Query(ctx, `
		SELECT method, path, COUNT(*)::bigint AS cnt,
		       COALESCE(AVG(latency_ms), 0)::double precision,
		       COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms), 0)::double precision,
		       COUNT(*) FILTER (WHERE status_code BETWEEN 400 AND 499)::bigint,
		       COUNT(*) FILTER (WHERE status_code >= 500)::bigint,
		       COALESCE(SUM(bytes_sent), 0)::bigint
		FROM system_activity_logs
		WHERE created_at >= $1 AND created_at <= $2 AND method <> '' AND path <> ''
		GROUP BY method, path
		ORDER BY cnt DESC
		LIMIT 15
	`, sinceUTC, untilUTC); err == nil {
		for rows.Next() {
			var em domain.EndpointMetric
			if err := rows.Scan(&em.Method, &em.Path, &em.Count, &em.AvgLatencyMs, &em.P95LatencyMs, &em.Error4xx, &em.Error5xx, &em.TotalBytes); err == nil {
				an.Endpoints = append(an.Endpoints, em)
			}
		}
		rows.Close()
	}

	// Helper for breakdown groups
	scanBreakdown := func(col string, limit int) []domain.BreakdownItem {
		res := make([]domain.BreakdownItem, 0, limit)
		q := fmt.Sprintf(`
			SELECT COALESCE(NULLIF(%s, ''), 'unknown') AS lbl, COUNT(*)::bigint AS cnt
			FROM system_activity_logs
			WHERE created_at >= $1 AND created_at <= $2
			GROUP BY lbl
			ORDER BY cnt DESC
			LIMIT %d`, col, limit)
		if rows, err := r.pool.Query(ctx, q, sinceUTC, untilUTC); err == nil {
			for rows.Next() {
				var bi domain.BreakdownItem
				if err := rows.Scan(&bi.Label, &bi.Count); err == nil {
					res = append(res, bi)
				}
			}
			rows.Close()
		}
		return res
	}

	an.Devices = scanBreakdown("device_type", 6)
	an.Browsers = scanBreakdown("browser_name", 8)
	an.OperatingSystems = scanBreakdown("os_name", 8)
	an.Categories = scanBreakdown("category", 12)
	return an, nil
}

func (r *ActivityLogRepo) ComputeRetentionSummary(ctx context.Context) (*domain.LogRetentionSummary, error) {
	sum := &domain.LogRetentionSummary{
		RetentionDays:       90,
		BackupScheduleLabel: "สำรองอัตโนมัติทุก 6 ชั่วโมง (.jsonl.gz บน HDD + เช็ก SHA-256)",
	}
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*), MIN(created_at) FROM system_activity_logs`).Scan(&sum.ActivityLogRows, &sum.OldestActivityLogAt)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM system_health_samples`).Scan(&sum.HealthSampleRows)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM audit_logs`).Scan(&sum.AuditLogRows)
	_ = r.pool.QueryRow(ctx, `
		SELECT COALESCE(pg_total_relation_size('system_activity_logs'), 0)
		     + COALESCE(pg_total_relation_size('system_health_samples'), 0)
		     + COALESCE(pg_total_relation_size('traffic_hourly_stats'), 0)
		     + COALESCE(pg_total_relation_size('audit_logs'), 0)
	`).Scan(&sum.TotalLogBytesDB)
	_ = r.pool.QueryRow(ctx, `
		SELECT COUNT(*), COALESCE(SUM(file_size_bytes), 0), MAX(created_at)
		FROM log_backup_runs
		WHERE status = 'completed'
	`).Scan(&sum.BackupCount, &sum.BackupTotalBytes, &sum.LastBackupAt)
	_ = r.pool.QueryRow(ctx, `
		SELECT status FROM log_backup_runs ORDER BY created_at DESC LIMIT 1
	`).Scan(&sum.LastBackupStatus)
	return sum, nil
}

func (r *ActivityLogRepo) InsertBackupRun(ctx context.Context, run *domain.LogBackupRun) error {
	return r.pool.QueryRow(ctx, `
		INSERT INTO log_backup_runs (
			backup_date, trigger_reason, filename, file_path,
			period_start, period_end, row_count, file_size_bytes,
			sha256, status, error_message
		) VALUES ($1::date, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		RETURNING id, created_at
	`,
		run.BackupDate, run.TriggerReason, run.Filename, run.FilePath,
		run.PeriodStart.UTC(), run.PeriodEnd.UTC(), run.RowCount, run.FileSizeBytes,
		run.SHA256, run.Status, run.ErrorMessage,
	).Scan(&run.ID, &run.CreatedAt)
}

func (r *ActivityLogRepo) ListBackupRuns(ctx context.Context, limit int) ([]domain.LogBackupRun, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id, to_char(backup_date, 'YYYY-MM-DD'), trigger_reason, filename, file_path,
		       period_start, period_end, row_count, file_size_bytes, sha256,
		       status, error_message, created_at
		FROM log_backup_runs
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.LogBackupRun, 0, limit)
	for rows.Next() {
		var b domain.LogBackupRun
		if err := rows.Scan(
			&b.ID, &b.BackupDate, &b.TriggerReason, &b.Filename, &b.FilePath,
			&b.PeriodStart, &b.PeriodEnd, &b.RowCount, &b.FileSizeBytes, &b.SHA256,
			&b.Status, &b.ErrorMessage, &b.CreatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *ActivityLogRepo) FindBackupRunByID(ctx context.Context, id int64) (*domain.LogBackupRun, error) {
	var b domain.LogBackupRun
	err := r.pool.QueryRow(ctx, `
		SELECT id, to_char(backup_date, 'YYYY-MM-DD'), trigger_reason, filename, file_path,
		       period_start, period_end, row_count, file_size_bytes, sha256,
		       status, error_message, created_at
		FROM log_backup_runs
		WHERE id = $1
	`, id).Scan(
		&b.ID, &b.BackupDate, &b.TriggerReason, &b.Filename, &b.FilePath,
		&b.PeriodStart, &b.PeriodEnd, &b.RowCount, &b.FileSizeBytes, &b.SHA256,
		&b.Status, &b.ErrorMessage, &b.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &b, nil
}

func (r *ActivityLogRepo) LastCompletedBackupEnd(ctx context.Context) (*time.Time, error) {
	var t *time.Time
	err := r.pool.QueryRow(ctx, `
		SELECT MAX(period_end) FROM log_backup_runs WHERE status = 'completed'
	`).Scan(&t)
	return t, err
}

func (r *ActivityLogRepo) StreamLogsForBackup(
	ctx context.Context,
	since, until time.Time,
	emit func(domain.SystemActivityLog) error,
) (int64, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, created_at, category, severity, action, actor_type,
		       actor_user_id, actor_email, actor_name, actor_role, visitor_key,
		       method, path, query_string, status_code, latency_ms, bytes_sent,
		       ip_address, user_agent, device_type, browser_name, os_name,
		       referer, request_id, target_type, target_id, detail
		FROM system_activity_logs
		WHERE created_at >= $1 AND created_at <= $2
		ORDER BY id ASC
	`, since.UTC(), until.UTC())
	if err != nil {
		return 0, err
	}
	defer rows.Close()

	var count int64
	for rows.Next() {
		var item domain.SystemActivityLog
		var detailRaw []byte
		if err := rows.Scan(
			&item.ID, &item.CreatedAt, &item.Category, &item.Severity, &item.Action, &item.ActorType,
			&item.ActorUserID, &item.ActorEmail, &item.ActorName, &item.ActorRole, &item.VisitorKey,
			&item.Method, &item.Path, &item.QueryString, &item.StatusCode, &item.LatencyMs, &item.BytesSent,
			&item.IPAddress, &item.UserAgent, &item.DeviceType, &item.BrowserName, &item.OSName,
			&item.Referer, &item.RequestID, &item.TargetType, &item.TargetID, &detailRaw,
		); err != nil {
			return count, err
		}
		if len(detailRaw) > 2 {
			var m map[string]any
			if err := json.Unmarshal(detailRaw, &m); err == nil {
				item.Detail = m
			}
		}
		if err := emit(item); err != nil {
			return count, err
		}
		count++
	}
	return count, rows.Err()
}

// PruneOlderThan strictly enforces the 90-day retention policy across all telemetry & log tables.
func (r *ActivityLogRepo) PruneOlderThan(ctx context.Context, cutoff time.Time) (int64, error) {
	var totalDeleted int64
	c := cutoff.UTC()
	tables := []struct {
		sql string
	}{
		{`DELETE FROM system_activity_logs WHERE created_at < $1`},
		{`DELETE FROM system_health_samples WHERE sampled_at < $1`},
		{`DELETE FROM traffic_hourly_stats WHERE bucket_hour < $1`},
		{`DELETE FROM audit_logs WHERE created_at < $1`},
		{`DELETE FROM user_activity_logs WHERE created_at < $1`},
		{`DELETE FROM client_error_reports WHERE created_at < $1`},
		{`DELETE FROM log_backup_runs WHERE created_at < $1`},
	}
	for _, t := range tables {
		tag, err := r.pool.Exec(ctx, t.sql, c)
		if err == nil {
			totalDeleted += tag.RowsAffected()
		}
	}
	return totalDeleted, nil
}
