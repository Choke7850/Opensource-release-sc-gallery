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

package service

import (
	"bufio"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net"
	"net/http"
	"os"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

type reqSample struct {
	at        time.Time
	latencyMs float64
	is4xx     bool
	is5xx     bool
}

type TelemetryService struct {
	cfg      *config.Config
	pool     *pgxpool.Pool
	repo     *repository.TelemetryRepo
	fs       *storage.TieredFS
	log      *slog.Logger
	actLogs  *ActivityLogService
	started  time.Time
	client   *http.Client
	loc      *time.Location
	keyBytes []byte

	inFlight    atomic.Int64
	activeZIPs  atomic.Int64
	stopCh      chan struct{}
	stopOnce    sync.Once

	mu                    sync.Mutex
	settings              domain.CongestionSettings
	live                  domain.SystemLiveMetrics
	activeVisitorMap      map[string]time.Time
	activeAdminVisitorMap map[string]time.Time
	hourlyVisitorMap      map[string]struct{}
	hourlyBucketStart time.Time
	recentReqs        []reqSample
	recentDownloads   []time.Time
	pendingDelta      repository.HourlyStatDelta

	prevCPUTotal    uint64
	prevCPUIdle     uint64
	prevCgroupUsec  uint64
	prevCgroupAt    time.Time
	prevNetRx       uint64
	prevNetTx       uint64
	prevNetAt       time.Time
	lastSampleSaved time.Time
	lastPruned      time.Time
}

func NewTelemetryService(
	cfg *config.Config,
	pool *pgxpool.Pool,
	repo *repository.TelemetryRepo,
	fs *storage.TieredFS,
	log *slog.Logger,
) *TelemetryService {
	loc, err := time.LoadLocation(cfg.AppTimezone)
	if err != nil {
		loc = time.FixedZone("Asia/Bangkok", 7*3600)
	}
	now := time.Now().UTC()
	ts := &TelemetryService{
		cfg:               cfg,
		pool:              pool,
		repo:              repo,
		fs:                fs,
		log:               log,
		started:           now,
		client:            &http.Client{Timeout: 2500 * time.Millisecond},
		loc:               loc,
		keyBytes:          cfg.SessionHMACKey,
		stopCh:            make(chan struct{}),
		settings:              domain.DefaultCongestionSettings(),
		activeVisitorMap:      make(map[string]time.Time),
		activeAdminVisitorMap: make(map[string]time.Time),
		hourlyVisitorMap:      make(map[string]struct{}),
		hourlyBucketStart: now.Truncate(time.Hour),
		pendingDelta:      repository.HourlyStatDelta{BucketHour: now.Truncate(time.Hour)},
		live: domain.SystemLiveMetrics{
			SampledAt:       now,
			CongestionLevel: domain.CongestionNormal,
			CPUCores:        runtime.NumCPU(),
			MaxZIPStreams:   cfg.BulkZIPMaxConcurrent,
		},
	}

	// Load saved congestion alert settings from DB (non-fatal)
	loadCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	if loaded, err := repo.LoadCongestionSettings(loadCtx); err == nil {
		ts.settings = loaded
	}
	cancel()

	// Take an initial baseline reading immediately
	ts.collectOnce(context.Background())

	go ts.backgroundLoop()
	return ts
}

func (s *TelemetryService) Shutdown() {
	s.stopOnce.Do(func() {
		close(s.stopCh)
	})
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	s.flushHourlyDelta(ctx)
}

func (s *TelemetryService) SetActivityLogService(act *ActivityLogService) {
	s.actLogs = act
}

func (s *TelemetryService) ActivityLogs() *ActivityLogService {
	return s.actLogs
}

func (s *TelemetryService) VisitorKey(clientIP, userAgent string) string {
	if len(clientIP) == 0 {
		return ""
	}
	return s.visitorFingerprint(clientIP, userAgent)
}

func (s *TelemetryService) backgroundLoop() {
	probeTicker := time.NewTicker(5 * time.Second)
	flushTicker := time.NewTicker(15 * time.Second)
	defer probeTicker.Stop()
	defer flushTicker.Stop()

	for {
		select {
		case <-s.stopCh:
			return
		case <-probeTicker.C:
			ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
			s.collectOnce(ctx)
			cancel()
		case <-flushTicker.C:
			ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
			s.flushHourlyDelta(ctx)
			cancel()
		}
	}
}

func (s *TelemetryService) visitorFingerprint(clientIP, _ string) string {
	// Hash strictly by clientIP (ignoring spoofable User-Agent) so a single IP cannot
	// inflate active visitor metrics, exhaust hourlyVisitorMap, or trigger congestion alerts.
	mac := hmac.New(sha256.New, s.keyBytes)
	_, _ = mac.Write([]byte("scphoto-visitor-ip-v2:"))
	_, _ = mac.Write([]byte(clientIP))
	return hex.EncodeToString(mac.Sum(nil))[:24]
}

// TrackRequestBegin increments in-flight count and returns a completion callback.
// Separates Public Gallery active visitors & API latency from Admin Portal traffic and long-running
// file upload/ZIP transfer streams so uploads never inflate public P95 ping or trigger false congestion alerts.
func (s *TelemetryService) TrackRequestBegin(clientIP, userAgent, host, path, method string) func(status int, dur time.Duration) {
	now := time.Now().UTC()
	isHealthOrTelemetry := strings.HasPrefix(path, "/api/v1/health") ||
		strings.HasPrefix(path, "/api/v1/status/traffic") ||
		strings.HasPrefix(path, "/api/v1/admin/telemetry")

	cleanHost := strings.ToLower(strings.TrimSpace(host))
	if colon := strings.IndexByte(cleanHost, ':'); colon >= 0 {
		cleanHost = cleanHost[:colon]
	}
	isAdminTraffic := strings.HasPrefix(path, "/api/v1/admin") ||
		strings.HasPrefix(path, "/api/v1/uploads") ||
		strings.HasPrefix(path, "/api/v1/photographer") ||
		(len(s.cfg.GalleryAdminHost) > 0 && security.SecureEqualFold(cleanHost, s.cfg.GalleryAdminHost))

	// Exclude long-running binary uploads/streams from API P95 latency & in-flight congestion checks
	isLongTransfer := strings.HasPrefix(path, "/api/v1/uploads") ||
		strings.HasPrefix(path, "/api/v1/submit/") ||
		strings.HasPrefix(path, "/api/v1/downloads/zip") ||
		strings.HasPrefix(path, "/api/v1/reports/video") ||
		(path == "/api/v1/reports" && method == http.MethodPost)

	trackPublicInFlight := !isHealthOrTelemetry && !isAdminTraffic && !isLongTransfer
	var curInFlight int64
	if trackPublicInFlight {
		curInFlight = s.inFlight.Add(1)
	}

	var visitorKey string
	if len(clientIP) > 0 {
		visitorKey = s.visitorFingerprint(clientIP, userAgent)
	}

	isPageView := !isAdminTraffic && method == http.MethodGet && (path == "/api/v1/photos" || path == "/api/v1/events")

	return func(status int, dur time.Duration) {
		if trackPublicInFlight {
			s.inFlight.Add(-1)
		}
		if isHealthOrTelemetry {
			// Still record live admin presence when admins monitor /admin/health without inflating public metrics
			if isAdminTraffic && len(visitorKey) > 0 && strings.HasPrefix(path, "/api/v1/admin/telemetry") {
				s.mu.Lock()
				s.activeAdminVisitorMap[visitorKey] = now
				s.mu.Unlock()
			}
			return
		}
		latMs := float64(dur.Microseconds()) / 1000.0
		is4xx := status >= 400 && status < 500
		is5xx := status >= 500
		bucketHour := now.Truncate(time.Hour)

		s.mu.Lock()
		defer s.mu.Unlock()

		// Roll over hourly visitor set if hour changed
		if !s.hourlyBucketStart.Equal(bucketHour) {
			s.hourlyVisitorMap = make(map[string]struct{})
			s.hourlyBucketStart = bucketHour
			s.pendingDelta.BucketHour = bucketHour
		}

		if len(visitorKey) > 0 {
			if isAdminTraffic {
				if len(s.activeAdminVisitorMap) < 2000 {
					s.activeAdminVisitorMap[visitorKey] = now
				}
			} else {
				if len(s.activeVisitorMap) < 25000 {
					s.activeVisitorMap[visitorKey] = now
				}
				if len(s.hourlyVisitorMap) < 50000 {
					s.hourlyVisitorMap[visitorKey] = struct{}{}
				}
			}
		}

		// Record API latency/RPM samples ONLY for normal public API requests (never uploads/streams/admin)
		if !isAdminTraffic && !isLongTransfer {
			s.recentReqs = append(s.recentReqs, reqSample{at: now, latencyMs: latMs, is4xx: is4xx, is5xx: is5xx})
			if len(s.recentReqs) > 8000 {
				s.recentReqs = s.recentReqs[len(s.recentReqs)-4000:]
			}
			s.pendingDelta.LatencySumMs += latMs
			s.pendingDelta.LatencyCount++
		}

		s.pendingDelta.RequestsDelta++
		if isPageView {
			s.pendingDelta.PageViewsDelta++
		}
		if is5xx {
			s.pendingDelta.Errors5xxDelta++
		}
		if int(curInFlight) > s.pendingDelta.PeakInFlight {
			s.pendingDelta.PeakInFlight = int(curInFlight)
		}
		activeCount := len(s.activeVisitorMap)
		if activeCount > s.pendingDelta.PeakActiveVisitors {
			s.pendingDelta.PeakActiveVisitors = activeCount
		}
		if len(s.hourlyVisitorMap) > s.pendingDelta.UniqueVisitorsCount {
			s.pendingDelta.UniqueVisitorsCount = len(s.hourlyVisitorMap)
		}
	}
}

func (s *TelemetryService) RecordSingleDownload(bytesSize int64) {
	now := time.Now().UTC()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recentDownloads = append(s.recentDownloads, now)
	if len(s.recentDownloads) > 5000 {
		s.recentDownloads = s.recentDownloads[len(s.recentDownloads)-2500:]
	}
	s.pendingDelta.SingleDownloads++
	if bytesSize > 0 {
		s.pendingDelta.DownloadBytes += bytesSize
	}
}

func (s *TelemetryService) BeginZIPStream() func(photoCount int, totalBytes int64) {
	s.activeZIPs.Add(1)
	return func(photoCount int, totalBytes int64) {
		s.activeZIPs.Add(-1)
		if photoCount < 1 {
			return
		}
		now := time.Now().UTC()
		s.mu.Lock()
		defer s.mu.Unlock()
		s.recentDownloads = append(s.recentDownloads, now)
		s.pendingDelta.ZIPDownloads++
		s.pendingDelta.ZIPPhotosDownloaded += int64(photoCount)
		if totalBytes > 0 {
			s.pendingDelta.DownloadBytes += totalBytes
		}
	}
}

func (s *TelemetryService) flushHourlyDelta(ctx context.Context) {
	s.mu.Lock()
	delta := s.pendingDelta
	nowHour := time.Now().UTC().Truncate(time.Hour)
	if delta.BucketHour.IsZero() {
		delta.BucketHour = nowHour
	}
	// Snapshot p95 from live metrics
	if s.live.APIP95Ms > delta.P95LatencyMs {
		delta.P95LatencyMs = s.live.APIP95Ms
	}
	hasData := delta.RequestsDelta > 0 ||
		delta.PageViewsDelta > 0 ||
		delta.SingleDownloads > 0 ||
		delta.ZIPDownloads > 0 ||
		delta.UniqueVisitorsCount > 0 ||
		delta.PeakActiveVisitors > 0

	// Reset cumulative deltas (keep bucket hour and current unique visitor baseline)
	s.pendingDelta = repository.HourlyStatDelta{
		BucketHour:          nowHour,
		UniqueVisitorsCount: len(s.hourlyVisitorMap),
	}
	s.mu.Unlock()

	if !hasData {
		return
	}
	if err := s.repo.UpsertHourlyDelta(ctx, delta); err != nil {
		s.log.Warn("failed flushing hourly traffic telemetry", "error", err.Error())
	}
}

func (s *TelemetryService) collectOnce(ctx context.Context) {
	now := time.Now().UTC()

	// 1. DB Ping
	dbStart := time.Now()
	dbErr := s.pool.Ping(ctx)
	dbPingMs := float64(time.Since(dbStart).Microseconds()) / 1000.0
	if dbErr != nil {
		dbPingMs = 9999
	}

	// 2. Worker Ping & Resource/GPU Telemetry
	workerTele := s.probeWorker(ctx)

	// 3. WAN External TCP Ping (Cloudflare DNS 1.1.1.1:53)
	wanPingMs, wanOK := probeTCPPing("1.1.1.1:53", 1500*time.Millisecond)

	// 4. Linux /proc & cgroup CPU, RAM, Network
	cpuTotal, cpuIdle, okProcCPU := readProcStatCPU()
	cgroupUsec, cgroupQuotaCores := readCgroupCPU()
	l1, l5, l15 := readLoadAvg()
	ramTotal, ramAvail := readProcMemInfo()
	ramUsed := uint64(0)
	if ramTotal >= ramAvail {
		ramUsed = ramTotal - ramAvail
	}
	ramPct := 0.0
	if ramTotal > 0 {
		ramPct = (float64(ramUsed) / float64(ramTotal)) * 100.0
	}
	cgMemCur, cgMemMax := readCgroupMemory()
	netRx, netTx := readProcNetDev()

	var memStats runtime.MemStats
	runtime.ReadMemStats(&memStats)

	// 5. Disk usage (SSD Primary SSD mounted at thumb/ & HDD Originals)
	ssdDisk := storage.StatDiskUsage(s.fs.ThumbDir())
	hddDisk := storage.StatDiskUsage(s.fs.OriginalsDir())

	// 6. DB Pool Stats
	poolStat := s.pool.Stat()

	s.mu.Lock()

	// Compute CPU deltas
	sysCPUPct := 0.0
	if okProcCPU && s.prevCPUTotal > 0 && cpuTotal > s.prevCPUTotal {
		dTotal := cpuTotal - s.prevCPUTotal
		dIdle := uint64(0)
		if cpuIdle >= s.prevCPUIdle {
			dIdle = cpuIdle - s.prevCPUIdle
		}
		if dTotal > 0 {
			sysCPUPct = (float64(dTotal-dIdle) / float64(dTotal)) * 100.0
		}
	}
	if okProcCPU {
		s.prevCPUTotal = cpuTotal
		s.prevCPUIdle = cpuIdle
	}

	containerCPUPct := 0.0
	if cgroupUsec > 0 && !s.prevCgroupAt.IsZero() && cgroupUsec >= s.prevCgroupUsec {
		dtUsec := float64(now.Sub(s.prevCgroupAt).Microseconds())
		if dtUsec > 0 {
			cores := cgroupQuotaCores
			if cores <= 0 {
				cores = float64(runtime.NumCPU())
			}
			containerCPUPct = (float64(cgroupUsec-s.prevCgroupUsec) / (dtUsec * cores)) * 100.0
			if containerCPUPct > 100 {
				containerCPUPct = 100
			}
		}
	}
	if cgroupUsec > 0 {
		s.prevCgroupUsec = cgroupUsec
		s.prevCgroupAt = now
	}

	// Compute Network BPS
	var rxBps, txBps uint64
	if !s.prevNetAt.IsZero() {
		dtSec := now.Sub(s.prevNetAt).Seconds()
		if dtSec > 0.2 {
			if netRx >= s.prevNetRx {
				rxBps = uint64(float64(netRx-s.prevNetRx) / dtSec)
			}
			if netTx >= s.prevNetTx {
				txBps = uint64(float64(netTx-s.prevNetTx) / dtSec)
			}
		}
	}
	s.prevNetRx = netRx
	s.prevNetTx = netTx
	s.prevNetAt = now

	// Prune active public & admin visitors (> 3 min) and rolling 60s request/download windows
	visitorCutoff := now.Add(-3 * time.Minute)
	for k, seenAt := range s.activeVisitorMap {
		if seenAt.Before(visitorCutoff) {
			delete(s.activeVisitorMap, k)
		}
	}
	for k, seenAt := range s.activeAdminVisitorMap {
		if seenAt.Before(visitorCutoff) {
			delete(s.activeAdminVisitorMap, k)
		}
	}
	activeVisitors := len(s.activeVisitorMap)
	activeAdminVisitors := len(s.activeAdminVisitorMap)

	minCutoff := now.Add(-60 * time.Second)
	keptReqs := s.recentReqs[:0]
	latencies := make([]float64, 0, len(s.recentReqs))
	var latSum float64
	var err4xxCount int64
	var err5xxCount int64
	for _, rs := range s.recentReqs {
		if !rs.at.Before(minCutoff) {
			keptReqs = append(keptReqs, rs)
			latencies = append(latencies, rs.latencyMs)
			latSum += rs.latencyMs
			if rs.is4xx {
				err4xxCount++
			}
			if rs.is5xx {
				err5xxCount++
			}
		}
	}
	s.recentReqs = keptReqs

	keptDLs := s.recentDownloads[:0]
	for _, dt := range s.recentDownloads {
		if !dt.Before(minCutoff) {
			keptDLs = append(keptDLs, dt)
		}
	}
	s.recentDownloads = keptDLs

	rpm := int64(len(keptReqs))
	dpm := int64(len(keptDLs))
	apiAvgMs := 0.0
	apiP95Ms := 0.0
	if len(latencies) > 0 {
		apiAvgMs = latSum / float64(len(latencies))
		sort.Float64s(latencies)
		p95Idx := int(math.Ceil(0.95*float64(len(latencies)))) - 1
		if p95Idx < 0 {
			p95Idx = 0
		}
		if p95Idx >= len(latencies) {
			p95Idx = len(latencies) - 1
		}
		apiP95Ms = latencies[p95Idx]
	}

	inFlight := s.inFlight.Load()
	activeZIPs := s.activeZIPs.Load()
	settings := s.settings

	level, reason := evaluateCongestion(
		settings, activeVisitors, rpm, inFlight, activeZIPs, s.cfg.BulkZIPMaxConcurrent,
		apiP95Ms, dbPingMs, wanPingMs, sysCPUPct, ramPct,
	)

	snapshot := domain.SystemLiveMetrics{
		SampledAt:            now,
		UptimeSeconds:        int64(now.Sub(s.started).Seconds()),
		CongestionLevel:      level,
		CongestionReason:     reason,
		CPUCores:             runtime.NumCPU(),
		HostCPUPct:           round1(sysCPUPct),
		ContainerCPUPct:      round1(containerCPUPct),
		LoadAvg1:             round2(l1),
		LoadAvg5:             round2(l5),
		LoadAvg15:            round2(l15),
		HostRAMTotalBytes:    ramTotal,
		HostRAMUsedBytes:     ramUsed,
		HostRAMAvailBytes:    ramAvail,
		HostRAMPct:           round1(ramPct),
		ContainerRAMBytes:    cgMemCur,
		ContainerRAMMaxBytes: cgMemMax,
		GoHeapAllocBytes:     memStats.HeapAlloc,
		GoSysBytes:           memStats.Sys,
		GoGoroutines:         runtime.NumGoroutine(),
		GoNumGC:              memStats.NumGC,
		NetRxBps:             rxBps,
		NetTxBps:             txBps,
		NetRxTotalBytes:      netRx,
		NetTxTotalBytes:      netTx,
		DBPingMs:             round1(dbPingMs),
		WorkerPingMs:         round1(workerTele.PingMs),
		WANPingMs:            round1(wanPingMs),
		WANReachable:         wanOK,
		APIAvgMs:             round1(apiAvgMs),
		APIP95Ms:             round1(apiP95Ms),
		DBPoolAcquired:       poolStat.AcquiredConns(),
		DBPoolIdle:           poolStat.IdleConns(),
		DBPoolTotal:          poolStat.TotalConns(),
		DBPoolMax:            poolStat.MaxConns(),
		ActiveVisitors:       activeVisitors,
		ActivePublicVisitors: activeVisitors,
		ActiveAdminVisitors:  activeAdminVisitors,
		RequestsPerMin:       rpm,
		DownloadsPerMin:      dpm,
		InFlightRequests:     inFlight,
		ActiveZIPStreams:     activeZIPs,
		MaxZIPStreams:        s.cfg.BulkZIPMaxConcurrent,
		Errors5xxLastMin:     err5xxCount,
		Worker:               workerTele,
		SSDMedia:             ssdDisk,
		HDDOriginals:         hddDisk,
	}

	s.live = snapshot
	if activeVisitors > s.pendingDelta.PeakActiveVisitors {
		s.pendingDelta.PeakActiveVisitors = activeVisitors
	}
	shouldSaveSample := now.Sub(s.lastSampleSaved) >= 55*time.Second
	if shouldSaveSample {
		s.lastSampleSaved = now
	}
	shouldPrune := now.Sub(s.lastPruned) >= 6*time.Hour
	if shouldPrune {
		s.lastPruned = now
	}
	s.mu.Unlock()

	if shouldSaveSample {
		if err := s.repo.InsertHealthSample(ctx, snapshot, int(err4xxCount), int(err5xxCount)); err != nil {
			s.log.Warn("failed saving system health sample", "error", err.Error())
		}
	}
	if shouldPrune {
		_ = s.repo.PruneOldHealthSamples(ctx, Retention90Days)
	}
}

func evaluateCongestion(
	cfg domain.CongestionSettings,
	activeVisitors int,
	rpm int64,
	inFlight int64,
	activeZIPs int64,
	maxZIPs int,
	apiP95Ms float64,
	dbPingMs float64,
	wanPingMs float64,
	cpuPct float64,
	ramPct float64,
) (domain.CongestionLevel, string) {
	switch cfg.Mode {
	case domain.AlertModeForceCongested:
		return domain.CongestionCongested, "ผู้ดูแลระดับสูงเปิดโหมดแจ้งเตือนความหนาแน่นสูง (สีแดง) ด้วยตนเอง"
	case domain.AlertModeForceBusy:
		return domain.CongestionBusy, "ผู้ดูแลระดับสูงเปิดโหมดแจ้งเตือนเริ่มหนาแน่น (สีส้ม) ด้วยตนเอง"
	case domain.AlertModeForceNormal:
		return domain.CongestionNormal, "ผู้ดูแลระดับสูงปิดแถบแจ้งเตือนความหนาแน่นชั่วคราว"
	}

	highDensity := activeVisitors >= cfg.CongestedVisitors || int(rpm) >= cfg.CongestedRPM || inFlight >= 25
	highPing := apiP95Ms >= cfg.CongestedPingMs || dbPingMs >= 180 || (wanPingMs >= 300 && highDensity)

	if highDensity && highPing {
		return domain.CongestionCongested, fmt.Sprintf("ผู้ใช้งานหนาแน่น (%d คน / %d req/นาที) และปิงสูง (P95 %.0f ms)", activeVisitors, rpm, apiP95Ms)
	}
	if apiP95Ms >= cfg.CongestedPingMs*2.5 || dbPingMs >= 500 || (cpuPct >= 92 && ramPct >= 90) {
		return domain.CongestionCongested, fmt.Sprintf("เซิร์ฟเวอร์มีภาระงานสูงมาก (CPU %.0f%% / P95 %.0f ms / DB %.0f ms)", cpuPct, apiP95Ms, dbPingMs)
	}
	if activeZIPs >= int64(maxZIPs) && maxZIPs > 0 && apiP95Ms >= cfg.BusyPingMs {
		return domain.CongestionCongested, fmt.Sprintf("คิวดาวน์โหลดไฟล์ ZIP เต็ม (%d/%d) และความหน่วงสูง", activeZIPs, maxZIPs)
	}

	if activeVisitors >= cfg.BusyVisitors || apiP95Ms >= cfg.BusyPingMs || cpuPct >= 78 || dbPingMs >= 80 {
		return domain.CongestionBusy, fmt.Sprintf("เริ่มมีผู้ใช้งานจำนวนมาก (%d คน / P95 %.0f ms / CPU %.0f%%)", activeVisitors, apiP95Ms, cpuPct)
	}

	return domain.CongestionNormal, "ระบบทำงานปกติ ตอบสนองรวดเร็ว"
}

func (s *TelemetryService) GetPublicTrafficStatus() domain.PublicTrafficStatus {
	s.mu.Lock()
	live := s.live
	cfg := s.settings
	s.mu.Unlock()

	status := domain.PublicTrafficStatus{
		Level:     live.CongestionLevel,
		ShowAlert: live.CongestionLevel == domain.CongestionCongested,
		UpdatedAt: live.SampledAt,
	}

	switch live.CongestionLevel {
	case domain.CongestionCongested:
		status.Title = "ขณะนี้มีผู้ใช้งานจำนวนมาก"
		if len(strings.TrimSpace(cfg.CustomCongestedMessage)) > 0 {
			status.Message = strings.TrimSpace(cfg.CustomCongestedMessage)
		} else {
			status.Message = "การโหลดภาพหรือดาวน์โหลดไฟล์ต้นฉบับอาจใช้เวลานานกว่าปกติ ระบบกำลังจัดคิวให้โดยอัตโนมัติ กรุณารอสักครู่"
		}
	case domain.CongestionBusy:
		status.Title = "มีผู้เข้าใช้งานค่อนข้างหนาแน่น"
		status.Message = "ระบบยังคงเปิดให้บริการตามปกติ แต่อาจตอบสนองช้าลงเล็กน้อยในบางช่วงเวลา"
	default:
		status.Title = "ระบบพร้อมใช้งานปกติ"
		status.Message = ""
	}
	return status
}

func (s *TelemetryService) GetLiveSnapshot() domain.SystemLiveMetrics {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.live
}

func (s *TelemetryService) UpdateCongestionSettings(ctx context.Context, next domain.CongestionSettings) (domain.CongestionSettings, error) {
	switch next.Mode {
	case domain.AlertModeAuto, domain.AlertModeForceCongested, domain.AlertModeForceBusy, domain.AlertModeForceNormal:
	default:
		next.Mode = domain.AlertModeAuto
	}
	if next.CongestedVisitors < 5 {
		next.CongestedVisitors = 5
	}
	if next.CongestedPingMs < 30 {
		next.CongestedPingMs = 30
	}
	if next.CongestedRPM < 20 {
		next.CongestedRPM = 20
	}
	if next.BusyVisitors < 2 {
		next.BusyVisitors = 2
	}
	if next.BusyPingMs < 20 {
		next.BusyPingMs = 20
	}
	next.CustomCongestedMessage = strings.TrimSpace(next.CustomCongestedMessage)
	if len(next.CustomCongestedMessage) > 240 {
		next.CustomCongestedMessage = next.CustomCongestedMessage[:240]
	}

	if err := s.repo.SaveCongestionSettings(ctx, next); err != nil {
		return next, err
	}

	s.mu.Lock()
	s.settings = next
	s.mu.Unlock()

	// Re-evaluate immediately so public banner updates without delay
	s.collectOnce(ctx)
	return next, nil
}

func ParseTelemetryRangeDuration(rangeParam string) (rangeKey string, duration time.Duration, bucketSec int64, points int, labelFmt string) {
	switch rangeParam {
	case "1h":
		return "1h", time.Hour, 60, 60, "15:04"
	case "4h":
		return "4h", 4 * time.Hour, 300, 48, "15:04"
	case "12h":
		return "12h", 12 * time.Hour, 900, 48, "15:04"
	case "24h":
		return "24h", 24 * time.Hour, 3600, 24, "15:00"
	case "3d":
		return "3d", 3 * 24 * time.Hour, 3 * 3600, 24, "02/01 15:00"
	case "7d":
		return "7d", 7 * 24 * time.Hour, 6 * 3600, 28, "02/01 15:00"
	case "14d":
		return "14d", 14 * 24 * time.Hour, 24 * 3600, 14, "02/01"
	case "30d":
		return "30d", 30 * 24 * time.Hour, 24 * 3600, 30, "02/01"
	case "90d":
		return "90d", 90 * 24 * time.Hour, 24 * 3600, 90, "02/01"
	default:
		return "24h", 24 * time.Hour, 3600, 24, "15:00"
	}
}

func (s *TelemetryService) GetAdminOverview(ctx context.Context, rangeParam string) (*domain.AdminTelemetryOverview, error) {
	// Flush current pending delta first so charts always include latest numbers
	s.flushHourlyDelta(ctx)

	rangeKey, dur, bucketSec, points, labelFmt := ParseTelemetryRangeDuration(rangeParam)
	nowUTC := time.Now().UTC()
	nowLocal := nowUTC.In(s.loc)
	sinceUTC := nowUTC.Add(-dur)

	var series []domain.TrafficBucket

	switch rangeKey {
	case "1h", "4h", "12h":
		// High-resolution sub-hour traffic directly from comprehensive activity logs
		endEpoch := (nowUTC.Unix() / bucketSec) * bucketSec
		startEpoch := endEpoch - int64(points-1)*bucketSec
		sinceUTC = time.Unix(startEpoch, 0).UTC()
		byEpoch, err := s.repo.ListBucketedTrafficFromLogs(ctx, sinceUTC, bucketSec)
		if err != nil {
			byEpoch = map[int64]domain.TrafficBucket{}
		}
		series = make([]domain.TrafficBucket, 0, points)
		for i := 0; i < points; i++ {
			ep := startEpoch + int64(i)*bucketSec
			t := time.Unix(ep, 0).UTC()
			b, ok := byEpoch[ep]
			if !ok {
				b = domain.TrafficBucket{BucketStart: t}
			}
			b.Label = t.In(s.loc).Format(labelFmt)
			series = append(series, b)
		}
	case "24h":
		endHour := nowUTC.Truncate(time.Hour)
		startHour := endHour.Add(-23 * time.Hour)
		sinceUTC = startHour
		byUnix, err := s.repo.ListHourlyStats(ctx, startHour)
		if err != nil {
			return nil, err
		}
		series = make([]domain.TrafficBucket, 0, 24)
		for i := 0; i < 24; i++ {
			t := startHour.Add(time.Duration(i) * time.Hour)
			b, ok := byUnix[t.Unix()]
			if !ok {
				b = domain.TrafficBucket{BucketStart: t}
			}
			b.Label = t.In(s.loc).Format("15:00")
			series = append(series, b)
		}
	case "3d", "7d":
		endEpoch := (nowUTC.Unix() / bucketSec) * bucketSec
		startEpoch := endEpoch - int64(points-1)*bucketSec
		sinceUTC = time.Unix(startEpoch, 0).UTC()
		byEpoch, err := s.repo.ListBucketedHourlyStats(ctx, sinceUTC, bucketSec)
		if err != nil {
			return nil, err
		}
		series = make([]domain.TrafficBucket, 0, points)
		for i := 0; i < points; i++ {
			ep := startEpoch + int64(i)*bucketSec
			t := time.Unix(ep, 0).UTC()
			b, ok := byEpoch[ep]
			if !ok {
				b = domain.TrafficBucket{BucketStart: t}
			}
			b.Label = t.In(s.loc).Format(labelFmt)
			series = append(series, b)
		}
	default:
		// 14d, 30d, 90d daily buckets in local timezone
		days := points
		todayStart := time.Date(nowLocal.Year(), nowLocal.Month(), nowLocal.Day(), 0, 0, 0, 0, s.loc)
		startDay := todayStart.AddDate(0, 0, -(days - 1))
		sinceUTC = startDay.UTC()
		byDay, err := s.repo.ListDailyStats(ctx, startDay, s.cfg.AppTimezone)
		if err != nil {
			return nil, err
		}
		series = make([]domain.TrafficBucket, 0, days)
		for i := 0; i < days; i++ {
			d := startDay.AddDate(0, 0, i)
			key := d.Format("2006-01-02")
			b, ok := byDay[key]
			if !ok {
				b = domain.TrafficBucket{BucketStart: d.UTC()}
			}
			b.Label = d.Format("02/01")
			series = append(series, b)
		}
	}

	var totals domain.TrafficSummaryTotals
	var latWeightedSum float64
	var latWeightCount int64
	for _, b := range series {
		totals.RequestsTotal += b.RequestsTotal
		totals.PageViews += b.PageViews
		if b.PeakActiveVisitors > totals.PeakActiveVisitors {
			totals.PeakActiveVisitors = b.PeakActiveVisitors
		}
		totals.SingleDownloads += b.SingleDownloads
		totals.ZIPDownloads += b.ZIPDownloads
		totals.ZIPPhotosDownloaded += b.ZIPPhotosDownloaded
		totals.TotalDownloads += b.TotalDownloads
		totals.DownloadBytes += b.DownloadBytes
		totals.Errors4xx += b.Errors4xx
		totals.Errors5xx += b.Errors5xx
		if b.RequestsTotal > 0 && b.AvgLatencyMs > 0 {
			latWeightedSum += b.AvgLatencyMs * float64(b.RequestsTotal)
			latWeightCount += b.RequestsTotal
		}
	}
	if latWeightCount > 0 {
		totals.AvgLatencyMs = round1(latWeightedSum / float64(latWeightCount))
	}

	// Build persisted hardware/ping/GPU/network health history aligned to the exact selected range!
	endHealthEpoch := (nowUTC.Unix() / bucketSec) * bucketSec
	startHealthEpoch := endHealthEpoch - int64(points-1)*bucketSec
	healthMap, hErr := s.repo.ListBucketedHealthSamples(ctx, time.Unix(startHealthEpoch, 0).UTC(), bucketSec)
	healthHistory := make([]domain.HealthSamplePoint, 0, points)
	if hErr == nil {
		for i := 0; i < points; i++ {
			ep := startHealthEpoch + int64(i)*bucketSec
			t := time.Unix(ep, 0).UTC()
			pt, ok := healthMap[ep]
			if !ok {
				pt = domain.HealthSamplePoint{
					SampledAt:       t,
					CongestionLevel: domain.CongestionNormal,
				}
			}
			pt.Label = t.In(s.loc).Format(labelFmt)
			pt.CPUPct = round1(pt.CPUPct)
			pt.APICPUPct = round1(pt.APICPUPct)
			pt.RAMPct = round1(pt.RAMPct)
			pt.DBPingMs = round1(pt.DBPingMs)
			pt.WorkerPingMs = round1(pt.WorkerPingMs)
			pt.WANPingMs = round1(pt.WANPingMs)
			pt.APIAvgMs = round1(pt.APIAvgMs)
			pt.APIP95Ms = round1(pt.APIP95Ms)
			pt.GPUUtilPct = round1(pt.GPUUtilPct)
			pt.WorkerCPUPct = round1(pt.WorkerCPUPct)
			healthHistory = append(healthHistory, pt)
		}
	}

	topDownloaded, err := s.repo.ListTopDownloadedPhotos(ctx, s.cfg.ImgBaseURL(), 8)
	if err != nil || topDownloaded == nil {
		topDownloaded = []domain.TopDownloadedPhoto{}
	}
	if series == nil {
		series = []domain.TrafficBucket{}
	}

	var analytics *domain.RangeAnalytics
	var retention *domain.LogRetentionSummary
	if s.actLogs != nil {
		if an, err := s.actLogs.Repo().ComputeRangeAnalytics(ctx, sinceUTC); err == nil {
			analytics = an
			if totals.Errors4xx == 0 && an.StatusCodes.Client4xx > 0 {
				totals.Errors4xx = an.StatusCodes.Client4xx
			}
		}
		if ret, err := s.actLogs.Repo().ComputeRetentionSummary(ctx); err == nil {
			retention = ret
		}
	}

	s.mu.Lock()
	live := s.live
	cfg := s.settings
	s.mu.Unlock()

	return &domain.AdminTelemetryOverview{
		Range:         rangeKey,
		Live:          live,
		PublicStatus:  s.GetPublicTrafficStatus(),
		Settings:      cfg,
		Totals:        totals,
		TrafficSeries: series,
		HealthHistory: healthHistory,
		TopDownloaded: topDownloaded,
		Analytics:     analytics,
		Retention:     retention,
	}, nil
}

func (s *TelemetryService) probeWorker(ctx context.Context) domain.WorkerTelemetry {
	url := fmt.Sprintf("http://scphoto_worker:%d/healthz", s.cfg.WorkerHealthPort)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return domain.WorkerTelemetry{Status: "error", Reachable: false}
	}
	req.Header.Set("X-Internal-Worker-Auth", s.cfg.WorkerInternalAuthToken())
	start := time.Now()
	resp, err := s.client.Do(req)
	pingMs := float64(time.Since(start).Microseconds()) / 1000.0
	if err != nil {
		return domain.WorkerTelemetry{Status: "unreachable", Reachable: false, PingMs: round1(pingMs)}
	}
	defer resp.Body.Close()

	var payload struct {
		Status  string `json:"status"`
		Metrics struct {
			CPUPct       float64 `json:"cpu_pct"`
			MemUsedBytes uint64  `json:"mem_used_bytes"`
			MemMaxBytes  uint64  `json:"mem_max_bytes"`
			GPUAvailable bool    `json:"gpu_available"`
			GPUName      string  `json:"gpu_name"`
			GPUUtilPct   float64 `json:"gpu_util_pct"`
			GPUMemUsedMB int     `json:"gpu_mem_used_mb"`
			GPUMemTotMB  int     `json:"gpu_mem_total_mb"`
			GPUTempC     int     `json:"gpu_temp_c"`
		} `json:"metrics"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&payload)
	st := payload.Status
	if len(st) == 0 {
		st = "ok"
	}
	return domain.WorkerTelemetry{
		Status:       st,
		Reachable:    resp.StatusCode == http.StatusOK,
		PingMs:       round1(pingMs),
		CPUPct:       round1(payload.Metrics.CPUPct),
		MemUsedBytes: payload.Metrics.MemUsedBytes,
		MemMaxBytes:  payload.Metrics.MemMaxBytes,
		GPUAvailable: payload.Metrics.GPUAvailable,
		GPUName:      payload.Metrics.GPUName,
		GPUUtilPct:   round1(payload.Metrics.GPUUtilPct),
		GPUMemUsedMB: payload.Metrics.GPUMemUsedMB,
		GPUMemTotMB:  payload.Metrics.GPUMemTotMB,
		GPUTempC:     payload.Metrics.GPUTempC,
	}
}

func probeTCPPing(target string, timeout time.Duration) (float64, bool) {
	start := time.Now()
	conn, err := net.DialTimeout("tcp", target, timeout)
	ms := float64(time.Since(start).Microseconds()) / 1000.0
	if err != nil {
		return 0, false
	}
	_ = conn.Close()
	return ms, true
}

// --- Linux /proc & cgroup readers (zero external dependencies) ---

func readProcStatCPU() (total uint64, idle uint64, ok bool) {
	f, err := os.Open("/proc/stat")
	if err != nil {
		return 0, 0, false
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	if !sc.Scan() {
		return 0, 0, false
	}
	fields := strings.Fields(sc.Text())
	if len(fields) < 5 || fields[0] != "cpu" {
		return 0, 0, false
	}
	for i := 1; i < len(fields); i++ {
		v, err := strconv.ParseUint(fields[i], 10, 64)
		if err != nil {
			continue
		}
		total += v
		if i == 4 || i == 5 { // idle + iowait
			idle += v
		}
	}
	return total, idle, total > 0
}

func readCgroupCPU() (usageUsec uint64, quotaCores float64) {
	if raw, err := os.ReadFile("/sys/fs/cgroup/cpu.stat"); err == nil {
		for _, line := range strings.Split(string(raw), "\n") {
			fields := strings.Fields(line)
			if len(fields) >= 2 && fields[0] == "usage_usec" {
				if v, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
					usageUsec = v
				}
				break
			}
		}
	}
	if raw, err := os.ReadFile("/sys/fs/cgroup/cpu.max"); err == nil {
		fields := strings.Fields(string(raw))
		if len(fields) >= 2 && fields[0] != "max" {
			q, err1 := strconv.ParseFloat(fields[0], 64)
			p, err2 := strconv.ParseFloat(fields[1], 64)
			if err1 == nil && err2 == nil && p > 0 {
				quotaCores = q / p
			}
		}
	}
	return usageUsec, quotaCores
}

func readLoadAvg() (l1, l5, l15 float64) {
	raw, err := os.ReadFile("/proc/loadavg")
	if err != nil {
		return 0, 0, 0
	}
	fields := strings.Fields(string(raw))
	if len(fields) >= 3 {
		l1, _ = strconv.ParseFloat(fields[0], 64)
		l5, _ = strconv.ParseFloat(fields[1], 64)
		l15, _ = strconv.ParseFloat(fields[2], 64)
	}
	return l1, l5, l15
}

func readProcMemInfo() (totalBytes, availBytes uint64) {
	f, err := os.Open("/proc/meminfo")
	if err != nil {
		return 0, 0
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	var memFree, buffers, cached uint64
	for sc.Scan() {
		line := sc.Text()
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		v, err := strconv.ParseUint(fields[1], 10, 64)
		if err != nil {
			continue
		}
		switch fields[0] {
		case "MemTotal:":
			totalBytes = v * 1024
		case "MemAvailable:":
			availBytes = v * 1024
		case "MemFree:":
			memFree = v * 1024
		case "Buffers:":
			buffers = v * 1024
		case "Cached:":
			cached = v * 1024
		}
	}
	if availBytes == 0 && totalBytes > 0 {
		availBytes = memFree + buffers + cached
	}
	return totalBytes, availBytes
}

func readCgroupMemory() (curBytes, maxBytes uint64) {
	if raw, err := os.ReadFile("/sys/fs/cgroup/memory.current"); err == nil {
		curBytes, _ = strconv.ParseUint(strings.TrimSpace(string(raw)), 10, 64)
	}
	if raw, err := os.ReadFile("/sys/fs/cgroup/memory.max"); err == nil {
		s := strings.TrimSpace(string(raw))
		if s != "max" {
			maxBytes, _ = strconv.ParseUint(s, 10, 64)
		}
	}
	return curBytes, maxBytes
}

func readProcNetDev() (rxTotal, txTotal uint64) {
	f, err := os.Open("/proc/net/dev")
	if err != nil {
		return 0, 0
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	lineNo := 0
	for sc.Scan() {
		lineNo++
		if lineNo <= 2 {
			continue
		}
		line := sc.Text()
		colon := strings.IndexByte(line, ':')
		if colon < 0 {
			continue
		}
		iface := strings.TrimSpace(line[:colon])
		if iface == "lo" {
			continue
		}
		fields := strings.Fields(line[colon+1:])
		if len(fields) < 10 {
			continue
		}
		rx, _ := strconv.ParseUint(fields[0], 10, 64)
		tx, _ := strconv.ParseUint(fields[8], 10, 64)
		rxTotal += rx
		txTotal += tx
	}
	return rxTotal, txTotal
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}
