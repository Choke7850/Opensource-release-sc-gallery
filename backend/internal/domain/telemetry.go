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

import "time"

type CongestionLevel string

const (
	CongestionNormal    CongestionLevel = "normal"
	CongestionBusy      CongestionLevel = "busy"
	CongestionCongested CongestionLevel = "congested"
)

type CongestionAlertMode string

const (
	AlertModeAuto           CongestionAlertMode = "auto"
	AlertModeForceCongested CongestionAlertMode = "force_congested"
	AlertModeForceBusy      CongestionAlertMode = "force_busy"
	AlertModeForceNormal    CongestionAlertMode = "force_normal"
)

type CongestionSettings struct {
	Mode                   CongestionAlertMode `json:"mode"`
	CongestedVisitors      int                 `json:"congested_visitors"`
	CongestedPingMs        float64             `json:"congested_ping_ms"`
	CongestedRPM           int                 `json:"congested_rpm"`
	BusyVisitors           int                 `json:"busy_visitors"`
	BusyPingMs             float64             `json:"busy_ping_ms"`
	CustomCongestedMessage string              `json:"custom_congested_message"`
}

func DefaultCongestionSettings() CongestionSettings {
	return CongestionSettings{
		Mode:                   AlertModeAuto,
		CongestedVisitors:      80,
		CongestedPingMs:        350,
		CongestedRPM:           240,
		BusyVisitors:           35,
		BusyPingMs:             160,
		CustomCongestedMessage: "",
	}
}

// PublicTrafficStatus is the ONLY traffic health payload exposed to public visitors.
// It intentionally excludes CPU, RAM, ports, IPs, and internal architecture details.
type PublicTrafficStatus struct {
	Level     CongestionLevel `json:"level"`
	ShowAlert bool            `json:"show_alert"`
	Title     string          `json:"title"`
	Message   string          `json:"message"`
	UpdatedAt time.Time       `json:"updated_at"`
}

type WorkerTelemetry struct {
	Status       string  `json:"status"`
	Reachable    bool    `json:"reachable"`
	PingMs       float64 `json:"ping_ms"`
	CPUPct       float64 `json:"cpu_pct"`
	MemUsedBytes uint64  `json:"mem_used_bytes"`
	MemMaxBytes  uint64  `json:"mem_max_bytes"`
	GPUName      string  `json:"gpu_name,omitempty"`
	GPUUtilPct   float64 `json:"gpu_util_pct"`
	GPUMemUsedMB int     `json:"gpu_mem_used_mb"`
	GPUMemTotMB  int     `json:"gpu_mem_total_mb"`
	GPUTempC     int     `json:"gpu_temp_c"`
	GPUAvailable bool    `json:"gpu_available"`
}

type SystemLiveMetrics struct {
	SampledAt            time.Time       `json:"sampled_at"`
	UptimeSeconds        int64           `json:"uptime_seconds"`
	CongestionLevel      CongestionLevel `json:"congestion_level"`
	CongestionReason     string          `json:"congestion_reason"`
	CPUCores             int             `json:"cpu_cores"`
	HostCPUPct           float64         `json:"host_cpu_pct"`
	ContainerCPUPct      float64         `json:"container_cpu_pct"`
	LoadAvg1             float64         `json:"load_avg_1"`
	LoadAvg5             float64         `json:"load_avg_5"`
	LoadAvg15            float64         `json:"load_avg_15"`
	HostRAMTotalBytes    uint64          `json:"host_ram_total_bytes"`
	HostRAMUsedBytes     uint64          `json:"host_ram_used_bytes"`
	HostRAMAvailBytes    uint64          `json:"host_ram_avail_bytes"`
	HostRAMPct           float64         `json:"host_ram_pct"`
	ContainerRAMBytes    uint64          `json:"container_ram_bytes"`
	ContainerRAMMaxBytes uint64          `json:"container_ram_max_bytes"`
	GoHeapAllocBytes     uint64          `json:"go_heap_alloc_bytes"`
	GoSysBytes           uint64          `json:"go_sys_bytes"`
	GoGoroutines         int             `json:"go_goroutines"`
	GoNumGC              uint32          `json:"go_num_gc"`
	NetRxBps             uint64          `json:"net_rx_bps"`
	NetTxBps             uint64          `json:"net_tx_bps"`
	NetRxTotalBytes      uint64          `json:"net_rx_total_bytes"`
	NetTxTotalBytes      uint64          `json:"net_tx_total_bytes"`
	DBPingMs             float64         `json:"db_ping_ms"`
	WorkerPingMs         float64         `json:"worker_ping_ms"`
	WANPingMs            float64         `json:"wan_ping_ms"`
	WANReachable         bool            `json:"wan_reachable"`
	APIAvgMs             float64         `json:"api_avg_ms"`
	APIP95Ms             float64         `json:"api_p95_ms"`
	DBPoolAcquired       int32           `json:"db_pool_acquired"`
	DBPoolIdle           int32           `json:"db_pool_idle"`
	DBPoolTotal          int32           `json:"db_pool_total"`
	DBPoolMax            int32           `json:"db_pool_max"`
	ActiveVisitors       int             `json:"active_visitors"`
	ActivePublicVisitors int             `json:"active_public_visitors"`
	ActiveAdminVisitors  int             `json:"active_admin_visitors"`
	RequestsPerMin       int64           `json:"requests_per_min"`
	DownloadsPerMin      int64           `json:"downloads_per_min"`
	InFlightRequests     int64           `json:"in_flight_requests"`
	ActiveZIPStreams     int64           `json:"active_zip_streams"`
	MaxZIPStreams        int             `json:"max_zip_streams"`
	Errors5xxLastMin     int64           `json:"errors_5xx_last_min"`
	Worker               WorkerTelemetry `json:"worker"`
	SSDMedia             DiskUsage       `json:"ssd_media"`
	HDDOriginals         DiskUsage       `json:"hdd_originals"`
}

type TrafficBucket struct {
	BucketStart         time.Time `json:"bucket_start"`
	Label               string    `json:"label"`
	RequestsTotal       int64     `json:"requests_total"`
	PageViews           int64     `json:"page_views"`
	UniqueVisitors      int       `json:"unique_visitors"`
	SingleDownloads     int64     `json:"single_downloads"`
	ZIPDownloads        int64     `json:"zip_downloads"`
	ZIPPhotosDownloaded int64     `json:"zip_photos_downloaded"`
	TotalDownloads      int64     `json:"total_downloads"`
	DownloadBytes       int64     `json:"download_bytes"`
	PeakActiveVisitors  int       `json:"peak_active_visitors"`
	PeakInFlight        int       `json:"peak_in_flight"`
	AvgLatencyMs        float64   `json:"avg_latency_ms"`
	P95LatencyMs        float64   `json:"p95_latency_ms"`
	Errors4xx           int64     `json:"errors_4xx"`
	Errors5xx           int64     `json:"errors_5xx"`
}

type TrafficSummaryTotals struct {
	RequestsTotal       int64   `json:"requests_total"`
	PageViews           int64   `json:"page_views"`
	PeakActiveVisitors  int     `json:"peak_active_visitors"`
	SingleDownloads     int64   `json:"single_downloads"`
	ZIPDownloads        int64   `json:"zip_downloads"`
	ZIPPhotosDownloaded int64   `json:"zip_photos_downloaded"`
	TotalDownloads      int64   `json:"total_downloads"`
	DownloadBytes       int64   `json:"download_bytes"`
	AvgLatencyMs        float64 `json:"avg_latency_ms"`
	Errors4xx           int64   `json:"errors_4xx"`
	Errors5xx           int64   `json:"errors_5xx"`
}

type HealthSamplePoint struct {
	SampledAt        time.Time       `json:"sampled_at"`
	Label            string          `json:"label,omitempty"`
	CPUPct           float64         `json:"cpu_pct"`
	APICPUPct        float64         `json:"api_cpu_pct"`
	APIMemBytes      int64           `json:"api_mem_bytes"`
	LoadAvg1         float64         `json:"load_avg_1m"`
	RAMPct           float64         `json:"ram_pct"`
	GoGoroutines     int             `json:"go_goroutines"`
	DBPoolAcquired   int             `json:"db_pool_acquired"`
	DBPoolIdle       int             `json:"db_pool_idle"`
	NetRxBps         int64           `json:"net_rx_bps"`
	NetTxBps         int64           `json:"net_tx_bps"`
	DBPingMs         float64         `json:"db_ping_ms"`
	WorkerPingMs     float64         `json:"worker_ping_ms"`
	WANPingMs        float64         `json:"wan_ping_ms"`
	APIAvgMs         float64         `json:"api_avg_ms"`
	APIP95Ms         float64         `json:"api_p95_ms"`
	ActiveVisitors   int             `json:"active_visitors"`
	InFlightRequests int             `json:"in_flight_requests"`
	ActiveZIPStreams int             `json:"active_zip_streams"`
	WorkerCPUPct     float64         `json:"worker_cpu_pct"`
	WorkerMemBytes   int64           `json:"worker_mem_bytes"`
	GPUUtilPct       float64         `json:"gpu_util_pct"`
	GPUMemUsedMB     int             `json:"gpu_mem_used_mb"`
	GPUTempC         int             `json:"gpu_temp_c"`
	Errors4xx        int             `json:"errors_4xx"`
	Errors5xx        int             `json:"errors_5xx"`
	CongestionLevel  CongestionLevel `json:"congestion_level"`
}

type TopDownloadedPhoto struct {
	ID            string `json:"id"`
	ShortCode     string `json:"short_code"`
	EventTitle    string `json:"event_title"`
	AlbumTitle    string `json:"album_title"`
	ThumbURL      string `json:"thumb_url"`
	DownloadCount int    `json:"download_count"`
}

type AdminTelemetryOverview struct {
	Range         string               `json:"range"`
	FromAt        time.Time            `json:"from_at"`
	ToAt          time.Time            `json:"to_at"`
	BucketSeconds int64                `json:"bucket_seconds"`
	SamplePoints  int                  `json:"sample_points"`
	IsCustomRange bool                 `json:"is_custom_range,omitempty"`
	Live          SystemLiveMetrics    `json:"live"`
	PublicStatus  PublicTrafficStatus  `json:"public_status"`
	Settings      CongestionSettings   `json:"settings"`
	Totals        TrafficSummaryTotals `json:"totals"`
	TrafficSeries []TrafficBucket      `json:"traffic_series"`
	HealthHistory []HealthSamplePoint  `json:"health_history"`
	TopDownloaded []TopDownloadedPhoto `json:"top_downloaded"`
	Analytics     *RangeAnalytics      `json:"analytics,omitempty"`
	Retention     *LogRetentionSummary `json:"retention,omitempty"`
}

// AdminSidebarBadges powers the real-time red dot / numeric update badges behind Admin Sidebar items.
type AdminSidebarBadges struct {
	PendingSubmissions int64 `json:"pending_submissions"`
	OpenTakedowns      int64 `json:"open_takedowns"`
	OpenReports        int64 `json:"open_reports"`
	FailedJobs         int64 `json:"failed_jobs"`
	QueuedJobs         int64 `json:"queued_jobs"`
	AIPending          int64 `json:"ai_pending"`
	TotalAlerts        int64 `json:"total_alerts"`
}
