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

package domain

import (
	"time"

	"github.com/google/uuid"
)

type SystemActivityLog struct {
	ID          int64          `json:"id"`
	CreatedAt   time.Time      `json:"created_at"`
	Category    string         `json:"category"`
	Severity    string         `json:"severity"`
	Action      string         `json:"action"`
	ActorType   string         `json:"actor_type"`
	ActorUserID *uuid.UUID     `json:"actor_user_id,omitempty"`
	ActorEmail  string         `json:"actor_email,omitempty"`
	ActorName   string         `json:"actor_name,omitempty"`
	ActorRole   string         `json:"actor_role,omitempty"`
	VisitorKey  string         `json:"visitor_key,omitempty"`
	Method      string         `json:"method,omitempty"`
	Path        string         `json:"path,omitempty"`
	QueryString string         `json:"query_string,omitempty"`
	StatusCode  int            `json:"status_code"`
	LatencyMs   float64        `json:"latency_ms"`
	BytesSent   int64          `json:"bytes_sent"`
	IPAddress   string         `json:"ip_address,omitempty"`
	UserAgent   string         `json:"user_agent,omitempty"`
	DeviceType  string         `json:"device_type,omitempty"`
	BrowserName string         `json:"browser_name,omitempty"`
	OSName      string         `json:"os_name,omitempty"`
	Referer     string         `json:"referer,omitempty"`
	RequestID   string         `json:"request_id,omitempty"`
	TargetType  string         `json:"target_type,omitempty"`
	TargetID    string         `json:"target_id,omitempty"`
	Detail      map[string]any `json:"detail,omitempty"`
}

type ActivityLogFilter struct {
	Since     time.Time
	Category  string
	Severity  string
	Actor     string
	IP        string
	Action    string
	Query     string
	StatusMin int
	BeforeID  int64
	Limit     int
}

type TrackedUserSummary struct {
	ActorKey      string     `json:"actor_key"`
	ActorType     string     `json:"actor_type"`
	UserID        *uuid.UUID `json:"user_id,omitempty"`
	DisplayName   string     `json:"display_name"`
	Email         string     `json:"email,omitempty"`
	Role          string     `json:"role"`
	VisitorKey    string     `json:"visitor_key,omitempty"`
	TotalEvents   int64      `json:"total_events"`
	PageViews     int64      `json:"page_views"`
	Downloads     int64      `json:"downloads"`
	LikesFavs     int64      `json:"likes_favs"`
	AdminActions  int64      `json:"admin_actions"`
	ErrorCount    int64      `json:"error_count"`
	AvgLatencyMs  float64    `json:"avg_latency_ms"`
	TotalBytes    int64      `json:"total_bytes"`
	LastIP        string     `json:"last_ip"`
	LastDevice    string     `json:"last_device"`
	LastBrowser   string     `json:"last_browser"`
	LastOS        string     `json:"last_os"`
	LastAction    string     `json:"last_action"`
	LastPath      string     `json:"last_path"`
	FirstSeenAt   time.Time  `json:"first_seen_at"`
	LastSeenAt    time.Time  `json:"last_seen_at"`
}

type EndpointMetric struct {
	Method       string  `json:"method"`
	Path         string  `json:"path"`
	Count        int64   `json:"count"`
	AvgLatencyMs float64 `json:"avg_latency_ms"`
	P95LatencyMs float64 `json:"p95_latency_ms"`
	Error4xx     int64   `json:"error_4xx"`
	Error5xx     int64   `json:"error_5xx"`
	TotalBytes   int64   `json:"total_bytes"`
}

type BreakdownItem struct {
	Label string `json:"label"`
	Count int64  `json:"count"`
}

type StatusCodeBreakdown struct {
	OK2xx      int64 `json:"ok_2xx"`
	Redir3xx   int64 `json:"redir_3xx"`
	Client4xx  int64 `json:"client_4xx"`
	Server5xx  int64 `json:"server_5xx"`
	RateLimit  int64 `json:"rate_limit_429"`
}

type LogBackupRun struct {
	ID            int64     `json:"id"`
	BackupDate    string    `json:"backup_date"`
	TriggerReason string    `json:"trigger_reason"`
	Filename      string    `json:"filename"`
	FilePath      string    `json:"-"`
	PeriodStart   time.Time `json:"period_start"`
	PeriodEnd     time.Time `json:"period_end"`
	RowCount      int64     `json:"row_count"`
	FileSizeBytes int64     `json:"file_size_bytes"`
	SHA256        string    `json:"sha256"`
	Status        string    `json:"status"`
	ErrorMessage  string    `json:"error_message,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type LogRetentionSummary struct {
	RetentionDays       int        `json:"retention_days"`
	ActivityLogRows     int64      `json:"activity_log_rows"`
	HealthSampleRows    int64      `json:"health_sample_rows"`
	AuditLogRows        int64      `json:"audit_log_rows"`
	TotalLogBytesDB     int64      `json:"total_log_bytes_db"`
	OldestActivityLogAt *time.Time `json:"oldest_activity_log_at,omitempty"`
	BackupCount         int64      `json:"backup_count"`
	BackupTotalBytes    int64      `json:"backup_total_bytes"`
	LastBackupAt        *time.Time `json:"last_backup_at,omitempty"`
	LastBackupStatus    string     `json:"last_backup_status,omitempty"`
	BackupScheduleLabel string     `json:"backup_schedule_label"`
}

type RangeAnalytics struct {
	StatusCodes       StatusCodeBreakdown `json:"status_codes"`
	Endpoints         []EndpointMetric    `json:"endpoints"`
	Devices           []BreakdownItem     `json:"devices"`
	Browsers          []BreakdownItem     `json:"browsers"`
	OperatingSystems  []BreakdownItem     `json:"operating_systems"`
	Categories        []BreakdownItem     `json:"categories"`
	UniqueLoggedUsers int64               `json:"unique_logged_users"`
	UniqueIPs         int64               `json:"unique_ips"`
	TotalLogEvents    int64               `json:"total_log_events"`
}
