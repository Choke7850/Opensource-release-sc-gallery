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
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
)

const (
	MaxReportImages     = 5
	MaxReportVideos     = 1
	MaxReportImageBytes = 10 << 20 // 10 MB per image
	MaxReportVideoBytes = 50 << 20 // 50 MB per video
)

type IssueReportService struct {
	cfg    *config.Config
	repo   *repository.IssueReportRepo
	audits *repository.AuditRepo
	notifs *NotificationService
	log    *slog.Logger
}

func NewIssueReportService(
	cfg *config.Config,
	repo *repository.IssueReportRepo,
	audits *repository.AuditRepo,
	notifs *NotificationService,
	log *slog.Logger,
) *IssueReportService {
	return &IssueReportService{
		cfg:    cfg,
		repo:   repo,
		audits: audits,
		notifs: notifs,
		log:    log,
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
	// MP4 / MOV ISO Base Media File Format: bytes 4..7 == "ftyp"
	if len(head) >= 12 && bytes.Equal(head[4:8], []byte("ftyp")) {
		brand := string(head[8:12])
		if brand == "qt  " {
			return ".mov", "video/quicktime", true
		}
		return ".mp4", "video/mp4", true
	}
	// WebM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
	if len(head) >= 4 && head[0] == 0x1A && head[1] == 0x45 && head[2] == 0xDF && head[3] == 0xA3 {
		return ".webm", "video/webm", true
	}
	return "", "", false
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
	hasMedia := len(in.ImageFiles) > 0 || in.VideoFile != nil
	if hasMedia && actor == nil {
		return nil, domain.NewError(
			http.StatusUnauthorized,
			"LOGIN_REQUIRED_FOR_MEDIA",
			"กรุณาเข้าสู่ระบบก่อนแนบรูปภาพหรือวิดีโอ (สำหรับรายงานข้อความทั่วไปสามารถส่งได้โดยไม่ต้องเข้าสู่ระบบ)",
			nil,
		)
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
	pageURL := strings.TrimSpace(in.PageURL)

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

		// Save up to 1 video
		if in.VideoFile != nil {
			if in.VideoFile.Size <= 0 || in.VideoFile.Size > MaxReportVideoBytes {
				cleanupSaved()
				return nil, domain.NewError(http.StatusBadRequest, "VIDEO_SIZE_INVALID", "ไฟล์วิดีโอต้องมีขนาดไม่เกิน 50 MB", nil)
			}
			att, absPath, err := s.saveAttachmentFile(reportID, reportDir, in.VideoFile, "video", MaxReportVideoBytes)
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
	pageURL := truncateReportStr(strings.TrimSpace(in.PageURL), 500)
	if title == "" {
		title = "ตรวจพบข้อผิดพลาดฝั่งหน้าเว็บอัตโนมัติ"
	}
	if desc == "" {
		desc = title
	}

	fp := strings.TrimSpace(in.ErrorFingerprint)
	if fp == "" {
		sum := sha256.Sum256([]byte(title + "|" + pageURL))
		fp = hex.EncodeToString(sum[:16])
	} else if len(fp) > 120 {
		fp = fp[:120]
	}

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
