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
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type TelemetryRepo struct {
	pool *pgxpool.Pool
}

func NewTelemetryRepo(pool *pgxpool.Pool) *TelemetryRepo {
	return &TelemetryRepo{pool: pool}
}

type HourlyStatDelta struct {
	BucketHour          time.Time
	RequestsDelta       int64
	PageViewsDelta      int64
	UniqueVisitorsCount int
	SingleDownloads     int64
	ZIPDownloads        int64
	ZIPPhotosDownloaded int64
	DownloadBytes       int64
	PeakActiveVisitors  int
	PeakInFlight        int
	LatencySumMs        float64
	LatencyCount        int64
	P95LatencyMs        float64
	Errors5xxDelta      int64
}

func (r *TelemetryRepo) UpsertHourlyDelta(ctx context.Context, d HourlyStatDelta) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO traffic_hourly_stats (
			bucket_hour, requests_total, page_views, unique_visitors,
			single_downloads, zip_downloads, zip_photos_downloaded, download_bytes,
			peak_active_visitors, peak_in_flight, latency_sum_ms, latency_count,
			p95_latency_ms, errors_5xx, updated_at
		) VALUES (
			$1, $2, $3, $4,
			$5, $6, $7, $8,
			$9, $10, $11, $12,
			$13, $14, NOW()
		)
		ON CONFLICT (bucket_hour) DO UPDATE SET
			requests_total        = traffic_hourly_stats.requests_total + EXCLUDED.requests_total,
			page_views            = traffic_hourly_stats.page_views + EXCLUDED.page_views,
			unique_visitors       = GREATEST(traffic_hourly_stats.unique_visitors, EXCLUDED.unique_visitors),
			single_downloads      = traffic_hourly_stats.single_downloads + EXCLUDED.single_downloads,
			zip_downloads         = traffic_hourly_stats.zip_downloads + EXCLUDED.zip_downloads,
			zip_photos_downloaded = traffic_hourly_stats.zip_photos_downloaded + EXCLUDED.zip_photos_downloaded,
			download_bytes        = traffic_hourly_stats.download_bytes + EXCLUDED.download_bytes,
			peak_active_visitors  = GREATEST(traffic_hourly_stats.peak_active_visitors, EXCLUDED.peak_active_visitors),
			peak_in_flight        = GREATEST(traffic_hourly_stats.peak_in_flight, EXCLUDED.peak_in_flight),
			latency_sum_ms        = traffic_hourly_stats.latency_sum_ms + EXCLUDED.latency_sum_ms,
			latency_count         = traffic_hourly_stats.latency_count + EXCLUDED.latency_count,
			p95_latency_ms        = GREATEST(traffic_hourly_stats.p95_latency_ms, EXCLUDED.p95_latency_ms),
			errors_5xx            = traffic_hourly_stats.errors_5xx + EXCLUDED.errors_5xx,
			updated_at            = NOW()
	`,
		d.BucketHour.UTC().Truncate(time.Hour),
		d.RequestsDelta, d.PageViewsDelta, d.UniqueVisitorsCount,
		d.SingleDownloads, d.ZIPDownloads, d.ZIPPhotosDownloaded, d.DownloadBytes,
		d.PeakActiveVisitors, d.PeakInFlight, d.LatencySumMs, d.LatencyCount,
		d.P95LatencyMs, d.Errors5xxDelta,
	)
	return err
}

func (r *TelemetryRepo) InsertHealthSample(ctx context.Context, m domain.SystemLiveMetrics, err4xx, err5xx int) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO system_health_samples (
			sampled_at, cpu_pct, ram_used_bytes, ram_total_bytes, api_mem_bytes,
			net_rx_bps, net_tx_bps, db_ping_ms, worker_ping_ms, wan_ping_ms,
			api_avg_ms, api_p95_ms, active_visitors, in_flight_requests,
			active_zip_streams, congestion_level,
			api_cpu_pct, load_avg_1m, go_goroutines, db_pool_acquired, db_pool_idle,
			worker_cpu_pct, worker_mem_bytes, gpu_util_pct, gpu_mem_used_mb, gpu_temp_c,
			ssd_used_bytes, hdd_used_bytes, errors_4xx, errors_5xx
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10,
			$11, $12, $13, $14,
			$15, $16,
			$17, $18, $19, $20, $21,
			$22, $23, $24, $25, $26,
			$27, $28, $29, $30
		)
		ON CONFLICT (sampled_at) DO NOTHING
	`,
		m.SampledAt.UTC().Truncate(time.Second),
		m.HostCPUPct, int64(m.HostRAMUsedBytes), int64(m.HostRAMTotalBytes), int64(m.ContainerRAMBytes),
		int64(m.NetRxBps), int64(m.NetTxBps), m.DBPingMs, m.WorkerPingMs, m.WANPingMs,
		m.APIAvgMs, m.APIP95Ms, m.ActiveVisitors, int(m.InFlightRequests),
		int(m.ActiveZIPStreams), string(m.CongestionLevel),
		m.ContainerCPUPct, m.LoadAvg1, m.GoGoroutines, int(m.DBPoolAcquired), int(m.DBPoolIdle),
		m.Worker.CPUPct, int64(m.Worker.MemUsedBytes), m.Worker.GPUUtilPct, m.Worker.GPUMemUsedMB, m.Worker.GPUTempC,
		int64(m.SSDMedia.UsedBytes), int64(m.HDDOriginals.UsedBytes), err4xx, err5xx,
	)
	return err
}

func (r *TelemetryRepo) PruneOldHealthSamples(ctx context.Context, olderThan time.Duration) error {
	cutoff := time.Now().UTC().Add(-olderThan)
	_, err := r.pool.Exec(ctx, `DELETE FROM system_health_samples WHERE sampled_at < $1`, cutoff)
	return err
}

func (r *TelemetryRepo) ListHourlyStats(ctx context.Context, since time.Time) (map[int64]domain.TrafficBucket, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT bucket_hour, requests_total, page_views, unique_visitors,
		       single_downloads, zip_downloads, zip_photos_downloaded, download_bytes,
		       peak_active_visitors, peak_in_flight,
		       CASE WHEN latency_count > 0 THEN latency_sum_ms / latency_count ELSE 0 END AS avg_latency_ms,
		       p95_latency_ms, errors_5xx
		FROM traffic_hourly_stats
		WHERE bucket_hour >= $1
		ORDER BY bucket_hour ASC
	`, since.UTC().Truncate(time.Hour))
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int64]domain.TrafficBucket)
	for rows.Next() {
		var b domain.TrafficBucket
		if err := rows.Scan(
			&b.BucketStart, &b.RequestsTotal, &b.PageViews, &b.UniqueVisitors,
			&b.SingleDownloads, &b.ZIPDownloads, &b.ZIPPhotosDownloaded, &b.DownloadBytes,
			&b.PeakActiveVisitors, &b.PeakInFlight, &b.AvgLatencyMs, &b.P95LatencyMs, &b.Errors5xx,
		); err != nil {
			return nil, err
		}
		b.TotalDownloads = b.SingleDownloads + b.ZIPPhotosDownloaded
		key := b.BucketStart.UTC().Truncate(time.Hour).Unix()
		out[key] = b
	}
	return out, rows.Err()
}

func (r *TelemetryRepo) ListDailyStats(ctx context.Context, since time.Time, tzName string) (map[string]domain.TrafficBucket, error) {
	if len(tzName) == 0 {
		tzName = "Asia/Bangkok"
	}
	rows, err := r.pool.Query(ctx, `
		SELECT TO_CHAR(bucket_hour AT TIME ZONE $2, 'YYYY-MM-DD') AS day_key,
		       MIN(bucket_hour) AS first_bucket,
		       COALESCE(SUM(requests_total), 0),
		       COALESCE(SUM(page_views), 0),
		       COALESCE(SUM(unique_visitors), 0),
		       COALESCE(SUM(single_downloads), 0),
		       COALESCE(SUM(zip_downloads), 0),
		       COALESCE(SUM(zip_photos_downloaded), 0),
		       COALESCE(SUM(download_bytes), 0),
		       COALESCE(MAX(peak_active_visitors), 0),
		       COALESCE(MAX(peak_in_flight), 0),
		       CASE WHEN COALESCE(SUM(latency_count), 0) > 0
		            THEN COALESCE(SUM(latency_sum_ms), 0) / SUM(latency_count)
		            ELSE 0 END AS avg_latency_ms,
		       COALESCE(MAX(p95_latency_ms), 0),
		       COALESCE(SUM(errors_5xx), 0)
		FROM traffic_hourly_stats
		WHERE bucket_hour >= $1
		GROUP BY day_key
		ORDER BY day_key ASC
	`, since.UTC(), tzName)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[string]domain.TrafficBucket)
	for rows.Next() {
		var dayKey string
		var b domain.TrafficBucket
		if err := rows.Scan(
			&dayKey, &b.BucketStart,
			&b.RequestsTotal, &b.PageViews, &b.UniqueVisitors,
			&b.SingleDownloads, &b.ZIPDownloads, &b.ZIPPhotosDownloaded, &b.DownloadBytes,
			&b.PeakActiveVisitors, &b.PeakInFlight, &b.AvgLatencyMs, &b.P95LatencyMs, &b.Errors5xx,
		); err != nil {
			return nil, err
		}
		b.TotalDownloads = b.SingleDownloads + b.ZIPPhotosDownloaded
		out[dayKey] = b
	}
	return out, rows.Err()
}

func (r *TelemetryRepo) ListRecentHealthSamples(ctx context.Context, limit int) ([]domain.HealthSamplePoint, error) {
	if limit <= 0 || limit > 360 {
		limit = 60
	}
	rows, err := r.pool.Query(ctx, `
		SELECT sampled_at, cpu_pct, ram_used_bytes, ram_total_bytes,
		       net_rx_bps, net_tx_bps, db_ping_ms, worker_ping_ms, wan_ping_ms,
		       api_avg_ms, api_p95_ms, active_visitors, in_flight_requests,
		       active_zip_streams, congestion_level
		FROM system_health_samples
		ORDER BY sampled_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rev []domain.HealthSamplePoint
	for rows.Next() {
		var pt domain.HealthSamplePoint
		var ramUsed, ramTotal int64
		var lvl string
		if err := rows.Scan(
			&pt.SampledAt, &pt.CPUPct, &ramUsed, &ramTotal,
			&pt.NetRxBps, &pt.NetTxBps, &pt.DBPingMs, &pt.WorkerPingMs, &pt.WANPingMs,
			&pt.APIAvgMs, &pt.APIP95Ms, &pt.ActiveVisitors, &pt.InFlightRequests,
			&pt.ActiveZIPStreams, &lvl,
		); err != nil {
			return nil, err
		}
		if ramTotal > 0 {
			pt.RAMPct = (float64(ramUsed) / float64(ramTotal)) * 100.0
		}
		pt.CongestionLevel = domain.CongestionLevel(lvl)
		rev = append(rev, pt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	// Reverse to chronological ascending
	out := make([]domain.HealthSamplePoint, len(rev))
	for i := range rev {
		out[i] = rev[len(rev)-1-i]
	}
	return out, nil
}

// ListBucketedHealthSamples aggregates persisted 90-day system_health_samples into any arbitrary
// resolution down to 1 second while preserving MAX peaks for spike-sensitive metrics.
func (r *TelemetryRepo) ListBucketedHealthSamples(ctx context.Context, since time.Time, bucketSeconds int64) (map[int64]domain.HealthSamplePoint, error) {
	return r.ListBucketedHealthSamplesRange(ctx, since, time.Now().UTC(), bucketSeconds)
}

func (r *TelemetryRepo) ListBucketedHealthSamplesRange(ctx context.Context, fromUTC, toUTC time.Time, bucketSeconds int64) (map[int64]domain.HealthSamplePoint, error) {
	if bucketSeconds < 1 {
		bucketSeconds = 1
	}
	rows, err := r.pool.Query(ctx, `
		SELECT
			(FLOOR(EXTRACT(EPOCH FROM sampled_at) / $3)::bigint * $3) AS b_epoch,
			COALESCE(MAX(cpu_pct), 0),
			COALESCE(MAX(api_cpu_pct), 0),
			COALESCE(MAX(api_mem_bytes), 0)::bigint,
			COALESCE(MAX(load_avg_1m), 0),
			COALESCE(AVG(CASE WHEN ram_total_bytes > 0 THEN (ram_used_bytes::double precision / ram_total_bytes::double precision) * 100.0 ELSE 0 END), 0),
			COALESCE(MAX(go_goroutines), 0)::int,
			COALESCE(MAX(db_pool_acquired), 0)::int,
			COALESCE(AVG(db_pool_idle), 0)::int,
			COALESCE(MAX(net_rx_bps), 0)::bigint,
			COALESCE(MAX(net_tx_bps), 0)::bigint,
			COALESCE(MAX(db_ping_ms), 0),
			COALESCE(MAX(worker_ping_ms), 0),
			COALESCE(MAX(wan_ping_ms), 0),
			COALESCE(AVG(api_avg_ms), 0),
			COALESCE(MAX(api_p95_ms), 0),
			COALESCE(MAX(active_visitors), 0)::int,
			COALESCE(MAX(in_flight_requests), 0)::int,
			COALESCE(MAX(active_zip_streams), 0)::int,
			COALESCE(MAX(worker_cpu_pct), 0),
			COALESCE(MAX(worker_mem_bytes), 0)::bigint,
			COALESCE(MAX(gpu_util_pct), 0),
			COALESCE(MAX(gpu_mem_used_mb), 0)::int,
			COALESCE(MAX(gpu_temp_c), 0)::int,
			COALESCE(SUM(errors_4xx), 0)::int,
			COALESCE(SUM(errors_5xx), 0)::int
		FROM system_health_samples
		WHERE sampled_at >= $1 AND sampled_at <= $2
		GROUP BY b_epoch
		ORDER BY b_epoch ASC
	`, fromUTC.UTC(), toUTC.UTC(), bucketSeconds)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int64]domain.HealthSamplePoint)
	for rows.Next() {
		var epoch int64
		var pt domain.HealthSamplePoint
		if err := rows.Scan(
			&epoch,
			&pt.CPUPct, &pt.APICPUPct, &pt.APIMemBytes, &pt.LoadAvg1, &pt.RAMPct,
			&pt.GoGoroutines, &pt.DBPoolAcquired, &pt.DBPoolIdle,
			&pt.NetRxBps, &pt.NetTxBps,
			&pt.DBPingMs, &pt.WorkerPingMs, &pt.WANPingMs,
			&pt.APIAvgMs, &pt.APIP95Ms,
			&pt.ActiveVisitors, &pt.InFlightRequests, &pt.ActiveZIPStreams,
			&pt.WorkerCPUPct, &pt.WorkerMemBytes,
			&pt.GPUUtilPct, &pt.GPUMemUsedMB, &pt.GPUTempC,
			&pt.Errors4xx, &pt.Errors5xx,
		); err != nil {
			return nil, err
		}
		pt.SampledAt = time.Unix(epoch, 0).UTC()
		pt.CongestionLevel = domain.CongestionNormal
		out[epoch] = pt
	}
	return out, rows.Err()
}

// ListBucketedTrafficFromLogs aggregates sub-hour or arbitrary-window traffic & downloads directly
// from system_activity_logs down to 1-second resolution.
func (r *TelemetryRepo) ListBucketedTrafficFromLogs(ctx context.Context, since time.Time, bucketSeconds int64) (map[int64]domain.TrafficBucket, error) {
	return r.ListBucketedTrafficFromLogsRange(ctx, since, time.Now().UTC(), bucketSeconds)
}

func (r *TelemetryRepo) ListBucketedTrafficFromLogsRange(ctx context.Context, fromUTC, toUTC time.Time, bucketSeconds int64) (map[int64]domain.TrafficBucket, error) {
	if bucketSeconds < 1 {
		bucketSeconds = 1
	}
	rows, err := r.pool.Query(ctx, `
		SELECT
			(FLOOR(EXTRACT(EPOCH FROM created_at) / $3)::bigint * $3) AS b_epoch,
			COUNT(*) FILTER (WHERE method <> 'EVENT')::bigint AS req_total,
			COUNT(*) FILTER (WHERE action IN ('page_view', 'gallery_browse', 'events_browse', 'wrapped_view'))::bigint AS page_views,
			COUNT(DISTINCT COALESCE(NULLIF(actor_email, ''), NULLIF(visitor_key, ''), NULLIF(ip_address, '')))::int AS uniq_vis,
			COUNT(*) FILTER (WHERE action = 'photo_download')::bigint AS single_dl,
			COUNT(*) FILTER (WHERE action = 'zip_download')::bigint AS zip_dl,
			COALESCE(SUM(bytes_sent) FILTER (WHERE category = 'download'), 0)::bigint AS dl_bytes,
			COALESCE(AVG(latency_ms) FILTER (WHERE latency_ms > 0), 0)::double precision AS avg_lat,
			COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE latency_ms > 0), 0)::double precision AS p95_lat,
			COUNT(*) FILTER (WHERE status_code BETWEEN 400 AND 499)::bigint AS err_4xx,
			COUNT(*) FILTER (WHERE status_code >= 500)::bigint AS err_5xx
		FROM system_activity_logs
		WHERE created_at >= $1 AND created_at <= $2
		GROUP BY b_epoch
		ORDER BY b_epoch ASC
	`, fromUTC.UTC(), toUTC.UTC(), bucketSeconds)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int64]domain.TrafficBucket)
	for rows.Next() {
		var epoch int64
		var b domain.TrafficBucket
		if err := rows.Scan(
			&epoch, &b.RequestsTotal, &b.PageViews, &b.UniqueVisitors,
			&b.SingleDownloads, &b.ZIPDownloads, &b.DownloadBytes,
			&b.AvgLatencyMs, &b.P95LatencyMs, &b.Errors4xx, &b.Errors5xx,
		); err != nil {
			return nil, err
		}
		b.BucketStart = time.Unix(epoch, 0).UTC()
		b.PeakActiveVisitors = b.UniqueVisitors
		b.TotalDownloads = b.SingleDownloads + b.ZIPDownloads
		out[epoch] = b
	}
	return out, rows.Err()
}

// ListBucketedHourlyStats aggregates traffic_hourly_stats into multi-hour buckets (e.g. 1h, 2h, 4h) for multi-day views.
func (r *TelemetryRepo) ListBucketedHourlyStats(ctx context.Context, since time.Time, bucketSeconds int64) (map[int64]domain.TrafficBucket, error) {
	return r.ListBucketedHourlyStatsRange(ctx, since, time.Now().UTC(), bucketSeconds)
}

func (r *TelemetryRepo) ListBucketedHourlyStatsRange(ctx context.Context, fromUTC, toUTC time.Time, bucketSeconds int64) (map[int64]domain.TrafficBucket, error) {
	if bucketSeconds < 3600 {
		bucketSeconds = 3600
	}
	rows, err := r.pool.Query(ctx, `
		SELECT
			(FLOOR(EXTRACT(EPOCH FROM bucket_hour) / $3)::bigint * $3) AS b_epoch,
			COALESCE(SUM(requests_total), 0)::bigint,
			COALESCE(SUM(page_views), 0)::bigint,
			COALESCE(SUM(unique_visitors), 0)::int,
			COALESCE(SUM(single_downloads), 0)::bigint,
			COALESCE(SUM(zip_downloads), 0)::bigint,
			COALESCE(SUM(zip_photos_downloaded), 0)::bigint,
			COALESCE(SUM(download_bytes), 0)::bigint,
			COALESCE(MAX(peak_active_visitors), 0)::int,
			COALESCE(MAX(peak_in_flight), 0)::int,
			CASE WHEN COALESCE(SUM(latency_count), 0) > 0
			     THEN COALESCE(SUM(latency_sum_ms), 0) / SUM(latency_count)
			     ELSE 0 END AS avg_latency_ms,
			COALESCE(MAX(p95_latency_ms), 0),
			COALESCE(SUM(errors_5xx), 0)::bigint
		FROM traffic_hourly_stats
		WHERE bucket_hour >= $1 AND bucket_hour <= $2
		GROUP BY b_epoch
		ORDER BY b_epoch ASC
	`, fromUTC.UTC().Truncate(time.Hour), toUTC.UTC(), bucketSeconds)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int64]domain.TrafficBucket)
	for rows.Next() {
		var epoch int64
		var b domain.TrafficBucket
		if err := rows.Scan(
			&epoch, &b.RequestsTotal, &b.PageViews, &b.UniqueVisitors,
			&b.SingleDownloads, &b.ZIPDownloads, &b.ZIPPhotosDownloaded, &b.DownloadBytes,
			&b.PeakActiveVisitors, &b.PeakInFlight, &b.AvgLatencyMs, &b.P95LatencyMs, &b.Errors5xx,
		); err != nil {
			return nil, err
		}
		b.BucketStart = time.Unix(epoch, 0).UTC()
		b.TotalDownloads = b.SingleDownloads + b.ZIPPhotosDownloaded
		out[epoch] = b
	}
	return out, rows.Err()
}

func (r *TelemetryRepo) ListTopDownloadedPhotos(ctx context.Context, imgBase string, limit int) ([]domain.TopDownloadedPhoto, error) {
	if limit <= 0 || limit > 20 {
		limit = 6
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.id::text, p.short_code, e.title, a.title, p.thumb_path, p.download_count
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		WHERE p.processing_status = 'ready' AND p.visibility = 'public' AND p.download_count > 0
		ORDER BY p.download_count DESC, p.taken_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]domain.TopDownloadedPhoto, 0, limit)
	for rows.Next() {
		var it domain.TopDownloadedPhoto
		var thumbPath string
		if err := rows.Scan(&it.ID, &it.ShortCode, &it.EventTitle, &it.AlbumTitle, &thumbPath, &it.DownloadCount); err != nil {
			return nil, err
		}
		if len(thumbPath) > 0 {
			it.ThumbURL = imgBase + "/thumb/" + thumbPath
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

const congestionSettingKey = "congestion_alert_settings"

func (r *TelemetryRepo) LoadCongestionSettings(ctx context.Context) (domain.CongestionSettings, error) {
	def := domain.DefaultCongestionSettings()
	var raw []byte
	err := r.pool.QueryRow(ctx, `
		SELECT setting_val FROM system_runtime_settings WHERE setting_key = $1
	`, congestionSettingKey).Scan(&raw)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return def, nil
		}
		return def, err
	}
	if err := json.Unmarshal(raw, &def); err != nil {
		return domain.DefaultCongestionSettings(), nil
	}
	return def, nil
}

const monitorModeSettingKey = "council_monitor_mode"

func (r *TelemetryRepo) LoadMonitorMode(ctx context.Context) (bool, error) {
	var raw []byte
	err := r.pool.QueryRow(ctx, `
		SELECT setting_val FROM system_runtime_settings WHERE setting_key = $1
	`, monitorModeSettingKey).Scan(&raw)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	var payload struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return false, nil
	}
	return payload.Enabled, nil
}

func (r *TelemetryRepo) SaveMonitorMode(ctx context.Context, enabled bool) error {
	raw, err := json.Marshal(map[string]any{"enabled": enabled})
	if err != nil {
		return err
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO system_runtime_settings (setting_key, setting_val, updated_at)
		VALUES ($1, $2::jsonb, NOW())
		ON CONFLICT (setting_key) DO UPDATE SET
			setting_val = EXCLUDED.setting_val,
			updated_at  = NOW()
	`, monitorModeSettingKey, string(raw))
	return err
}

func (r *TelemetryRepo) SaveCongestionSettings(ctx context.Context, s domain.CongestionSettings) error {
	raw, err := json.Marshal(s)
	if err != nil {
		return err
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO system_runtime_settings (setting_key, setting_val, updated_at)
		VALUES ($1, $2::jsonb, NOW())
		ON CONFLICT (setting_key) DO UPDATE SET
			setting_val = EXCLUDED.setting_val,
			updated_at  = NOW()
	`, congestionSettingKey, string(raw))
	return err
}

// GetAdminSidebarBadges computes live pending/updated counts across admin queues in one lightweight SQL roundtrip.
func (r *TelemetryRepo) GetAdminSidebarBadges(ctx context.Context) (*domain.AdminSidebarBadges, error) {
	var b domain.AdminSidebarBadges
	err := r.pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM external_submissions WHERE status = 'pending')::bigint,
			(SELECT COUNT(*) FROM takedown_reports WHERE status = 'open')::bigint,
			(SELECT COUNT(*) FROM issue_reports WHERE status IN ('open', 'investigating'))::bigint,
			(SELECT COUNT(*) FROM image_jobs WHERE status = 'failed')::bigint,
			(SELECT COUNT(*) FROM image_jobs WHERE status IN ('queued', 'processing'))::bigint,
			(SELECT COUNT(*) FROM photos p LEFT JOIN photo_vision_index v ON v.photo_id = p.id
			 WHERE p.processing_status = 'ready' AND p.visibility = 'public'
			   AND (v.photo_id IS NULL OR v.status = 'failed'))::bigint
	`).Scan(
		&b.PendingSubmissions,
		&b.OpenTakedowns,
		&b.OpenReports,
		&b.FailedJobs,
		&b.QueuedJobs,
		&b.AIPending,
	)
	if err != nil {
		return nil, err
	}
	b.TotalAlerts = b.PendingSubmissions + b.OpenTakedowns + b.OpenReports + b.FailedJobs + b.AIPending
	return &b, nil
}
