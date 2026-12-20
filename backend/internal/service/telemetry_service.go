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

type ring1sEntry struct {
	epoch   int64
	health  domain.HealthSamplePoint
	traffic domain.TrafficBucket
}

type secCounters struct {
	reqs          int64
	views         int64
	err4xx        int64
	err5xx        int64
	singleDL      int64
	zipDL         int64
	zipPhotos     int64
	dlBytes       int64
	peakInFlight  int64
	latSum        float64
	latCount      int64
	peakLatMs     float64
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

	inFlight           atomic.Int64
	activeZIPs         atomic.Int64
	monitorModeEnabled atomic.Bool
	stopCh             chan struct{}
	stopOnce           sync.Once

	mu                    sync.Mutex
	settings              domain.CongestionSettings
	live                  domain.SystemLiveMetrics
	activeVisitorMap      map[string]time.Time
	activeAdminVisitorMap map[string]time.Time
	hourlyVisitorMap      map[string]struct{}
	hourlyBucketStart     time.Time
	recentReqs            []reqSample
	recentDownloads       []time.Time
	pendingDelta          repository.HourlyStatDelta

	// 1-second high-resolution RAM ring buffer (3600 entries = full 1 hour at 1s precision)
	ring1s        []ring1sEntry
	secCur        secCounters
	persistPeak   *domain.SystemLiveMetrics
	persistErr4xx int
	persistErr5xx int

	// Cached slower probes (refreshed every 2s for worker/GPU, 5s for WAN/disk)
	cachedWorker   domain.WorkerTelemetry
	lastWorkerAt   time.Time
	cachedWANMs    float64
	cachedWANOK    bool
	cachedSSD      domain.DiskUsage
	cachedHDD      domain.DiskUsage
	lastSlowProbe  time.Time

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

	// Load saved congestion alert & monitor mode settings from DB (non-fatal)
	loadCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	if loaded, err := repo.LoadCongestionSettings(loadCtx); err == nil {
		ts.settings = loaded
	}
	if monOn, err := repo.LoadMonitorMode(loadCtx); err == nil {
		ts.monitorModeEnabled.Store(monOn)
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

func (s *TelemetryService) IsMonitorModeEnabled() bool {
	return s.monitorModeEnabled.Load()
}

func (s *TelemetryService) GetAdminSidebarBadges(ctx context.Context) (*domain.AdminSidebarBadges, error) {
	return s.repo.GetAdminSidebarBadges(ctx)
}

func (s *TelemetryService) SetMonitorModeEnabled(ctx context.Context, enabled bool) error {
	if err := s.repo.SaveMonitorMode(ctx, enabled); err != nil {
		return err
	}
	s.monitorModeEnabled.Store(enabled)
	return nil
}

func (s *TelemetryService) VisitorKey(clientIP, userAgent string) string {
	if len(clientIP) == 0 {
		return ""
	}
	return s.visitorFingerprint(clientIP, userAgent)
}

func (s *TelemetryService) backgroundLoop() {
	probeTicker := time.NewTicker(1 * time.Second)
	flushTicker := time.NewTicker(10 * time.Second)
	defer probeTicker.Stop()
	defer flushTicker.Stop()

	for {
		select {
		case <-s.stopCh:
			return
		case <-probeTicker.C:
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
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
			s.secCur.latSum += latMs
			s.secCur.latCount++
			if latMs > s.secCur.peakLatMs {
				s.secCur.peakLatMs = latMs
			}
		}

		// Record exact 1-second counters so sub-second spikes are always captured in the 1s ring buffer
		s.secCur.reqs++
		if isPageView {
			s.secCur.views++
		}
		if is4xx {
			s.secCur.err4xx++
		}
		if is5xx {
			s.secCur.err5xx++
		}
		if curInFlight > s.secCur.peakInFlight {
			s.secCur.peakInFlight = curInFlight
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
	s.secCur.singleDL++
	if bytesSize > 0 {
		s.pendingDelta.DownloadBytes += bytesSize
		s.secCur.dlBytes += bytesSize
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
		s.secCur.zipDL++
		s.secCur.zipPhotos += int64(photoCount)
		if totalBytes > 0 {
			s.pendingDelta.DownloadBytes += totalBytes
			s.secCur.dlBytes += totalBytes
		}
	}
}

// MergeHourlyDelta combines a failed-flush delta back into dst so transient DB errors never drop stats.
func MergeHourlyDelta(dst *repository.HourlyStatDelta, failed repository.HourlyStatDelta) {
	if dst.BucketHour.IsZero() || (!failed.BucketHour.IsZero() && failed.BucketHour.Before(dst.BucketHour)) {
		dst.BucketHour = failed.BucketHour
	}
	dst.RequestsDelta += failed.RequestsDelta
	dst.PageViewsDelta += failed.PageViewsDelta
	dst.SingleDownloads += failed.SingleDownloads
	dst.ZIPDownloads += failed.ZIPDownloads
	dst.ZIPPhotosDownloaded += failed.ZIPPhotosDownloaded
	dst.DownloadBytes += failed.DownloadBytes
	dst.Errors5xxDelta += failed.Errors5xxDelta
	dst.LatencySumMs += failed.LatencySumMs
	dst.LatencyCount += failed.LatencyCount
	if failed.UniqueVisitorsCount > dst.UniqueVisitorsCount {
		dst.UniqueVisitorsCount = failed.UniqueVisitorsCount
	}
	if failed.PeakActiveVisitors > dst.PeakActiveVisitors {
		dst.PeakActiveVisitors = failed.PeakActiveVisitors
	}
	if failed.PeakInFlight > dst.PeakInFlight {
		dst.PeakInFlight = failed.PeakInFlight
	}
	if failed.P95LatencyMs > dst.P95LatencyMs {
		dst.P95LatencyMs = failed.P95LatencyMs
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
		// Restore unsaved delta back into pendingDelta so transient DB blips cause zero stat loss!
		s.mu.Lock()
		MergeHourlyDelta(&s.pendingDelta, delta)
		s.mu.Unlock()
		s.log.Warn("failed flushing hourly traffic telemetry (retained for next retry)", "error", err.Error())
	}
}

func (s *TelemetryService) collectOnce(ctx context.Context) {
	now := time.Now().UTC()

	// 1. DB Ping (every 1s, sub-millisecond local bridge)
	dbStart := time.Now()
	dbErr := s.pool.Ping(ctx)
	dbPingMs := float64(time.Since(dbStart).Microseconds()) / 1000.0
	if dbErr != nil {
		dbPingMs = 9999
	}

	s.mu.Lock()
	needWorker := s.lastWorkerAt.IsZero() || now.Sub(s.lastWorkerAt) >= 1800*time.Millisecond
	needSlow := s.lastSlowProbe.IsZero() || now.Sub(s.lastSlowProbe) >= 5*time.Second
	workerTele := s.cachedWorker
	wanPingMs := s.cachedWANMs
	wanOK := s.cachedWANOK
	ssdDisk := s.cachedSSD
	hddDisk := s.cachedHDD
	s.mu.Unlock()

	// 2. Worker Ping & Resource/GPU Telemetry (every 2s)
	if needWorker {
		workerTele = s.probeWorker(ctx)
	}

	// 3. WAN External TCP Ping & Disk Usage (every 5s to stay lightweight)
	if needSlow {
		wanPingMs, wanOK = probeTCPPing("1.1.1.1:53", 1200*time.Millisecond)
		ssdDisk = storage.StatDiskUsage(s.fs.ThumbDir())
		hddDisk = storage.StatDiskUsage(s.fs.OriginalsDir())
	}

	// 4. Linux /proc & cgroup CPU, RAM, Network (every 1s — zero I/O wait)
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

	// 5. DB Pool Stats
	poolStat := s.pool.Stat()

	s.mu.Lock()
	if needWorker {
		s.cachedWorker = workerTele
		s.lastWorkerAt = now
	}
	if needSlow {
		s.cachedWANMs = wanPingMs
		s.cachedWANOK = wanOK
		s.cachedSSD = ssdDisk
		s.cachedHDD = hddDisk
		s.lastSlowProbe = now
	}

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

	// Drain exact 1-second counters and append to 3600-second high-res RAM ring buffer
	sc := s.secCur
	s.secCur = secCounters{}
	if inFlight > sc.peakInFlight {
		sc.peakInFlight = inFlight
	}
	secAvgLat := apiAvgMs
	if sc.latCount > 0 {
		secAvgLat = sc.latSum / float64(sc.latCount)
	}
	secPeakLat := sc.peakLatMs
	if secPeakLat < apiP95Ms && sc.latCount == 0 {
		secPeakLat = apiP95Ms
	}

	secEpoch := now.Unix()
	secTime := time.Unix(secEpoch, 0).UTC()
	ringEntry := ring1sEntry{
		epoch: secEpoch,
		health: domain.HealthSamplePoint{
			SampledAt:        secTime,
			CPUPct:           snapshot.HostCPUPct,
			APICPUPct:        snapshot.ContainerCPUPct,
			APIMemBytes:      int64(snapshot.ContainerRAMBytes),
			LoadAvg1:         snapshot.LoadAvg1,
			RAMPct:           snapshot.HostRAMPct,
			GoGoroutines:     snapshot.GoGoroutines,
			DBPoolAcquired:   int(snapshot.DBPoolAcquired),
			DBPoolIdle:       int(snapshot.DBPoolIdle),
			NetRxBps:         int64(snapshot.NetRxBps),
			NetTxBps:         int64(snapshot.NetTxBps),
			DBPingMs:         snapshot.DBPingMs,
			WorkerPingMs:     snapshot.WorkerPingMs,
			WANPingMs:        snapshot.WANPingMs,
			APIAvgMs:         round1(secAvgLat),
			APIP95Ms:         round1(secPeakLat),
			ActiveVisitors:   activeVisitors,
			InFlightRequests: int(sc.peakInFlight),
			ActiveZIPStreams: int(activeZIPs),
			WorkerCPUPct:     round1(workerTele.CPUPct),
			WorkerMemBytes:   int64(workerTele.MemUsedBytes),
			GPUUtilPct:       round1(workerTele.GPUUtilPct),
			GPUMemUsedMB:     workerTele.GPUMemUsedMB,
			GPUTempC:         workerTele.GPUTempC,
			Errors4xx:        int(sc.err4xx),
			Errors5xx:        int(sc.err5xx),
			CongestionLevel:  level,
		},
		traffic: domain.TrafficBucket{
			BucketStart:         secTime,
			RequestsTotal:       sc.reqs,
			PageViews:           sc.views,
			UniqueVisitors:      activeVisitors,
			SingleDownloads:     sc.singleDL,
			ZIPDownloads:        sc.zipDL,
			ZIPPhotosDownloaded: sc.zipPhotos,
			TotalDownloads:      sc.singleDL + sc.zipPhotos,
			DownloadBytes:       sc.dlBytes,
			PeakActiveVisitors:  activeVisitors,
			PeakInFlight:        int(sc.peakInFlight),
			AvgLatencyMs:        round1(secAvgLat),
			P95LatencyMs:        round1(secPeakLat),
			Errors4xx:           sc.err4xx,
			Errors5xx:           sc.err5xx,
		},
	}
	if len(s.ring1s) > 0 && s.ring1s[len(s.ring1s)-1].epoch == secEpoch {
		s.ring1s[len(s.ring1s)-1] = ringEntry
	} else {
		s.ring1s = append(s.ring1s, ringEntry)
		if len(s.ring1s) > 3600 {
			s.ring1s = s.ring1s[len(s.ring1s)-3600:]
		}
	}

	// Merge 1-second peaks into the 10-second DB persistence accumulator so brief 1s spikes are NEVER lost in PostgreSQL!
	if s.persistPeak == nil {
		cp := snapshot
		cp.APIP95Ms = round1(secPeakLat)
		cp.InFlightRequests = sc.peakInFlight
		s.persistPeak = &cp
	} else {
		p := s.persistPeak
		p.SampledAt = now
		if snapshot.HostCPUPct > p.HostCPUPct {
			p.HostCPUPct = snapshot.HostCPUPct
		}
		if snapshot.ContainerCPUPct > p.ContainerCPUPct {
			p.ContainerCPUPct = snapshot.ContainerCPUPct
		}
		if snapshot.LoadAvg1 > p.LoadAvg1 {
			p.LoadAvg1 = snapshot.LoadAvg1
		}
		if snapshot.HostRAMUsedBytes > p.HostRAMUsedBytes {
			p.HostRAMUsedBytes = snapshot.HostRAMUsedBytes
			p.HostRAMPct = snapshot.HostRAMPct
		}
		if snapshot.NetRxBps > p.NetRxBps {
			p.NetRxBps = snapshot.NetRxBps
		}
		if snapshot.NetTxBps > p.NetTxBps {
			p.NetTxBps = snapshot.NetTxBps
		}
		if snapshot.DBPingMs > p.DBPingMs {
			p.DBPingMs = snapshot.DBPingMs
		}
		if snapshot.WorkerPingMs > p.WorkerPingMs {
			p.WorkerPingMs = snapshot.WorkerPingMs
		}
		if snapshot.WANPingMs > p.WANPingMs {
			p.WANPingMs = snapshot.WANPingMs
		}
		if secPeakLat > p.APIP95Ms {
			p.APIP95Ms = round1(secPeakLat)
		}
		p.APIAvgMs = snapshot.APIAvgMs
		if activeVisitors > p.ActiveVisitors {
			p.ActiveVisitors = activeVisitors
		}
		if sc.peakInFlight > p.InFlightRequests {
			p.InFlightRequests = sc.peakInFlight
		}
		if activeZIPs > p.ActiveZIPStreams {
			p.ActiveZIPStreams = activeZIPs
		}
		if snapshot.DBPoolAcquired > p.DBPoolAcquired {
			p.DBPoolAcquired = snapshot.DBPoolAcquired
		}
		if snapshot.Worker.CPUPct > p.Worker.CPUPct {
			p.Worker.CPUPct = snapshot.Worker.CPUPct
		}
		if snapshot.Worker.GPUUtilPct > p.Worker.GPUUtilPct {
			p.Worker.GPUUtilPct = snapshot.Worker.GPUUtilPct
		}
		if snapshot.Worker.GPUMemUsedMB > p.Worker.GPUMemUsedMB {
			p.Worker.GPUMemUsedMB = snapshot.Worker.GPUMemUsedMB
		}
		if snapshot.Worker.GPUTempC > p.Worker.GPUTempC {
			p.Worker.GPUTempC = snapshot.Worker.GPUTempC
		}
		p.CongestionLevel = level
	}
	s.persistErr4xx += int(sc.err4xx)
	s.persistErr5xx += int(sc.err5xx)

	var sampleToSave *domain.SystemLiveMetrics
	var saveErr4xx, saveErr5xx int
	if s.lastSampleSaved.IsZero() || now.Sub(s.lastSampleSaved) >= 10*time.Second {
		s.lastSampleSaved = now
		cp := *s.persistPeak
		sampleToSave = &cp
		saveErr4xx = s.persistErr4xx
		saveErr5xx = s.persistErr5xx
		s.persistPeak = nil
		s.persistErr4xx = 0
		s.persistErr5xx = 0
	}
	shouldPrune := now.Sub(s.lastPruned) >= 6*time.Hour
	if shouldPrune {
		s.lastPruned = now
	}
	s.mu.Unlock()

	if sampleToSave != nil {
		if err := s.repo.InsertHealthSample(ctx, *sampleToSave, saveErr4xx, saveErr5xx); err != nil {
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
	case "1m":
		return "1m", time.Minute, 1, 60, "15:04:05"
	case "5m":
		return "5m", 5 * time.Minute, 2, 150, "15:04:05"
	case "15m":
		return "15m", 15 * time.Minute, 5, 180, "15:04:05"
	case "1h":
		return "1h", time.Hour, 20, 180, "15:04:05"
	case "4h":
		return "4h", 4 * time.Hour, 120, 120, "15:04"
	case "12h":
		return "12h", 12 * time.Hour, 300, 144, "15:04"
	case "24h":
		return "24h", 24 * time.Hour, 600, 144, "15:04"
	case "3d":
		return "3d", 3 * 24 * time.Hour, 1800, 144, "02/01 15:04"
	case "7d":
		return "7d", 7 * 24 * time.Hour, 3600, 168, "02/01 15:00"
	case "14d":
		return "14d", 14 * 24 * time.Hour, 7200, 168, "02/01 15:00"
	case "30d":
		return "30d", 30 * 24 * time.Hour, 14400, 180, "02/01 15:00"
	case "90d":
		return "90d", 90 * 24 * time.Hour, 24 * 3600, 90, "02/01"
	default:
		return "15m", 15 * time.Minute, 5, 180, "15:04:05"
	}
}

func chooseCustomBucket(dur time.Duration) (bucketSec int64, labelFmt string) {
	secs := int64(dur.Seconds())
	if secs < 30 {
		secs = 30
	}
	// Target ~150 crisp points across any custom time window
	candidates := []int64{1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400}
	bucketSec = 86400
	for _, c := range candidates {
		if secs/c <= 180 {
			bucketSec = c
			break
		}
	}
	switch {
	case bucketSec < 60:
		labelFmt = "15:04:05"
	case secs <= 24*3600:
		labelFmt = "15:04"
	case bucketSec < 86400:
		labelFmt = "02/01 15:04"
	default:
		labelFmt = "02/01"
	}
	return bucketSec, labelFmt
}

func (s *TelemetryService) snapshotRingBuckets(startEpoch, endEpoch, bucketSec int64) (map[int64]domain.HealthSamplePoint, map[int64]domain.TrafficBucket) {
	s.mu.Lock()
	ringCopy := make([]ring1sEntry, len(s.ring1s))
	copy(ringCopy, s.ring1s)
	s.mu.Unlock()

	hMap := make(map[int64]domain.HealthSamplePoint)
	tMap := make(map[int64]domain.TrafficBucket)
	hCounts := make(map[int64]int)
	tLatWeight := make(map[int64]float64)
	tLatCnt := make(map[int64]int64)

	for _, e := range ringCopy {
		if e.epoch < startEpoch || e.epoch > endEpoch+bucketSec-1 {
			continue
		}
		bEp := (e.epoch / bucketSec) * bucketSec

		// Peak-preserving health merge (MAX for spikes, AVG for RAM & API Avg)
		curH, okH := hMap[bEp]
		if !okH {
			curH = e.health
			curH.SampledAt = time.Unix(bEp, 0).UTC()
			hCounts[bEp] = 1
		} else {
			c := hCounts[bEp]
			if e.health.CPUPct > curH.CPUPct {
				curH.CPUPct = e.health.CPUPct
			}
			if e.health.APICPUPct > curH.APICPUPct {
				curH.APICPUPct = e.health.APICPUPct
			}
			if e.health.LoadAvg1 > curH.LoadAvg1 {
				curH.LoadAvg1 = e.health.LoadAvg1
			}
			curH.RAMPct = (curH.RAMPct*float64(c) + e.health.RAMPct) / float64(c+1)
			if e.health.GoGoroutines > curH.GoGoroutines {
				curH.GoGoroutines = e.health.GoGoroutines
			}
			if e.health.DBPoolAcquired > curH.DBPoolAcquired {
				curH.DBPoolAcquired = e.health.DBPoolAcquired
			}
			if e.health.NetRxBps > curH.NetRxBps {
				curH.NetRxBps = e.health.NetRxBps
			}
			if e.health.NetTxBps > curH.NetTxBps {
				curH.NetTxBps = e.health.NetTxBps
			}
			if e.health.DBPingMs > curH.DBPingMs {
				curH.DBPingMs = e.health.DBPingMs
			}
			if e.health.WorkerPingMs > curH.WorkerPingMs {
				curH.WorkerPingMs = e.health.WorkerPingMs
			}
			if e.health.WANPingMs > curH.WANPingMs {
				curH.WANPingMs = e.health.WANPingMs
			}
			curH.APIAvgMs = (curH.APIAvgMs*float64(c) + e.health.APIAvgMs) / float64(c+1)
			if e.health.APIP95Ms > curH.APIP95Ms {
				curH.APIP95Ms = e.health.APIP95Ms
			}
			if e.health.ActiveVisitors > curH.ActiveVisitors {
				curH.ActiveVisitors = e.health.ActiveVisitors
			}
			if e.health.InFlightRequests > curH.InFlightRequests {
				curH.InFlightRequests = e.health.InFlightRequests
			}
			if e.health.ActiveZIPStreams > curH.ActiveZIPStreams {
				curH.ActiveZIPStreams = e.health.ActiveZIPStreams
			}
			if e.health.WorkerCPUPct > curH.WorkerCPUPct {
				curH.WorkerCPUPct = e.health.WorkerCPUPct
			}
			if e.health.WorkerMemBytes > curH.WorkerMemBytes {
				curH.WorkerMemBytes = e.health.WorkerMemBytes
			}
			if e.health.APIMemBytes > curH.APIMemBytes {
				curH.APIMemBytes = e.health.APIMemBytes
			}
			if e.health.GPUUtilPct > curH.GPUUtilPct {
				curH.GPUUtilPct = e.health.GPUUtilPct
			}
			if e.health.GPUMemUsedMB > curH.GPUMemUsedMB {
				curH.GPUMemUsedMB = e.health.GPUMemUsedMB
			}
			if e.health.GPUTempC > curH.GPUTempC {
				curH.GPUTempC = e.health.GPUTempC
			}
			curH.Errors4xx += e.health.Errors4xx
			curH.Errors5xx += e.health.Errors5xx
			hCounts[bEp] = c + 1
		}
		hMap[bEp] = curH

		// Traffic merge
		curT, okT := tMap[bEp]
		if !okT {
			curT = e.traffic
			curT.BucketStart = time.Unix(bEp, 0).UTC()
		} else {
			curT.RequestsTotal += e.traffic.RequestsTotal
			curT.PageViews += e.traffic.PageViews
			if e.traffic.UniqueVisitors > curT.UniqueVisitors {
				curT.UniqueVisitors = e.traffic.UniqueVisitors
			}
			curT.SingleDownloads += e.traffic.SingleDownloads
			curT.ZIPDownloads += e.traffic.ZIPDownloads
			curT.ZIPPhotosDownloaded += e.traffic.ZIPPhotosDownloaded
			curT.TotalDownloads += e.traffic.TotalDownloads
			curT.DownloadBytes += e.traffic.DownloadBytes
			if e.traffic.PeakActiveVisitors > curT.PeakActiveVisitors {
				curT.PeakActiveVisitors = e.traffic.PeakActiveVisitors
			}
			if e.traffic.PeakInFlight > curT.PeakInFlight {
				curT.PeakInFlight = e.traffic.PeakInFlight
			}
			if e.traffic.P95LatencyMs > curT.P95LatencyMs {
				curT.P95LatencyMs = e.traffic.P95LatencyMs
			}
			curT.Errors4xx += e.traffic.Errors4xx
			curT.Errors5xx += e.traffic.Errors5xx
		}
		if e.traffic.RequestsTotal > 0 && e.traffic.AvgLatencyMs > 0 {
			tLatWeight[bEp] += e.traffic.AvgLatencyMs * float64(e.traffic.RequestsTotal)
			tLatCnt[bEp] += e.traffic.RequestsTotal
			curT.AvgLatencyMs = round1(tLatWeight[bEp] / float64(tLatCnt[bEp]))
		}
		tMap[bEp] = curT
	}

	return hMap, tMap
}

func (s *TelemetryService) GetAdminOverview(ctx context.Context, rangeParam string) (*domain.AdminTelemetryOverview, error) {
	return s.GetAdminOverviewWithBounds(ctx, rangeParam, nil, nil)
}

func (s *TelemetryService) GetAdminOverviewWithBounds(ctx context.Context, rangeParam string, fromPtr, toPtr *time.Time) (*domain.AdminTelemetryOverview, error) {
	// Flush current pending delta first so charts always include latest numbers
	s.flushHourlyDelta(ctx)

	nowUTC := time.Now().UTC()
	isCustom := false
	var rangeKey string
	var dur time.Duration
	var bucketSec int64
	var points int
	var labelFmt string
	var fromUTC, toUTC time.Time

	if fromPtr != nil && toPtr != nil && toPtr.After(*fromPtr) {
		isCustom = true
		rangeKey = "custom"
		fromUTC = fromPtr.UTC()
		toUTC = toPtr.UTC()
		if toUTC.After(nowUTC) {
			toUTC = nowUTC
		}
		if toUTC.Sub(fromUTC) > 90*24*time.Hour {
			fromUTC = toUTC.Add(-90 * 24 * time.Hour)
		}
		if toUTC.Sub(fromUTC) < 30*time.Second {
			fromUTC = toUTC.Add(-30 * time.Second)
		}
		dur = toUTC.Sub(fromUTC)
		bucketSec, labelFmt = chooseCustomBucket(dur)
		startEpoch := (fromUTC.Unix() / bucketSec) * bucketSec
		endEpoch := (toUTC.Unix() / bucketSec) * bucketSec
		points = int((endEpoch-startEpoch)/bucketSec) + 1
		if points < 2 {
			points = 2
		}
		if points > 240 {
			points = 240
		}
	} else {
		rangeKey, dur, bucketSec, points, labelFmt = ParseTelemetryRangeDuration(rangeParam)
		toUTC = nowUTC
		fromUTC = nowUTC.Add(-dur)
	}

	endEpoch := (toUTC.Unix() / bucketSec) * bucketSec
	startEpoch := endEpoch - int64(points-1)*bucketSec
	alignedFrom := time.Unix(startEpoch, 0).UTC()
	alignedTo := time.Unix(endEpoch+bucketSec-1, 0).UTC()
	if alignedTo.After(nowUTC) {
		alignedTo = nowUTC
	}

	// Pull live 1s RAM ring buffer whenever the window overlaps the last 65 minutes
	ringCutoff := nowUTC.Add(-65 * time.Minute)
	var ringHealth map[int64]domain.HealthSamplePoint
	var ringTraffic map[int64]domain.TrafficBucket
	useLiveRing := !alignedTo.Before(ringCutoff) && bucketSec <= 300
	if useLiveRing {
		ringHealth, ringTraffic = s.snapshotRingBuckets(startEpoch, endEpoch, bucketSec)
	}

	// 1. Build Traffic Series (high-res RAM ring for live sub-hour, activity_logs for <=72h, hourly_stats for >72h)
	var dbTraffic map[int64]domain.TrafficBucket
	if dur <= 72*time.Hour {
		if m, err := s.repo.ListBucketedTrafficFromLogsRange(ctx, alignedFrom, alignedTo, bucketSec); err == nil {
			dbTraffic = m
		}
	} else {
		if m, err := s.repo.ListBucketedHourlyStatsRange(ctx, alignedFrom, alignedTo, bucketSec); err == nil {
			dbTraffic = m
		}
	}

	series := make([]domain.TrafficBucket, 0, points)
	for i := 0; i < points; i++ {
		ep := startEpoch + int64(i)*bucketSec
		t := time.Unix(ep, 0).UTC()
		b, ok := dbTraffic[ep]
		if useLiveRing {
			if rb, rOk := ringTraffic[ep]; rOk {
				// Prefer ring buffer when bucket is sub-minute or when ring has fresher live data
				if !ok || bucketSec < 60 || rb.RequestsTotal >= b.RequestsTotal {
					b = rb
					ok = true
				}
			}
		}
		if !ok {
			b = domain.TrafficBucket{BucketStart: t}
		}
		b.Label = t.In(s.loc).Format(labelFmt)
		b.AvgLatencyMs = round1(b.AvgLatencyMs)
		b.P95LatencyMs = round1(b.P95LatencyMs)
		series = append(series, b)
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

	// 2. Build Peak-Preserving Hardware / Ping / GPU / Network Health Series
	healthMap, hErr := s.repo.ListBucketedHealthSamplesRange(ctx, alignedFrom, alignedTo, bucketSec)
	healthHistory := make([]domain.HealthSamplePoint, 0, points)
	for i := 0; i < points; i++ {
		ep := startEpoch + int64(i)*bucketSec
		t := time.Unix(ep, 0).UTC()
		var pt domain.HealthSamplePoint
		var ok bool
		if hErr == nil {
			pt, ok = healthMap[ep]
		}
		if useLiveRing {
			if rpt, rOk := ringHealth[ep]; rOk {
				if !ok || bucketSec < 60 {
					pt = rpt
					ok = true
				} else {
					// Merge live peaks into DB bucket so current active minute never lags
					if rpt.CPUPct > pt.CPUPct {
						pt.CPUPct = rpt.CPUPct
					}
					if rpt.NetRxBps > pt.NetRxBps {
						pt.NetRxBps = rpt.NetRxBps
					}
					if rpt.NetTxBps > pt.NetTxBps {
						pt.NetTxBps = rpt.NetTxBps
					}
					if rpt.APIP95Ms > pt.APIP95Ms {
						pt.APIP95Ms = rpt.APIP95Ms
					}
					if rpt.DBPingMs > pt.DBPingMs {
						pt.DBPingMs = rpt.DBPingMs
					}
					if rpt.GPUUtilPct > pt.GPUUtilPct {
						pt.GPUUtilPct = rpt.GPUUtilPct
					}
					if rpt.InFlightRequests > pt.InFlightRequests {
						pt.InFlightRequests = rpt.InFlightRequests
					}
				}
			}
		}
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

	topDownloaded, err := s.repo.ListTopDownloadedPhotos(ctx, s.cfg.ImgBaseURL(), 8)
	if err != nil || topDownloaded == nil {
		topDownloaded = []domain.TopDownloadedPhoto{}
	}

	var analytics *domain.RangeAnalytics
	var retention *domain.LogRetentionSummary
	if s.actLogs != nil {
		if an, err := s.actLogs.Repo().ComputeRangeAnalyticsBetween(ctx, alignedFrom, alignedTo); err == nil {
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
		FromAt:        alignedFrom,
		ToAt:          alignedTo,
		BucketSeconds: bucketSec,
		SamplePoints:  points,
		IsCustomRange: isCustom,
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
