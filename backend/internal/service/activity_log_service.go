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
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

const Retention90Days = 90 * 24 * time.Hour

type ActivityLogService struct {
	cfg       *config.Config
	repo      *repository.ActivityLogRepo
	log       *slog.Logger
	loc       *time.Location
	backupDir string

	ch       chan domain.SystemActivityLog
	stopCh   chan struct{}
	stopOnce sync.Once
	wg       sync.WaitGroup
	backupMu sync.Mutex
}

func NewActivityLogService(cfg *config.Config, repo *repository.ActivityLogRepo, log *slog.Logger) *ActivityLogService {
	loc, err := time.LoadLocation(cfg.AppTimezone)
	if err != nil {
		loc = time.FixedZone("Asia/Bangkok", 7*3600)
	}
	// Store 90-day log backups on fast SSD (MediaRoot/logs) instead of mechanical HDD
	backupDir := filepath.Join(cfg.MediaRoot, "logs", "_system_log_backups")
	_ = os.MkdirAll(backupDir, 0o750)

	s := &ActivityLogService{
		cfg:       cfg,
		repo:      repo,
		log:       log,
		loc:       loc,
		backupDir: backupDir,
		ch:        make(chan domain.SystemActivityLog, 4096),
		stopCh:    make(chan struct{}),
	}

	s.wg.Add(2)
	go s.flushLoop()
	go s.backupAndRetentionLoop()

	s.RecordSystemEvent("system_startup", "info", "เริ่มต้นระบบบันทึก Log ครบทุกความเคลื่อนไหว (อายุจัดเก็บ 90 วัน + สำรองข้อมูลอัตโนมัติ)", map[string]any{
		"retention_days": 90,
	})
	return s
}

func (s *ActivityLogService) Shutdown() {
	s.stopOnce.Do(func() {
		close(s.stopCh)
	})
	s.wg.Wait()
}

func (s *ActivityLogService) Enqueue(entry domain.SystemActivityLog) {
	if entry.CreatedAt.IsZero() {
		entry.CreatedAt = time.Now().UTC()
	}
	if len(entry.Category) == 0 {
		entry.Category = "http"
	}
	if len(entry.Severity) == 0 {
		entry.Severity = "info"
	}
	select {
	case s.ch <- entry:
	default:
		// Channel saturated — drop non-critical log without blocking live request
	}
}

func (s *ActivityLogService) RecordSystemEvent(action, severity, message string, extra map[string]any) {
	detail := map[string]any{"message": message}
	for k, v := range extra {
		detail[k] = v
	}
	s.Enqueue(domain.SystemActivityLog{
		CreatedAt:   time.Now().UTC(),
		Category:    "system",
		Severity:    severity,
		Action:      action,
		ActorType:   "system",
		ActorName:   "SC Photo System",
		ActorRole:   "system",
		DeviceType:  "server",
		BrowserName: "system",
		OSName:      "linux",
		Detail:      detail,
	})
}

func (s *ActivityLogService) RecordHTTPRequest(
	user *domain.User,
	visitorKey, clientIP, method, path, queryStr, userAgent, referer, reqID string,
	statusCode int,
	latencyMs float64,
	bytesSent int64,
) {
	// Dedicated silent monitor accounts skip HTTP activity logging when Monitor Mode is active
	if user != nil && user.MonitorModeActive {
		return
	}
	// Skip internal container healthcheck spam only
	if strings.HasPrefix(path, "/api/v1/health") || strings.HasPrefix(path, "/api/v1/status/traffic") {
		return
	}
	// Skip live telemetry & automated background polling heartbeats unless they failed
	if statusCode < 400 {
		if method == http.MethodGet && (strings.HasPrefix(path, "/api/v1/admin/telemetry") ||
			path == "/api/v1/admin/notifications" ||
			path == "/api/v1/admin/submissions/stats" ||
			path == "/api/v1/admin/vision/overview" ||
			path == "/api/v1/face/status" ||
			path == "/api/v1/vision/status" ||
			path == "/api/v1/notifications") {
			return
		}
		if method == http.MethodPost && path == "/api/v1/engagement/counts" {
			return
		}
	}

	device, browser, osName := ParseUserAgentMeta(userAgent)
	category, action := classifyHTTPAction(method, path, statusCode)
	severity := "info"
	if statusCode >= 500 || statusCode == 499 {
		severity = "error"
		category = "error"
	} else if statusCode == 429 || statusCode == 401 || statusCode == 403 {
		severity = "warn"
		if statusCode == 429 {
			category = "security"
		}
	} else if statusCode >= 400 || latencyMs >= 1500 {
		severity = "warn"
	}

	entry := domain.SystemActivityLog{
		CreatedAt:   time.Now().UTC(),
		Category:    category,
		Severity:    severity,
		Action:      action,
		ActorType:   "guest",
		ActorRole:   "guest",
		VisitorKey:  visitorKey,
		Method:      method,
		Path:        normalizePathForAnalytics(path),
		QueryString: truncateStr(sanitizeLoggedQuery(path, queryStr), 300),
		StatusCode:  statusCode,
		LatencyMs:   round2(latencyMs),
		BytesSent:   bytesSent,
		IPAddress:   clientIP,
		UserAgent:   truncateStr(userAgent, 300),
		DeviceType:  device,
		BrowserName: browser,
		OSName:      osName,
		Referer:     truncateStr(sanitizeLoggedReferer(referer), 260),
		RequestID:   reqID,
		TargetID:    extractPathTarget(path),
	}
	if user != nil {
		uid := user.ID
		entry.ActorUserID = &uid
		entry.ActorEmail = user.Email
		entry.ActorName = user.DisplayName
		entry.ActorRole = string(user.Role)
		entry.ActorType = string(user.Role)
	}
	s.Enqueue(entry)
}

func (s *ActivityLogService) RecordClientEvent(
	user *domain.User,
	visitorKey, clientIP, userAgent, referer, reqID string,
	action, pagePath, targetType, targetID string,
	detail map[string]any,
) {
	if user != nil && user.MonitorModeActive {
		return
	}
	device, browser, osName := ParseUserAgentMeta(userAgent)
	act := strings.TrimSpace(action)
	if len(act) == 0 || len(act) > 64 {
		act = "client_event"
	}
	cat := "user_action"
	if user != nil && user.Role.Rank() >= domain.RolePhotographer.Rank() && strings.HasPrefix(pagePath, "/admin") {
		cat = "admin_action"
	}
	safeDetail := detail
	if len(safeDetail) > 0 {
		if rawJSON, mErr := json.Marshal(safeDetail); mErr != nil || len(rawJSON) > 2048 {
			safeDetail = map[string]any{"truncated": true}
		}
	}
	entry := domain.SystemActivityLog{
		CreatedAt:   time.Now().UTC(),
		Category:    cat,
		Severity:    "info",
		Action:      act,
		ActorType:   "guest",
		ActorRole:   "guest",
		VisitorKey:  visitorKey,
		Method:      "EVENT",
		Path:        truncateStr(strings.TrimSpace(pagePath), 180),
		StatusCode:  200,
		IPAddress:   clientIP,
		UserAgent:   truncateStr(userAgent, 300),
		DeviceType:  device,
		BrowserName: browser,
		OSName:      osName,
		Referer:     truncateStr(sanitizeLoggedReferer(referer), 260),
		RequestID:   reqID,
		TargetType:  truncateStr(strings.TrimSpace(targetType), 48),
		TargetID:    truncateStr(strings.TrimSpace(targetID), 120),
		Detail:      safeDetail,
	}
	if user != nil {
		uid := user.ID
		entry.ActorUserID = &uid
		entry.ActorEmail = user.Email
		entry.ActorName = user.DisplayName
		entry.ActorRole = string(user.Role)
		entry.ActorType = string(user.Role)
	}
	s.Enqueue(entry)
}

const maxRetainedActivityLogs = 2000

// RetainFailedLogBatch prepends a failed DB flush batch back ahead of current buffered logs,
// keeping the newest maxRetainedActivityLogs entries so transient DB failures do not lose logs
// while strictly bounding RAM usage during prolonged outages.
func RetainFailedLogBatch(failed, current []domain.SystemActivityLog, maxCap int) []domain.SystemActivityLog {
	if maxCap <= 0 {
		maxCap = maxRetainedActivityLogs
	}
	combined := make([]domain.SystemActivityLog, 0, len(failed)+len(current))
	combined = append(combined, failed...)
	combined = append(combined, current...)
	if len(combined) > maxCap {
		combined = combined[len(combined)-maxCap:]
	}
	return combined
}

func (s *ActivityLogService) flushLoop() {
	defer s.wg.Done()
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	buf := make([]domain.SystemActivityLog, 0, 150)
	flush := func() bool {
		if len(buf) == 0 {
			return true
		}
		batchSize := len(buf)
		if batchSize > 150 {
			batchSize = 150
		}
		batch := make([]domain.SystemActivityLog, batchSize)
		copy(batch, buf[:batchSize])
		buf = buf[batchSize:]
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		err := s.repo.BatchInsert(ctx, batch)
		cancel()
		if err != nil {
			buf = RetainFailedLogBatch(batch, buf, maxRetainedActivityLogs)
			s.log.Warn("failed flushing system activity logs (retained in memory for retry)", "count", len(batch), "buffered_total", len(buf), "error", err.Error())
			return false
		}
		return true
	}

	for {
		select {
		case <-s.stopCh:
			for {
				select {
				case item := <-s.ch:
					buf = append(buf, item)
					if len(buf) >= 150 {
						if !flush() {
							return
						}
					}
				default:
					for len(buf) > 0 {
						if !flush() {
							return
						}
					}
					return
				}
			}
		case item := <-s.ch:
			buf = append(buf, item)
			if len(buf) >= 150 {
				flush()
			}
		case <-ticker.C:
			flush()
		}
	}
}

func (s *ActivityLogService) backupAndRetentionLoop() {
	defer s.wg.Done()

	// Initial check 25s after boot so API readiness stays instantaneous
	initTimer := time.NewTimer(25 * time.Second)
	select {
	case <-s.stopCh:
		initTimer.Stop()
		return
	case <-initTimer.C:
		s.runScheduledBackupAndPrune()
	}

	ticker := time.NewTicker(6 * time.Hour)
	defer ticker.Stop()

	for {
		select {
		case <-s.stopCh:
			return
		case <-ticker.C:
			s.runScheduledBackupAndPrune()
		}
	}
}

func (s *ActivityLogService) runScheduledBackupAndPrune() {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if _, err := s.RunBackupNow(ctx, "scheduled"); err != nil {
		s.log.Warn("scheduled log backup failed; skipping retention prune to prevent data loss", "error", err.Error())
		return
	}
	// Strictly enforce 90-day retention ONLY AFTER backup succeeds
	cutoff := time.Now().UTC().Add(-Retention90Days)
	deleted, err := s.repo.PruneOlderThan(ctx, cutoff)
	if err == nil && deleted > 0 {
		s.RecordSystemEvent("retention_prune_90d", "info", fmt.Sprintf("ล้างข้อมูล Log ที่เกินอายุ 90 วันแล้วจำนวน %d แถว", deleted), map[string]any{
			"deleted_rows": deleted,
			"cutoff_utc":   cutoff.Format(time.RFC3339),
		})
	}
	s.pruneOldBackupFiles(cutoff)
}

func (s *ActivityLogService) RunBackupNow(ctx context.Context, reason string) (*domain.LogBackupRun, error) {
	s.backupMu.Lock()
	defer s.backupMu.Unlock()

	now := time.Now().UTC()
	nowLocal := now.In(s.loc)
	var since time.Time
	if lastEnd, err := s.repo.LastCompletedBackupEnd(ctx); err == nil && lastEnd != nil && !lastEnd.IsZero() && reason == "scheduled" {
		since = *lastEnd
	} else {
		since = now.Add(-Retention90Days)
	}
	if since.After(now) {
		since = now.Add(-6 * time.Hour)
	}

	monthDir := filepath.Join(s.backupDir, nowLocal.Format("2006-01"))
	if err := os.MkdirAll(monthDir, 0o750); err != nil {
		return nil, err
	}

	filename := fmt.Sprintf("scphoto-logs-%s-%s.jsonl.gz", nowLocal.Format("20060102-150405"), reason)
	fullPath := filepath.Join(monthDir, filename)
	tmpPath := fullPath + ".tmp"

	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return nil, err
	}
	hasher := sha256.New()
	mw := io.MultiWriter(f, hasher)
	gz := gzip.NewWriter(mw)
	enc := json.NewEncoder(gz)

	rowCount, streamErr := s.repo.StreamLogsForBackup(ctx, since, now, func(item domain.SystemActivityLog) error {
		return enc.Encode(item)
	})
	closeGzErr := gz.Close()
	closeFileErr := f.Close()

	run := &domain.LogBackupRun{
		BackupDate:    nowLocal.Format("2006-01-02"),
		TriggerReason: reason,
		Filename:      filename,
		FilePath:      fullPath,
		PeriodStart:   since,
		PeriodEnd:     now,
		RowCount:      rowCount,
		Status:        "completed",
	}

	if streamErr != nil || closeGzErr != nil || closeFileErr != nil {
		_ = os.Remove(tmpPath)
		run.Status = "failed"
		if streamErr != nil {
			run.ErrorMessage = streamErr.Error()
		} else if closeGzErr != nil {
			run.ErrorMessage = closeGzErr.Error()
		} else {
			run.ErrorMessage = closeFileErr.Error()
		}
		_ = s.repo.InsertBackupRun(ctx, run)
		return run, fmt.Errorf("backup failed: %s", run.ErrorMessage)
	}

	if err := os.Rename(tmpPath, fullPath); err != nil {
		_ = os.Remove(tmpPath)
		return nil, err
	}
	if fi, err := os.Stat(fullPath); err == nil {
		run.FileSizeBytes = fi.Size()
	}
	run.SHA256 = hex.EncodeToString(hasher.Sum(nil))

	if err := s.repo.InsertBackupRun(ctx, run); err != nil {
		return run, err
	}
	s.RecordSystemEvent("log_backup_completed", "info", fmt.Sprintf("สำรอง Log %d รายการ (%s) ลง HDD สำเร็จ", rowCount, filename), map[string]any{
		"filename": filename,
		"rows":     rowCount,
		"bytes":    run.FileSizeBytes,
		"reason":   reason,
	})
	return run, nil
}

func (s *ActivityLogService) pruneOldBackupFiles(cutoff time.Time) {
	_ = filepath.Walk(s.backupDir, func(path string, info os.FileInfo, err error) error {
		if err != nil || info == nil || info.IsDir() {
			return nil
		}
		if strings.HasSuffix(info.Name(), ".jsonl.gz") && info.ModTime().UTC().Before(cutoff) {
			_ = os.Remove(path)
		}
		return nil
	})
}

func (s *ActivityLogService) Repo() *repository.ActivityLogRepo {
	return s.repo
}

func ParseUserAgentMeta(ua string) (device, browser, osName string) {
	low := strings.ToLower(ua)
	if len(low) == 0 {
		return "unknown", "unknown", "unknown"
	}

	// Bot detection
	if strings.Contains(low, "bot") || strings.Contains(low, "crawler") || strings.Contains(low, "spider") || strings.Contains(low, "wget") || strings.Contains(low, "curl") {
		device = "bot"
	} else if strings.Contains(low, "ipad") || strings.Contains(low, "tablet") {
		device = "tablet"
	} else if strings.Contains(low, "mobile") || strings.Contains(low, "iphone") || strings.Contains(low, "android") {
		device = "mobile"
	} else {
		device = "desktop"
	}

	// OS detection
	switch {
	case strings.Contains(low, "iphone") || strings.Contains(low, "ipad") || strings.Contains(low, "ios"):
		osName = "iOS"
	case strings.Contains(low, "android"):
		osName = "Android"
	case strings.Contains(low, "windows"):
		osName = "Windows"
	case strings.Contains(low, "mac os") || strings.Contains(low, "macintosh"):
		osName = "macOS"
	case strings.Contains(low, "linux"):
		osName = "Linux"
	default:
		osName = "Other"
	}

	// Browser / In-App Browser detection
	switch {
	case strings.Contains(low, "line/"):
		browser = "LINE In-App"
	case strings.Contains(low, "instagram"):
		browser = "Instagram In-App"
	case strings.Contains(low, "fban") || strings.Contains(low, "fbav"):
		browser = "Facebook In-App"
	case strings.Contains(low, "edg/"):
		browser = "Edge"
	case strings.Contains(low, "opr/") || strings.Contains(low, "opera"):
		browser = "Opera"
	case strings.Contains(low, "firefox") || strings.Contains(low, "fxios"):
		browser = "Firefox"
	case strings.Contains(low, "chrome") || strings.Contains(low, "crios"):
		browser = "Chrome"
	case strings.Contains(low, "safari"):
		browser = "Safari"
	case device == "bot":
		browser = "Bot"
	default:
		browser = "Other"
	}
	return device, browser, osName
}

func classifyHTTPAction(method, path string, statusCode int) (category, action string) {
	if statusCode == 429 {
		return "security", "rate_limited"
	}
	switch {
	case strings.HasPrefix(path, "/api/v1/auth/"):
		if strings.Contains(path, "/callback/") {
			return "auth", "login_callback"
		}
		if strings.Contains(path, "/login") {
			return "auth", "login_start"
		}
		if strings.Contains(path, "/logout") {
			return "auth", "logout"
		}
		return "auth", "session_check"
	case strings.HasPrefix(path, "/api/v1/uploads/"):
		return "upload", "staff_upload"
	case strings.HasPrefix(path, "/api/v1/admin/"):
		if method == http.MethodGet {
			return "admin_action", "admin_view"
		}
		return "admin_action", "admin_mutate"
	case strings.HasPrefix(path, "/api/v1/downloads/zip"):
		return "download", "zip_download"
	case strings.HasSuffix(path, "/download"):
		return "download", "photo_download"
	case strings.HasSuffix(path, "/like"):
		return "user_action", "photo_like"
	case strings.HasSuffix(path, "/favorite"):
		return "user_action", "photo_favorite"
	case strings.HasSuffix(path, "/drop-alert"):
		return "user_action", "event_drop_alert"
	case path == "/api/v1/me/wrapped":
		return "user_action", "wrapped_view"
	case path == "/api/v1/photos/random":
		return "user_action", "shuffle_throwback"
	case path == "/api/v1/photos/trending":
		return "user_action", "trending_view"
	case strings.HasPrefix(path, "/api/v1/takedowns"):
		return "user_action", "takedown_request"
	case strings.HasPrefix(path, "/api/v1/photos"):
		return "http", "gallery_browse"
	case strings.HasPrefix(path, "/api/v1/events"):
		return "http", "events_browse"
	default:
		return "http", "api_request"
	}
}

func normalizePathForAnalytics(p string) string {
	parts := strings.Split(p, "/")
	for i, seg := range parts {
		if len(seg) == 36 && strings.Count(seg, "-") == 4 {
			parts[i] = ":id"
		} else if strings.HasPrefix(seg, "IMG-") && len(seg) >= 8 {
			parts[i] = ":code"
		}
	}
	return strings.Join(parts, "/")
}

func extractPathTarget(p string) string {
	parts := strings.Split(p, "/")
	for _, seg := range parts {
		if (len(seg) == 36 && strings.Count(seg, "-") == 4) || strings.HasPrefix(seg, "IMG-") {
			return seg
		}
	}
	return ""
}

func sanitizeLoggedQuery(path, rawQuery string) string {
	trimmed := strings.TrimSpace(rawQuery)
	if trimmed == "" || strings.HasPrefix(path, "/api/v1/auth/") {
		return ""
	}
	vals, err := url.ParseQuery(trimmed)
	if err != nil {
		return ""
	}
	for k := range vals {
		lk := strings.ToLower(strings.TrimSpace(k))
		if lk == "code" || lk == "state" || lk == "nonce" || lk == "verifier" ||
			strings.Contains(lk, "token") || strings.Contains(lk, "secret") ||
			strings.Contains(lk, "password") || strings.Contains(lk, "csrf") ||
			strings.Contains(lk, "session") || lk == "key" || lk == "sig" || lk == "signature" {
			vals.Set(k, "[REDACTED]")
		}
	}
	return vals.Encode()
}

func sanitizeLoggedReferer(rawReferer string) string {
	trimmed := strings.TrimSpace(rawReferer)
	if trimmed == "" {
		return ""
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return ""
	}
	parsed.RawQuery = ""
	parsed.Fragment = ""
	return parsed.String()
}

func truncateStr(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max]
}
