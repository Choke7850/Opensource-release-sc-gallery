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
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
)

const (
	MaxReportImages           = 5
	MaxReportVideos           = 1
	MaxReportImageBytes       = 10 << 20  // 10 MB per image
	MaxReportVideoBytes       = 300 << 20 // 300 MB per video (via chunked upload)
	MaxReportVideoDurationSec = 420       // 7 minutes max
	ReportVideoChunkSize      = 16 << 20  // 16 MB per chunk (safely under Cloudflare 100 MB cap)
	MaxVideoSessionsPerUser   = 2
	MaxVideoSessionsGlobal    = 20
)

type videoUploadSession struct {
	ID            uuid.UUID
	UserID        uuid.UUID
	Filename      string
	MimeType      string
	Ext           string
	TotalSize     int64
	DurationSec   float64
	TotalChunks   int
	UploadedSet   map[int]bool
	Assembling    bool
	Ready         bool
	AssembledPath string
	CreatedAt     time.Time
}

type IssueReportService struct {
	cfg           *config.Config
	repo          *repository.IssueReportRepo
	audits        *repository.AuditRepo
	notifs        *NotificationService
	log           *slog.Logger
	videoMu       sync.Mutex
	videoSessions map[uuid.UUID]*videoUploadSession
}

func NewIssueReportService(
	cfg *config.Config,
	repo *repository.IssueReportRepo,
	audits *repository.AuditRepo,
	notifs *NotificationService,
	log *slog.Logger,
) *IssueReportService {
	svc := &IssueReportService{
		cfg:           cfg,
		repo:          repo,
		audits:        audits,
		notifs:        notifs,
		log:           log,
		videoSessions: make(map[uuid.UUID]*videoUploadSession),
	}
	// Sweep orphaned video chunk directories left over from any previous restart
	svc.sweepOrphanVideoChunkDirs()
	go svc.runVideoCleanupLoop()
	return svc
}

func (s *IssueReportService) sweepOrphanVideoChunkDirs() {
	base := s.videoChunkBaseDir()
	entries, err := os.ReadDir(base)
	if err != nil {
		return
	}
	cutoff := time.Now().Add(-2 * time.Hour)
	for _, ent := range entries {
		if !ent.IsDir() {
			continue
		}
		info, err := ent.Info()
		if err != nil {
			continue
		}
		s.videoMu.Lock()
		uid, parseErr := uuid.Parse(ent.Name())
		_, active := s.videoSessions[uid]
		s.videoMu.Unlock()
		if parseErr != nil || (!active && info.ModTime().Before(cutoff)) {
			_ = os.RemoveAll(filepath.Join(base, ent.Name()))
		}
	}
}

func (s *IssueReportService) runVideoCleanupLoop() {
	ticker := time.NewTicker(30 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		s.videoMu.Lock()
		s.purgeExpiredVideoSessionsLocked()
		s.videoMu.Unlock()
		s.sweepOrphanVideoChunkDirs()
	}
}

type SubmitManualReportInput struct {
	Urgency        string
	Category       string
	Title          string
	Description    string
	AttachmentNote string
	PageURL        string
	GuestName      string
	VideoSessionID string
	ImageFiles     []*multipart.FileHeader
	VideoFile      *multipart.FileHeader
}

type SubmitAutoReportInput struct {
	Category         string
	Title            string
	Description      string
	PageURL          string
	ErrorFingerprint string
	ErrorStack       string
}

func generateTicketCode(prefix string) string {
	b := make([]byte, 3)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s-%s", prefix, strings.ToUpper(hex.EncodeToString(b)))
}

func sanitizeIssueCategory(cat string) string {
	switch strings.ToLower(strings.TrimSpace(cat)) {
	case "bug", "loading", "download", "ai_face", "auth", "ui_ux", "auto_runtime", "auto_api", "other":
		return strings.ToLower(strings.TrimSpace(cat))
	default:
		return "bug"
	}
}

func detectSafeImageExt(head []byte) (string, string, bool) {
	if len(head) >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF {
		return ".jpg", "image/jpeg", true
	}
	if len(head) >= 8 && bytes.Equal(head[:8], []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}) {
		return ".png", "image/png", true
	}
	if len(head) >= 12 && bytes.Equal(head[:4], []byte("RIFF")) && bytes.Equal(head[8:12], []byte("WEBP")) {
		return ".webp", "image/webp", true
	}
	if len(head) >= 6 && (bytes.Equal(head[:6], []byte("GIF87a")) || bytes.Equal(head[:6], []byte("GIF89a"))) {
		return ".gif", "image/gif", true
	}
	return "", "", false
}

func detectSafeVideoExt(head []byte) (string, string, bool) {
	// MP4 / MOV ISO Base Media File Format: bytes 4..7 == "ftyp" with strict video major-brand allowlist
	if len(head) >= 12 && bytes.Equal(head[4:8], []byte("ftyp")) {
		brand := string(head[8:12])
		switch brand {
		case "qt  ":
			return ".mov", "video/quicktime", true
		case "isom", "iso2", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "MSNV", "3gp4", "3gp5", "3gp6", "f4v ":
			return ".mp4", "video/mp4", true
		default:
			return "", "", false
		}
	}
	// WebM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
	if len(head) >= 4 && head[0] == 0x1A && head[1] == 0x45 && head[2] == 0xDF && head[3] == 0xA3 {
		return ".webm", "video/webm", true
	}
	return "", "", false
}

func (s *IssueReportService) sanitizeReportPageURL(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if strings.HasPrefix(trimmed, "/") && !strings.HasPrefix(trimmed, "//") && !strings.Contains(trimmed, "\\") {
		return truncateReportStr(trimmed, 500)
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return ""
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "https" && scheme != "http" {
		return ""
	}
	h := strings.ToLower(u.Hostname())
	if !security.SecureEqualFold(h, s.cfg.GalleryPublicHost) && !security.SecureEqualFold(h, s.cfg.GalleryAdminHost) {
		return ""
	}
	u.Fragment = ""
	return truncateReportStr(u.String(), 500)
}

func (s *IssueReportService) storageBaseDir() string {
	return filepath.Join(s.cfg.OriginalsRoot, "_issue_reports")
}

func (s *IssueReportService) SubmitManual(
	ctx context.Context,
	actor *domain.User,
	in SubmitManualReportInput,
	ip, ua, reqID string,
) (*domain.IssueReport, error) {
	videoSessIDStr := strings.TrimSpace(in.VideoSessionID)
	hasMedia := len(in.ImageFiles) > 0 || in.VideoFile != nil || videoSessIDStr != ""
	if hasMedia && actor == nil {
		return nil, domain.NewError(
			http.StatusUnauthorized,
			"LOGIN_REQUIRED_FOR_MEDIA",
			"กรุณาเข้าสู่ระบบก่อนแนบรูปภาพหรือวิดีโอ (สำหรับรายงานข้อความทั่วไปสามารถส่งได้โดยไม่ต้องเข้าสู่ระบบ)",
			nil,
		)
	}
	if in.VideoFile != nil && videoSessIDStr != "" {
		return nil, domain.NewError(http.StatusBadRequest, "TOO_MANY_VIDEOS", "แนบวิดีโอได้สูงสุด 1 คลิปต่อการรายงาน 1 ครั้ง", nil)
	}
	if len(in.ImageFiles) > MaxReportImages {
		return nil, domain.NewError(
			http.StatusBadRequest,
			"TOO_MANY_IMAGES",
			fmt.Sprintf("แนบรูปภาพได้สูงสุด %d รูปต่อการรายงาน 1 ครั้ง", MaxReportImages),
			nil,
		)
	}

	// Layer-2 Backend Profanity, Spam, Gibberish & Code Injection Filter
	title := strings.TrimSpace(in.Title)
	desc := strings.TrimSpace(in.Description)
	attNote := strings.TrimSpace(in.AttachmentNote)
	guestName := strings.TrimSpace(in.GuestName)
	pageURL := s.sanitizeReportPageURL(in.PageURL)

	if len([]rune(title)) > 160 {
		return nil, domain.NewError(http.StatusBadRequest, "TITLE_TOO_LONG", "หัวข้อรายงานต้องไม่เกิน 160 ตัวอักษร", nil)
	}
	if len([]rune(desc)) > 4000 {
		return nil, domain.NewError(http.StatusBadRequest, "DESCRIPTION_TOO_LONG", "รายละเอียดปัญหาต้องไม่เกิน 4,000 ตัวอักษร", nil)
	}
	if len([]rune(attNote)) > 1500 {
		return nil, domain.NewError(http.StatusBadRequest, "ATTACHMENT_NOTE_TOO_LONG", "คำอธิบายไฟล์แนบต้องไม่เกิน 1,500 ตัวอักษร", nil)
	}
	if len(pageURL) > 500 {
		pageURL = pageURL[:500]
	}

	if res := security.ValidateShortField(title, 4, false); !res.Valid {
		return nil, domain.NewError(http.StatusBadRequest, "CONTENT_FILTER_TITLE", "หัวข้อปัญหาไม่ผ่านการตรวจสอบ: "+res.Error, nil)
	}
	if res := security.ValidateTextFast(desc, 10, false); !res.Valid {
		return nil, domain.NewError(http.StatusBadRequest, "CONTENT_FILTER_DESCRIPTION", res.Error, nil)
	}
	if attNote != "" {
		if res := security.ValidateShortField(attNote, 4, false); !res.Valid {
			return nil, domain.NewError(http.StatusBadRequest, "CONTENT_FILTER_ATTACHMENT_NOTE", "คำอธิบายรูป/วิดีโอไม่ผ่านการตรวจสอบ: "+res.Error, nil)
		}
	}
	if guestName != "" && actor == nil {
		if len([]rune(guestName)) > 80 {
			return nil, domain.NewError(http.StatusBadRequest, "NAME_TOO_LONG", "ชื่อผู้แจ้งต้องไม่เกิน 80 ตัวอักษร", nil)
		}
		if res := security.ValidateShortField(guestName, 2, false); !res.Valid {
			return nil, domain.NewError(http.StatusBadRequest, "CONTENT_FILTER_NAME", "ชื่อผู้แจ้งไม่ผ่านการตรวจสอบ: "+res.Error, nil)
		}
	}

	urgency := domain.IssueUrgencyNormal
	if strings.EqualFold(strings.TrimSpace(in.Urgency), "urgent") {
		urgency = domain.IssueUrgencyUrgent
	}
	cat := sanitizeIssueCategory(in.Category)

	reportID := uuid.New()
	reportDir := filepath.Join(s.storageBaseDir(), reportID.String())
	savedFiles := make([]string, 0, len(in.ImageFiles)+1)
	cleanupSaved := func() {
		for _, p := range savedFiles {
			_ = os.Remove(p)
		}
		if hasMedia {
			_ = os.Remove(reportDir)
		}
	}

	atts := make([]repository.CreateAttachmentInput, 0, len(in.ImageFiles)+1)
	if hasMedia {
		if err := os.MkdirAll(reportDir, 0o750); err != nil {
			return nil, fmt.Errorf("create report media dir: %w", err)
		}

		// Save up to 5 images
		for _, fh := range in.ImageFiles {
			if fh == nil {
				continue
			}
			if fh.Size <= 0 || fh.Size > MaxReportImageBytes {
				cleanupSaved()
				return nil, domain.NewError(http.StatusBadRequest, "IMAGE_SIZE_INVALID", "รูปภาพแต่ละไฟล์ต้องมีขนาดไม่เกิน 10 MB", nil)
			}
			att, absPath, err := s.saveAttachmentFile(reportID, reportDir, fh, "image", MaxReportImageBytes)
			if err != nil {
				cleanupSaved()
				return nil, err
			}
			savedFiles = append(savedFiles, absPath)
			atts = append(atts, att)
		}

		// Save up to 1 video (either direct small upload or chunked assembled session up to 300 MB / 7 min)
		if in.VideoFile != nil {
			if in.VideoFile.Size <= 0 || in.VideoFile.Size > MaxReportVideoBytes {
				cleanupSaved()
				return nil, domain.NewError(http.StatusBadRequest, "VIDEO_SIZE_INVALID", "ไฟล์วิดีโอต้องมีขนาดไม่เกิน 300 MB", nil)
			}
			att, absPath, err := s.saveAttachmentFile(reportID, reportDir, in.VideoFile, "video", MaxReportVideoBytes)
			if err != nil {
				cleanupSaved()
				return nil, err
			}
			savedFiles = append(savedFiles, absPath)
			atts = append(atts, att)
		} else if videoSessIDStr != "" {
			att, absPath, err := s.consumeReadyVideoSession(actor, videoSessIDStr, reportID, reportDir)
			if err != nil {
				cleanupSaved()
				return nil, err
			}
			savedFiles = append(savedFiles, absPath)
			atts = append(atts, att)
		}
	}

	var reporterID *uuid.UUID
	reporterName := guestName
	reporterEmail := ""
	if actor != nil {
		idCopy := actor.ID
		reporterID = &idCopy
		reporterName = actor.DisplayName
		reporterEmail = actor.Email
	}
	if reporterName == "" {
		reporterName = "ผู้ใช้งานทั่วไป (ไม่ได้เข้าสู่ระบบ)"
	}

	ticketPrefix := "REP"
	if urgency == domain.IssueUrgencyUrgent {
		ticketPrefix = "URG"
	}

	rep, err := s.repo.Create(ctx, repository.CreateIssueReportInput{
		ID:             reportID,
		TicketCode:     generateTicketCode(ticketPrefix),
		Source:         domain.IssueSourceManual,
		Urgency:        urgency,
		Category:       cat,
		Title:          title,
		Description:    desc,
		AttachmentNote: attNote,
		PageURL:        pageURL,
		ReporterUserID: reporterID,
		ReporterName:   reporterName,
		ReporterEmail:  reporterEmail,
		ReporterIP:     ip,
		UserAgent:      truncateReportStr(ua, 240),
	}, atts)
	if err != nil {
		cleanupSaved()
		return nil, err
	}

	if s.notifs != nil {
		s.notifs.NotifyIssueReportSubmitted(rep)
	}
	if s.audits != nil {
		_ = s.audits.Insert(ctx, reporterID, reporterEmail, "issue_report.submit", "issue_report", rep.ID.String(), map[string]any{
			"ticket_code": rep.TicketCode,
			"urgency":     string(rep.Urgency),
			"category":    rep.Category,
			"attachments": len(rep.Attachments),
		}, ip, reqID)
	}
	return rep, nil
}

func (s *IssueReportService) saveAttachmentFile(
	reportID uuid.UUID,
	reportDir string,
	fh *multipart.FileHeader,
	mediaType string,
	maxBytes int64,
) (repository.CreateAttachmentInput, string, error) {
	f, err := fh.Open()
	if err != nil {
		return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "FILE_OPEN_FAILED", "ไม่สามารถอ่านไฟล์ที่อัปโหลดได้", nil)
	}
	defer f.Close()

	head := make([]byte, 512)
	n, err := io.ReadFull(f, head)
	if err != nil && err != io.ErrUnexpectedEOF && err != io.EOF {
		return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "FILE_READ_FAILED", "ไม่สามารถอ่านหัวไฟล์ได้", nil)
	}
	head = head[:n]

	var ext, mimeType string
	var ok bool
	if mediaType == "image" {
		ext, mimeType, ok = detectSafeImageExt(head)
		if !ok {
			return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "UNSUPPORTED_IMAGE", "รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG, WebP หรือ GIF เท่านั้น", nil)
		}
	} else {
		ext, mimeType, ok = detectSafeVideoExt(head)
		if !ok {
			return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "UNSUPPORTED_VIDEO", "รองรับเฉพาะไฟล์วิดีโอ MP4, WebM หรือ MOV เท่านั้น", nil)
		}
	}

	attID := uuid.New()
	relPath := filepath.Join(reportID.String(), attID.String()+ext)
	absPath := filepath.Join(reportDir, attID.String()+ext)

	out, err := os.OpenFile(absPath, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0o640)
	if err != nil {
		return repository.CreateAttachmentInput{}, "", fmt.Errorf("create attachment file: %w", err)
	}

	writtenHead, err := out.Write(head)
	if err != nil {
		_ = out.Close()
		_ = os.Remove(absPath)
		return repository.CreateAttachmentInput{}, "", fmt.Errorf("write attachment head: %w", err)
	}

	limited := io.LimitReader(f, maxBytes-int64(writtenHead)+1)
	writtenRest, err := io.Copy(out, limited)
	_ = out.Close()
	if err != nil {
		_ = os.Remove(absPath)
		return repository.CreateAttachmentInput{}, "", fmt.Errorf("write attachment body: %w", err)
	}
	totalBytes := int64(writtenHead) + writtenRest
	if totalBytes > maxBytes {
		_ = os.Remove(absPath)
		return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "ATTACHMENT_TOO_LARGE", "ไฟล์แนบมีขนาดเกินที่กำหนด", nil)
	}

	cleanName := filepath.Base(strings.TrimSpace(fh.Filename))
	if cleanName == "" || cleanName == "." || cleanName == "/" {
		cleanName = attID.String() + ext
	}
	if len([]rune(cleanName)) > 120 {
		cleanName = string([]rune(cleanName)[:120])
	}

	return repository.CreateAttachmentInput{
		ID:        attID,
		ReportID:  reportID,
		MediaType: mediaType,
		Filename:  cleanName,
		MimeType:  mimeType,
		SizeBytes: totalBytes,
		RelPath:   filepath.ToSlash(relPath),
	}, absPath, nil
}

func (s *IssueReportService) SubmitAuto(
	ctx context.Context,
	actor *domain.User,
	in SubmitAutoReportInput,
	ip, ua string,
) (*domain.IssueReport, bool, error) {
	title := truncateReportStr(strings.TrimSpace(in.Title), 180)
	desc := truncateReportStr(strings.TrimSpace(in.Description), 3000)
	stack := truncateReportStr(strings.TrimSpace(in.ErrorStack), 4000)
	pageURL := s.sanitizeReportPageURL(in.PageURL)
	if title == "" {
		title = "ตรวจพบข้อผิดพลาดฝั่งหน้าเว็บอัตโนมัติ"
	}
	if desc == "" {
		desc = title
	}

	// Compute fingerprint strictly server-side so unauthenticated callers cannot bypass 60m deduplication
	routePath := pageURL
	if parsed, pErr := url.Parse(pageURL); pErr == nil && parsed.Path != "" {
		routePath = parsed.Path
	}
	normTitle := strings.ToLower(truncateReportStr(title, 80))
	sum := sha256.Sum256([]byte(sanitizeIssueCategory(in.Category) + "|" + routePath + "|" + normTitle))
	fp := hex.EncodeToString(sum[:16])

	// Deduplicate identical errors within 60 minutes
	existing, err := s.repo.IncrementRecentAutoByFingerprint(ctx, fp)
	if err != nil {
		return nil, false, err
	}
	if existing != nil {
		return existing, true, nil
	}

	var reporterID *uuid.UUID
	reporterName := "ระบบตรวจจับอัตโนมัติ (ผู้เยี่ยมชม)"
	reporterEmail := ""
	if actor != nil {
		idCopy := actor.ID
		reporterID = &idCopy
		reporterName = actor.DisplayName
		reporterEmail = actor.Email
	}

	cat := sanitizeIssueCategory(in.Category)
	if cat == "bug" {
		cat = "auto_runtime"
	}

	rep, err := s.repo.Create(ctx, repository.CreateIssueReportInput{
		ID:               uuid.New(),
		TicketCode:       generateTicketCode("AUTO"),
		Source:           domain.IssueSourceAuto,
		Urgency:          domain.IssueUrgencyNormal,
		Category:         cat,
		Title:            title,
		Description:      desc,
		PageURL:          pageURL,
		ErrorFingerprint: fp,
		ErrorStack:       stack,
		ReporterUserID:   reporterID,
		ReporterName:     reporterName,
		ReporterEmail:    reporterEmail,
		ReporterIP:       ip,
		UserAgent:        truncateReportStr(ua, 240),
	}, nil)
	if err != nil {
		return nil, false, err
	}

	if s.notifs != nil {
		s.notifs.NotifyIssueReportSubmitted(rep)
	}
	return rep, false, nil
}

func (s *IssueReportService) ListAdmin(ctx context.Context, status, source, urgency, search string, limit int) (*domain.IssueReportAdminList, error) {
	stats, err := s.repo.GetStats(ctx)
	if err != nil {
		return nil, err
	}
	reports, err := s.repo.ListAdmin(ctx, status, source, urgency, search, limit)
	if err != nil {
		return nil, err
	}
	return &domain.IssueReportAdminList{
		Stats:   stats,
		Reports: reports,
	}, nil
}

func (s *IssueReportService) UpdateAdmin(ctx context.Context, admin *domain.User, reportID uuid.UUID, statusStr, adminNote, ip, reqID string) (*domain.IssueReport, error) {
	var st domain.IssueReportStatus
	switch strings.ToLower(strings.TrimSpace(statusStr)) {
	case "open":
		st = domain.IssueStatusOpen
	case "investigating":
		st = domain.IssueStatusInvestigating
	case "resolved":
		st = domain.IssueStatusResolved
	case "dismissed":
		st = domain.IssueStatusDismissed
	default:
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_STATUS", "สถานะรายงานไม่ถูกต้อง", nil)
	}
	if len([]rune(adminNote)) > 2000 {
		return nil, domain.NewError(http.StatusBadRequest, "ADMIN_NOTE_TOO_LONG", "บันทึกผู้ดูแลต้องไม่เกิน 2,000 ตัวอักษร", nil)
	}

	rep, err := s.repo.UpdateAdminStatus(ctx, reportID, st, adminNote, admin.ID)
	if err != nil {
		return nil, err
	}
	if s.audits != nil {
		_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "issue_report.update_status", "issue_report", rep.ID.String(), map[string]any{
			"ticket_code": rep.TicketCode,
			"status":      string(rep.Status),
		}, ip, reqID)
	}
	if s.notifs != nil && rep.ReporterUserID != nil && (st == domain.IssueStatusResolved || st == domain.IssueStatusInvestigating || st == domain.IssueStatusDismissed) {
		s.notifs.NotifyIssueReportUpdated(rep, admin.DisplayName)
	}
	return rep, nil
}

func (s *IssueReportService) ResolveAttachmentFile(ctx context.Context, reportID, attID uuid.UUID) (*domain.IssueReportAttachment, string, error) {
	att, err := s.repo.FindAttachment(ctx, reportID, attID)
	if err != nil {
		return nil, "", err
	}
	baseDir := filepath.Clean(s.storageBaseDir())
	absPath := filepath.Clean(filepath.Join(baseDir, filepath.FromSlash(att.RelPath)))
	if !strings.HasPrefix(absPath, baseDir+string(os.PathSeparator)) {
		return nil, "", domain.ErrNotFound
	}
	if _, err := os.Stat(absPath); err != nil {
		return nil, "", domain.ErrNotFound
	}
	return att, absPath, nil
}

func truncateReportStr(s string, maxRunes int) string {
	r := []rune(s)
	if len(r) <= maxRunes {
		return s
	}
	return string(r[:maxRunes])
}

// --- Chunked Video Upload for Issue Reports (max 300 MB, max 7 minutes, 16 MB chunks) ---

type VideoUploadInitResponse struct {
	SessionID   string `json:"session_id"`
	ChunkSize   int64  `json:"chunk_size"`
	TotalChunks int    `json:"total_chunks"`
}

type VideoUploadCompleteResponse struct {
	VideoSessionID string `json:"video_session_id"`
	Filename       string `json:"filename"`
	MimeType       string `json:"mime_type"`
	SizeBytes      int64  `json:"size_bytes"`
}

func (s *IssueReportService) videoChunkBaseDir() string {
	return filepath.Join(s.storageBaseDir(), "_video_chunks")
}

func (s *IssueReportService) purgeExpiredVideoSessionsLocked() {
	cutoff := time.Now().UTC().Add(-2 * time.Hour)
	for id, sess := range s.videoSessions {
		if sess.CreatedAt.Before(cutoff) {
			_ = os.RemoveAll(filepath.Join(s.videoChunkBaseDir(), id.String()))
			delete(s.videoSessions, id)
		}
	}
}

func (s *IssueReportService) InitVideoUpload(actor *domain.User, filename, mimeType string, totalSize int64, durationSec float64) (*VideoUploadInitResponse, error) {
	if actor == nil {
		return nil, domain.NewError(http.StatusUnauthorized, "LOGIN_REQUIRED_FOR_MEDIA", "กรุณาเข้าสู่ระบบก่อนอัปโหลดวิดีโอ", nil)
	}
	if totalSize <= 0 || totalSize > MaxReportVideoBytes {
		return nil, domain.NewError(http.StatusBadRequest, "VIDEO_SIZE_INVALID", "ไฟล์วิดีโอต้องมีขนาดไม่เกิน 300 MB", nil)
	}
	if durationSec < 0 || durationSec > MaxReportVideoDurationSec {
		return nil, domain.NewError(http.StatusBadRequest, "VIDEO_DURATION_EXCEEDED", "คลิปวิดีโอยาวเกิน 7 นาที กรุณาตัดคลิปให้ไม่เกิน 7 นาที", nil)
	}
	cleanMime := strings.ToLower(strings.TrimSpace(mimeType))
	if cleanMime != "video/mp4" && cleanMime != "video/webm" && cleanMime != "video/quicktime" {
		return nil, domain.NewError(http.StatusBadRequest, "UNSUPPORTED_VIDEO", "รองรับเฉพาะไฟล์วิดีโอ MP4, WebM หรือ MOV เท่านั้น", nil)
	}

	totalChunks := int((totalSize + ReportVideoChunkSize - 1) / ReportVideoChunkSize)
	if totalChunks < 1 || totalChunks > 24 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_COUNT", "จำนวนชิ้นส่วนไฟล์วิดีโอไม่ถูกต้อง", nil)
	}

	sessID := uuid.New()
	cleanName := filepath.Base(strings.TrimSpace(filename))
	if cleanName == "" || cleanName == "." || cleanName == "/" {
		cleanName = sessID.String() + ".mp4"
	}
	cleanName = truncateReportStr(cleanName, 120)

	s.videoMu.Lock()
	s.purgeExpiredVideoSessionsLocked()
	if len(s.videoSessions) >= MaxVideoSessionsGlobal {
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusTooManyRequests, "VIDEO_UPLOAD_BUSY", "ระบบรับอัปโหลดวิดีโอกำลังหนาแน่น กรุณารอสักครู่แล้วลองใหม่", nil)
	}
	userCount := 0
	for _, existing := range s.videoSessions {
		if existing.UserID == actor.ID {
			userCount++
		}
	}
	if userCount >= MaxVideoSessionsPerUser {
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusTooManyRequests, "VIDEO_SESSION_LIMIT", "คุณมีเซสชันอัปโหลดวิดีโอค้างอยู่เกินกำหนด กรุณาส่งรายงานเดิมให้เสร็จหรือรอสักครู่", nil)
	}
	sessDir := filepath.Join(s.videoChunkBaseDir(), sessID.String())
	if err := os.MkdirAll(sessDir, 0o750); err != nil {
		s.videoMu.Unlock()
		return nil, fmt.Errorf("create video chunk dir: %w", err)
	}
	s.videoSessions[sessID] = &videoUploadSession{
		ID:          sessID,
		UserID:      actor.ID,
		Filename:    cleanName,
		MimeType:    cleanMime,
		TotalSize:   totalSize,
		DurationSec: durationSec,
		TotalChunks: totalChunks,
		UploadedSet: make(map[int]bool, totalChunks),
		CreatedAt:   time.Now().UTC(),
	}
	s.videoMu.Unlock()

	return &VideoUploadInitResponse{
		SessionID:   sessID.String(),
		ChunkSize:   ReportVideoChunkSize,
		TotalChunks: totalChunks,
	}, nil
}

func (s *IssueReportService) UploadVideoChunk(actor *domain.User, sessionID uuid.UUID, index int, body io.Reader) error {
	if actor == nil {
		return domain.ErrUnauthorized
	}

	s.videoMu.Lock()
	sess, ok := s.videoSessions[sessionID]
	if !ok {
		s.videoMu.Unlock()
		return domain.NewError(http.StatusNotFound, "VIDEO_SESSION_NOT_FOUND", "ไม่พบเซสชันอัปโหลดวิดีโอหรือหมดอายุแล้ว กรุณาลองใหม่", nil)
	}
	if sess.UserID != actor.ID {
		s.videoMu.Unlock()
		return domain.ErrForbidden
	}
	if sess.Ready || sess.Assembling {
		s.videoMu.Unlock()
		return domain.NewError(http.StatusConflict, "VIDEO_SESSION_ALREADY_COMPLETED", "วิดีโอนี้กำลังรวมไฟล์หรือรวมไฟล์เสร็จสิ้นแล้ว", nil)
	}
	if index < 0 || index >= sess.TotalChunks {
		s.videoMu.Unlock()
		return domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_INDEX", "ลำดับชิ้นส่วนวิดีโอไม่ถูกต้อง", nil)
	}
	s.videoMu.Unlock()

	sessDir := filepath.Join(s.videoChunkBaseDir(), sessionID.String())
	chunkPath := filepath.Join(sessDir, fmt.Sprintf("part_%04d", index))
	f, err := os.CreateTemp(sessDir, fmt.Sprintf("part_%04d_*.tmp", index))
	if err != nil {
		return fmt.Errorf("create video chunk file: %w", err)
	}
	tmpPath := f.Name()
	written, err := io.Copy(f, io.LimitReader(body, ReportVideoChunkSize+1024))
	_ = f.Close()
	if err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("write video chunk: %w", err)
	}
	if written <= 0 || written > ReportVideoChunkSize {
		_ = os.Remove(tmpPath)
		return domain.NewError(http.StatusBadRequest, "CHUNK_SIZE_INVALID", "ขนาดชิ้นส่วนวิดีโอไม่ถูกต้อง (สูงสุด 16 MB/ชิ้น)", nil)
	}
	if err := os.Chmod(tmpPath, 0o640); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("chmod video chunk: %w", err)
	}
	if err := os.Rename(tmpPath, chunkPath); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("commit video chunk: %w", err)
	}

	s.videoMu.Lock()
	if cur, exists := s.videoSessions[sessionID]; exists {
		cur.UploadedSet[index] = true
	}
	s.videoMu.Unlock()
	return nil
}

func (s *IssueReportService) CompleteVideoUpload(actor *domain.User, sessionID uuid.UUID) (*VideoUploadCompleteResponse, error) {
	if actor == nil {
		return nil, domain.ErrUnauthorized
	}

	s.videoMu.Lock()
	sess, ok := s.videoSessions[sessionID]
	if !ok {
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusNotFound, "VIDEO_SESSION_NOT_FOUND", "ไม่พบเซสชันอัปโหลดวิดีโอ", nil)
	}
	if sess.UserID != actor.ID {
		s.videoMu.Unlock()
		return nil, domain.ErrForbidden
	}
	if sess.Ready {
		resp := &VideoUploadCompleteResponse{
			VideoSessionID: sessionID.String(),
			Filename:       sess.Filename,
			MimeType:       sess.MimeType,
			SizeBytes:      sess.TotalSize,
		}
		s.videoMu.Unlock()
		return resp, nil
	}
	if sess.Assembling {
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusConflict, "VIDEO_SESSION_ASSEMBLING", "กำลังรวมไฟล์วิดีโออยู่ กรุณารอสักครู่", nil)
	}
	totalChunks := sess.TotalChunks
	filename := sess.Filename
	if len(sess.UploadedSet) < totalChunks {
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusBadRequest, "MISSING_VIDEO_CHUNKS", "ยังอัปโหลดชิ้นส่วนวิดีโอไม่ครบ กรุณาลองใหม่อีกครั้ง", nil)
	}
	sess.Assembling = true
	s.videoMu.Unlock()

	defer func() {
		s.videoMu.Lock()
		if cur, exists := s.videoSessions[sessionID]; exists {
			cur.Assembling = false
		}
		s.videoMu.Unlock()
	}()

	sessDir := filepath.Join(s.videoChunkBaseDir(), sessionID.String())
	assembledPath := filepath.Join(sessDir, "assembled.bin")
	out, err := os.OpenFile(assembledPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return nil, fmt.Errorf("create assembled video: %w", err)
	}

	var totalWritten int64
	var headBuf []byte
	for i := 0; i < totalChunks; i++ {
		partPath := filepath.Join(sessDir, fmt.Sprintf("part_%04d", i))
		pf, err := os.Open(partPath)
		if err != nil {
			_ = out.Close()
			_ = os.Remove(assembledPath)
			return nil, domain.NewError(http.StatusBadRequest, "MISSING_VIDEO_CHUNKS", "ชิ้นส่วนวิดีโอสูญหาย กรุณาอัปโหลดใหม่", nil)
		}
		if i == 0 {
			head := make([]byte, 512)
			n, _ := io.ReadFull(pf, head)
			headBuf = head[:n]
			if _, err := pf.Seek(0, io.SeekStart); err != nil {
				_ = pf.Close()
				_ = out.Close()
				_ = os.Remove(assembledPath)
				return nil, fmt.Errorf("rewind chunk 0: %w", err)
			}
		}
		n, copyErr := io.Copy(out, io.LimitReader(pf, MaxReportVideoBytes-totalWritten+1))
		_ = pf.Close()
		if copyErr != nil {
			_ = out.Close()
			_ = os.Remove(assembledPath)
			return nil, fmt.Errorf("assemble video chunk: %w", copyErr)
		}
		totalWritten += n
		if totalWritten > MaxReportVideoBytes {
			_ = out.Close()
			_ = os.Remove(assembledPath)
			return nil, domain.NewError(http.StatusBadRequest, "VIDEO_SIZE_INVALID", "ขนาดไฟล์วิดีโอรวมเกิน 300 MB", nil)
		}
	}
	_ = out.Close()

	ext, detectedMime, valid := detectSafeVideoExt(headBuf)
	if !valid {
		_ = os.RemoveAll(sessDir)
		s.videoMu.Lock()
		delete(s.videoSessions, sessionID)
		s.videoMu.Unlock()
		return nil, domain.NewError(http.StatusBadRequest, "UNSUPPORTED_VIDEO", "เนื้อหาไฟล์ไม่ใช่วิดีโอ MP4, WebM หรือ MOV ที่ถูกต้อง", nil)
	}

	// Clean up raw chunks now that assembled file is verified
	for i := 0; i < totalChunks; i++ {
		_ = os.Remove(filepath.Join(sessDir, fmt.Sprintf("part_%04d", i)))
	}

	s.videoMu.Lock()
	if cur, exists := s.videoSessions[sessionID]; exists {
		cur.Ready = true
		cur.Ext = ext
		cur.MimeType = detectedMime
		cur.TotalSize = totalWritten
		cur.AssembledPath = assembledPath
	}
	s.videoMu.Unlock()

	return &VideoUploadCompleteResponse{
		VideoSessionID: sessionID.String(),
		Filename:       filename,
		MimeType:       detectedMime,
		SizeBytes:      totalWritten,
	}, nil
}

func (s *IssueReportService) consumeReadyVideoSession(
	actor *domain.User,
	videoSessIDStr string,
	reportID uuid.UUID,
	reportDir string,
) (repository.CreateAttachmentInput, string, error) {
	sessID, err := uuid.Parse(videoSessIDStr)
	if err != nil {
		return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "INVALID_VIDEO_SESSION", "รหัสเซสชันวิดีโอไม่ถูกต้อง", nil)
	}

	s.videoMu.Lock()
	sess, ok := s.videoSessions[sessID]
	if !ok || !sess.Ready || sess.UserID != actor.ID {
		s.videoMu.Unlock()
		return repository.CreateAttachmentInput{}, "", domain.NewError(http.StatusBadRequest, "VIDEO_SESSION_NOT_READY", "ไฟล์วิดีโอยังอัปโหลดไม่เสร็จหรือหมดอายุแล้ว กรุณาลองอัปโหลดใหม่", nil)
	}
	delete(s.videoSessions, sessID)
	s.videoMu.Unlock()

	attID := uuid.New()
	relPath := filepath.Join(reportID.String(), attID.String()+sess.Ext)
	absPath := filepath.Join(reportDir, attID.String()+sess.Ext)

	if err := os.Rename(sess.AssembledPath, absPath); err != nil {
		return repository.CreateAttachmentInput{}, "", fmt.Errorf("move assembled video: %w", err)
	}
	_ = os.RemoveAll(filepath.Join(s.videoChunkBaseDir(), sessID.String()))

	return repository.CreateAttachmentInput{
		ID:        attID,
		ReportID:  reportID,
		MediaType: "video",
		Filename:  sess.Filename,
		MimeType:  sess.MimeType,
		SizeBytes: sess.TotalSize,
		RelPath:   filepath.ToSlash(relPath),
	}, absPath, nil
}
