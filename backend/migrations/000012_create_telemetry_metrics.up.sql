-- ==============================================================================
-- SC Gallery Open-Source / Source-Available Edition
-- Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
-- License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
-- Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
-- Commercial Licensing & Inquiries:
--   Email: choke16614@gmail.com | toolscenter.co@gmail.com
--   Web: https://www.toolscenter.co | https://www.toolscenter.site
--   Fastwork: https://fastwork.com/user/tool
--   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
--   GitHub: https://github.com/Choke7850
-- ==============================================================================

-- 000012_create_telemetry_metrics.up.sql
-- Persistent hourly traffic/download density statistics, 1-minute system health samples, and congestion alert settings

CREATE TABLE IF NOT EXISTS traffic_hourly_stats (
    bucket_hour            TIMESTAMPTZ PRIMARY KEY,
    requests_total         BIGINT NOT NULL DEFAULT 0,
    page_views             BIGINT NOT NULL DEFAULT 0,
    unique_visitors        INTEGER NOT NULL DEFAULT 0,
    single_downloads       BIGINT NOT NULL DEFAULT 0,
    zip_downloads          BIGINT NOT NULL DEFAULT 0,
    zip_photos_downloaded  BIGINT NOT NULL DEFAULT 0,
    download_bytes         BIGINT NOT NULL DEFAULT 0,
    peak_active_visitors   INTEGER NOT NULL DEFAULT 0,
    peak_in_flight         INTEGER NOT NULL DEFAULT 0,
    latency_sum_ms         DOUBLE PRECISION NOT NULL DEFAULT 0,
    latency_count          BIGINT NOT NULL DEFAULT 0,
    p95_latency_ms         DOUBLE PRECISION NOT NULL DEFAULT 0,
    errors_5xx             BIGINT NOT NULL DEFAULT 0,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_traffic_hourly_stats_bucket_desc
    ON traffic_hourly_stats (bucket_hour DESC);

CREATE TABLE IF NOT EXISTS system_health_samples (
    sampled_at          TIMESTAMPTZ PRIMARY KEY,
    cpu_pct             DOUBLE PRECISION NOT NULL DEFAULT 0,
    ram_used_bytes      BIGINT NOT NULL DEFAULT 0,
    ram_total_bytes     BIGINT NOT NULL DEFAULT 0,
    api_mem_bytes       BIGINT NOT NULL DEFAULT 0,
    net_rx_bps          BIGINT NOT NULL DEFAULT 0,
    net_tx_bps          BIGINT NOT NULL DEFAULT 0,
    db_ping_ms          DOUBLE PRECISION NOT NULL DEFAULT 0,
    worker_ping_ms      DOUBLE PRECISION NOT NULL DEFAULT 0,
    wan_ping_ms         DOUBLE PRECISION NOT NULL DEFAULT 0,
    api_avg_ms          DOUBLE PRECISION NOT NULL DEFAULT 0,
    api_p95_ms          DOUBLE PRECISION NOT NULL DEFAULT 0,
    active_visitors     INTEGER NOT NULL DEFAULT 0,
    in_flight_requests  INTEGER NOT NULL DEFAULT 0,
    active_zip_streams  INTEGER NOT NULL DEFAULT 0,
    congestion_level    TEXT NOT NULL DEFAULT 'normal' CHECK (congestion_level IN ('normal', 'busy', 'congested'))
);

CREATE INDEX IF NOT EXISTS idx_system_health_samples_desc
    ON system_health_samples (sampled_at DESC);

CREATE TABLE IF NOT EXISTS system_runtime_settings (
    setting_key  TEXT PRIMARY KEY,
    setting_val  JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
