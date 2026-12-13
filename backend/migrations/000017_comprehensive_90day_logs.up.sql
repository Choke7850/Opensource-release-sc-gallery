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

-- 000017: Comprehensive 90-Day System & User/Admin Activity Logs, Extended Health Samples, and Automated Log Backups

ALTER TABLE system_health_samples
    ADD COLUMN IF NOT EXISTS api_cpu_pct REAL NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS load_avg_1m REAL NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS go_goroutines INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS db_pool_acquired INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS db_pool_idle INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS worker_cpu_pct REAL NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS worker_mem_bytes BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gpu_util_pct REAL NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gpu_mem_used_mb INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gpu_temp_c INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS ssd_used_bytes BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS hdd_used_bytes BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS errors_4xx INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS errors_5xx INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_system_health_samples_sampled_desc
    ON system_health_samples (sampled_at DESC);

CREATE TABLE IF NOT EXISTS system_activity_logs (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    category TEXT NOT NULL DEFAULT 'http',
    severity TEXT NOT NULL DEFAULT 'info',
    action TEXT NOT NULL DEFAULT '',
    actor_type TEXT NOT NULL DEFAULT 'guest',
    actor_user_id UUID,
    actor_email TEXT NOT NULL DEFAULT '',
    actor_name TEXT NOT NULL DEFAULT '',
    actor_role TEXT NOT NULL DEFAULT '',
    visitor_key TEXT NOT NULL DEFAULT '',
    method TEXT NOT NULL DEFAULT '',
    path TEXT NOT NULL DEFAULT '',
    query_string TEXT NOT NULL DEFAULT '',
    status_code INT NOT NULL DEFAULT 0,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    bytes_sent BIGINT NOT NULL DEFAULT 0,
    ip_address TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT 'unknown',
    browser_name TEXT NOT NULL DEFAULT 'unknown',
    os_name TEXT NOT NULL DEFAULT 'unknown',
    referer TEXT NOT NULL DEFAULT '',
    request_id TEXT NOT NULL DEFAULT '',
    target_type TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    detail JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_sys_logs_created_desc ON system_activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_logs_category_created ON system_activity_logs (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_logs_severity_created ON system_activity_logs (severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_logs_actor_created ON system_activity_logs (actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sys_logs_ip_created ON system_activity_logs (ip_address, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_logs_action_created ON system_activity_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sys_logs_errors_created ON system_activity_logs (status_code, created_at DESC) WHERE status_code >= 400;

CREATE TABLE IF NOT EXISTS log_backup_runs (
    id BIGSERIAL PRIMARY KEY,
    backup_date DATE NOT NULL DEFAULT CURRENT_DATE,
    trigger_reason TEXT NOT NULL DEFAULT 'scheduled',
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    row_count BIGINT NOT NULL DEFAULT 0,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'completed',
    error_message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_log_backup_runs_created ON log_backup_runs (created_at DESC);
