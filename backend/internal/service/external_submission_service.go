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
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

var (
	externalSlugRegex = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	instagramRegex    = regexp.MustCompile(`^[A-Za-z0-9._]{1,30}$`)
	reservedLinkSlugs = map[string]struct{}{
		"admin": {}, "api": {}, "auth": {}, "login": {}, "logout": {},
		"new": {}, "create": {}, "edit": {}, "submit": {}, "upload": {}, "uploads": {},
	}
)

var aiCategoryAlbumMap = map[string]struct {
	Slug  string
	Title string
}{
	"กีฬาและกีฬาสี":         {Slug: "ai-sports-day", Title: "กีฬาและกีฬาสี (AI จัดหมวด)"},
	"ขบวนพาเหรดและกองเชียร์": {Slug: "ai-parade-cheer", Title: "ขบวนพาเหรดและกองเชียร์ (AI จัดหมวด)"},
	"การแสดงและดนตรี":        {Slug: "ai-stage-music", Title: "การแสดงและดนตรี (AI จัดหมวด)"},
	"พิธีการและมอบรางวัล":    {Slug: "ai-ceremony-awards", Title: "พิธีการและมอบรางวัล (AI จัดหมวด)"},
	"ภาพกลุ่มและเพื่อน":      {Slug: "ai-friends-group", Title: "ภาพกลุ่มและเพื่อน (AI จัดหมวด)"},
	"ภาพบุคคล":               {Slug: "ai-portraits", Title: "ภาพบุคคล (AI จัดหมวด)"},
	"กิจกรรมสภาและทีมงาน":    {Slug: "ai-council-activity", Title: "กิจกรรมสภาและทีมงาน (AI จัดหมวด)"},
	"วิชาการและห้องเรียน":    {Slug: "ai-academic-classroom", Title: "วิชาการและห้องเรียน (AI จัดหมวด)"},
	"บรรยากาศและสถานที่":     {Slug: "ai-atmosphere", Title: "บรรยากาศและสถานที่ (AI จัดหมวด)"},
	"สีและบรรยากาศ":          {Slug: "ai-color-mood", Title: "บรรยากาศและสีสัน (AI จัดหมวด)"},
}

type ExternalSubmissionService struct {
	cfg          *config.Config
	repo         *repository.ExternalSubmissionRepo
	photos       *repository.PhotoRepo
	eventsAlbums *repository.EventAlbumRepo
	audits       *repository.AuditRepo
	fs           *storage.TieredFS
	aiBaseURL    string
	aiAuthHeader string
	httpClient   *http.Client
	log          *slog.Logger

	modSem chan struct{}
	wg     sync.WaitGroup
}

func NewExternalSubmissionService(
	cfg *config.Config,
	repo *repository.ExternalSubmissionRepo,
	photos *repository.PhotoRepo,
	eventsAlbums *repository.EventAlbumRepo,
	audits *repository.AuditRepo,
	fs *storage.TieredFS,
	aiBaseURL string,
	log *slog.Logger,
) *ExternalSubmissionService {
	return &ExternalSubmissionService{
		cfg:          cfg,
		repo:         repo,
		photos:       photos,
		eventsAlbums: eventsAlbums,
		audits:       audits,
		fs:           fs,
		aiBaseURL:    strings.TrimRight(strings.TrimSpace(aiBaseURL), "/"),
		aiAuthHeader: strings.TrimSpace(os.Getenv("AI_INTERNAL_TOKEN")),
		httpClient:   &http.Client{Timeout: 30 * time.Second},
		log:          log,
		modSem:       make(chan struct{}, 2),
	}
}

func (s *ExternalSubmissionService) Shutdown() {
	s.wg.Wait()
}

func (s *ExternalSubmissionService) shareURLForSlug(slug string) string {
	return fmt.Sprintf("https://%s/submit/%s", s.cfg.GalleryPublicHost, slug)
}

func (s *ExternalSubmissionService) enrichLink(l *domain.ExternalUploadLink) {
	if l != nil {
		l.ShareURL = s.shareURLForSlug(l.Slug)
	}
}

func (s *ExternalSubmissionService) uploaderFingerprint(user *domain.User, clientIP string) string {
	raw := "ip:" + strings.TrimSpace(clientIP)
	if user != nil {
		raw = "uid:" + user.ID.String()
	}
	mac := hmac.New(sha256.New, s.cfg.SessionHMACKey)
	mac.Write([]byte("ext-submit:" + raw))
	return hex.EncodeToString(mac.Sum(nil))[:32]
}

func sanitizePlainText(raw string, maxLen int) string {
	cleaned := strings.Map(func(r rune) rune {
		if r < 0x20 && r != '\n' && r != '\t' {
			return -1
		}
		if r == 0x7f {
			return -1
		}
		return r
	}, strings.TrimSpace(raw))
	runes := []rune(cleaned)
	if len(runes) > maxLen {
		cleaned = string(runes[:maxLen])
	}
	return strings.TrimSpace(cleaned)
}

func normalizeInstagramHandle(raw string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", nil
	}
	v = strings.TrimPrefix(v, "https://www.instagram.com/")
	v = strings.TrimPrefix(v, "https://instagram.com/")
	v = strings.TrimPrefix(v, "http://www.instagram.com/")
	v = strings.TrimPrefix(v, "http://instagram.com/")
	v = strings.Split(v, "?")[0]
	v = strings.Trim(v, "/ ")
	v = strings.TrimPrefix(v, "@")
	if v == "" {
		return "", nil
	}
	if !instagramRegex.MatchString(v) {
		return "", domain.NewError(http.StatusBadRequest, "INVALID_INSTAGRAM", "ชื่อบัญชี Instagram ไม่ถูกต้อง (ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข จุด และขีดล่าง สูงสุด 30 ตัวอักษร)", nil)
	}
	return "@" + v, nil
}

type AdminCreateLinkParams struct {
	Slug           string
	Title          string
	Description    string
	RequireLogin   bool
	MaxPhotos      *int
	MaxPerUploader *int
	StartsAt       *time.Time
	ExpiresAt      *time.Time
	DefaultEventID *uuid.UUID
	DefaultAlbumID *uuid.UUID
	AINSFWMode     string
	IsActive       bool
}

func (s *ExternalSubmissionService) CreateLink(ctx context.Context, admin *domain.User, in AdminCreateLinkParams, ip, reqID string) (*domain.ExternalUploadLink, error) {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return nil, domain.ErrForbidden
	}
	title := sanitizePlainText(in.Title, 160)
	if len([]rune(title)) < 2 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_TITLE", "กรุณาระบุชื่อลิงก์หรือชื่อกิจกรรมอย่างน้อย 2 ตัวอักษร", nil)
	}
	desc := sanitizePlainText(in.Description, 1000)

	if in.MaxPhotos != nil && *in.MaxPhotos < 1 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_QUOTA", "จำนวนรูปสูงสุดต้องมากกว่า 0", nil)
	}
	if in.MaxPerUploader != nil && *in.MaxPerUploader < 1 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_QUOTA", "จำนวนรูปต่อผู้ส่งต้องมากกว่า 0", nil)
	}
	if in.StartsAt != nil && in.ExpiresAt != nil && !in.ExpiresAt.After(*in.StartsAt) {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_TIME_RANGE", "เวลาปิดรับต้องอยู่หลังเวลาเปิดรับ", nil)
	}
	if in.DefaultAlbumID != nil {
		if in.DefaultEventID == nil {
			return nil, domain.NewError(http.StatusBadRequest, "EVENT_REQUIRED", "กรุณาเลือกอีเวนต์ก่อนเลือกอัลบั้มเริ่มต้น", nil)
		}
		ok, err := s.eventsAlbums.AlbumBelongsToEvent(ctx, *in.DefaultAlbumID, *in.DefaultEventID)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, domain.NewError(http.StatusBadRequest, "ALBUM_EVENT_MISMATCH", "อัลบั้มเริ่มต้นที่เลือกไม่ได้อยู่ในอีเวนต์นี้", nil)
		}
	}

	nsfwMode := strings.ToLower(strings.TrimSpace(in.AINSFWMode))
	if nsfwMode == "" {
		nsfwMode = "quarantine"
	}
	if nsfwMode != "quarantine" && nsfwMode != "auto_reject" {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_NSFW_MODE", "โหมดคัดกรอง AI ไม่ถูกต้อง", nil)
	}

	customSlug := strings.ToLower(strings.TrimSpace(in.Slug))
	useAutoSlug := len(customSlug) == 0
	if !useAutoSlug {
		if len(customSlug) < 3 || len(customSlug) > 64 || !externalSlugRegex.MatchString(customSlug) {
			return nil, domain.NewError(http.StatusBadRequest, "INVALID_SLUG", "รหัสลิงก์ต้องเป็นภาษาอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลาง (-) ความยาว 3-64 ตัวอักษรเท่านั้น", nil)
		}
		if _, reserved := reservedLinkSlugs[customSlug]; reserved {
			return nil, domain.NewError(http.StatusBadRequest, "RESERVED_SLUG", "รหัสลิงก์นี้ถูกสงวนไว้โดยระบบ กรุณาใช้ชื่ออื่น", nil)
		}
	}

	var created *domain.ExternalUploadLink
	var err error
	attempts := 1
	if useAutoSlug {
		attempts = 4
	}
	for i := 0; i < attempts; i++ {
		slugToUse := customSlug
		if useAutoSlug {
			slugToUse, err = security.GenerateRandomLinkToken(16)
			if err != nil {
				return nil, err
			}
		}
		created, err = s.repo.CreateLink(ctx, repository.CreateLinkInput{
			Slug:           slugToUse,
			IsRandomToken:  useAutoSlug,
			Title:          title,
			Description:    desc,
			CreatedBy:      admin.ID,
			RequireLogin:   in.RequireLogin,
			MaxPhotos:      in.MaxPhotos,
			MaxPerUploader: in.MaxPerUploader,
			StartsAt:       in.StartsAt,
			ExpiresAt:      in.ExpiresAt,
			DefaultEventID: in.DefaultEventID,
			DefaultAlbumID: in.DefaultAlbumID,
			AINSFWMode:     nsfwMode,
			IsActive:       in.IsActive,
		})
		if err == nil {
			break
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			if useAutoSlug {
				continue
			}
			return nil, domain.NewError(http.StatusConflict, "SLUG_EXISTS", "รหัสลิงก์นี้ถูกใช้งานแล้ว กรุณาเปลี่ยนชื่อใหม่", nil)
		}
		return nil, err
	}
	if err != nil {
		return nil, err
	}

	s.enrichLink(created)
	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "external_link.create", "external_upload_link", created.ID.String(),
		map[string]any{"slug": created.Slug, "is_random_token": created.IsRandomToken, "require_login": created.RequireLogin, "ai_nsfw_mode": created.AINSFWMode}, ip, reqID)
	return created, nil
}

func (s *ExternalSubmissionService) UpdateLink(ctx context.Context, admin *domain.User, id uuid.UUID, in repository.UpdateLinkInput, ip, reqID string) (*domain.ExternalUploadLink, error) {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return nil, domain.ErrForbidden
	}
	if in.Title != nil {
		t := sanitizePlainText(*in.Title, 160)
		if len([]rune(t)) < 2 {
			return nil, domain.NewError(http.StatusBadRequest, "INVALID_TITLE", "ชื่อลิงก์ต้องมีอย่างน้อย 2 ตัวอักษร", nil)
		}
		in.Title = &t
	}
	if in.Description != nil {
		d := sanitizePlainText(*in.Description, 1000)
		in.Description = &d
	}
	if in.MaxPhotos != nil && *in.MaxPhotos < 1 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_QUOTA", "จำนวนรูปสูงสุดต้องมากกว่า 0", nil)
	}
	if in.MaxPerUploader != nil && *in.MaxPerUploader < 1 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_QUOTA", "จำนวนรูปต่อผู้ส่งต้องมากกว่า 0", nil)
	}
	if in.AINSFWMode != nil {
		m := strings.ToLower(strings.TrimSpace(*in.AINSFWMode))
		if m != "quarantine" && m != "auto_reject" {
			return nil, domain.NewError(http.StatusBadRequest, "INVALID_NSFW_MODE", "โหมดคัดกรอง AI ไม่ถูกต้อง", nil)
		}
		in.AINSFWMode = &m
	}
	if in.StartsAt != nil && in.ExpiresAt != nil && !in.ExpiresAt.After(*in.StartsAt) {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_TIME_RANGE", "เวลาปิดรับต้องอยู่หลังเวลาเปิดรับ", nil)
	}

	updated, err := s.repo.UpdateLink(ctx, id, in)
	if err != nil {
		return nil, err
	}
	s.enrichLink(updated)
	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "external_link.update", "external_upload_link", id.String(),
		map[string]any{"slug": updated.Slug, "is_active": updated.IsActive}, ip, reqID)
	return updated, nil
}

func (s *ExternalSubmissionService) DeleteLink(ctx context.Context, admin *domain.User, id uuid.UUID, ip, reqID string) error {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return domain.ErrForbidden
	}
	existing, err := s.repo.FindLinkByID(ctx, id)
	if err != nil {
		return err
	}
	if existing == nil {
		return domain.ErrNotFound
	}
	files, err := s.repo.DeleteLink(ctx, id)
	if err != nil {
		return err
	}
	for _, f := range files {
		s.fs.RemoveSubmissionFiles(f.StagingRel, f.ThumbRel)
	}
	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "external_link.delete", "external_upload_link", id.String(),
		map[string]any{"slug": existing.Slug, "cleaned_files": len(files)}, ip, reqID)
	return nil
}

func (s *ExternalSubmissionService) ListLinks(ctx context.Context) ([]domain.ExternalUploadLink, error) {
	items, err := s.repo.ListLinks(ctx)
	if err != nil {
		return nil, err
	}
	for i := range items {
		s.enrichLink(&items[i])
	}
	return items, nil
}

func (s *ExternalSubmissionService) GetPublicLinkInfo(ctx context.Context, slug string, user *domain.User, clientIP string) (*domain.PublicUploadLinkInfo, error) {
	link, err := s.repo.FindLinkBySlug(ctx, slug)
	if err != nil {
		return nil, err
	}
	if link == nil {
		return nil, domain.ErrNotFound
	}

	now := time.Now().UTC()
	canUpload := true
	closedReason := ""
	if !link.IsActive {
		canUpload = false
		closedReason = "ลิงก์รับรูปภาพนี้ถูกปิดการใช้งานชั่วคราวโดยคณะกรรมการสภา"
	} else if link.StartsAt != nil && now.Before(*link.StartsAt) {
		canUpload = false
		closedReason = "ยังไม่ถึงช่วงเวลาเปิดรับรูปภาพของลิงก์นี้"
	} else if link.ExpiresAt != nil && now.After(*link.ExpiresAt) {
		canUpload = false
		closedReason = "หมดช่วงเวลารับรูปภาพของลิงก์นี้แล้ว"
	} else if link.MaxPhotos != nil && link.UploadedCount >= *link.MaxPhotos {
		canUpload = false
		closedReason = "ลิงก์นี้รับรูปภาพครบตามจำนวนที่กำหนดแล้ว"
	}

	var remaining *int
	if link.MaxPhotos != nil {
		rem := *link.MaxPhotos - link.UploadedCount
		if rem < 0 {
			rem = 0
		}
		remaining = &rem
	}

	fp := s.uploaderFingerprint(user, clientIP)
	userUploaded, _ := s.repo.CountUploaderSubmissions(ctx, link.ID, fp)
	var userRemaining *int
	if link.MaxPerUploader != nil {
		ur := *link.MaxPerUploader - userUploaded
		if ur < 0 {
			ur = 0
		}
		userRemaining = &ur
		if canUpload && ur <= 0 {
			canUpload = false
			closedReason = fmt.Sprintf("คุณส่งรูปครบตามสิทธิ์สูงสุด (%d รูปต่อคน) สำหรับลิงก์นี้แล้ว", *link.MaxPerUploader)
		}
	}

	info := &domain.PublicUploadLinkInfo{
		Slug:                link.Slug,
		Title:               link.Title,
		Description:         link.Description,
		RequireLogin:        link.RequireLogin,
		MaxPhotos:           link.MaxPhotos,
		MaxPerUploader:      link.MaxPerUploader,
		UploadedCount:       link.UploadedCount,
		RemainingPhotos:     remaining,
		UserUploadedCount:   userUploaded,
		UserRemainingPhotos: userRemaining,
		StartsAt:            link.StartsAt,
		ExpiresAt:           link.ExpiresAt,
		IsActive:            link.IsActive,
		CanUpload:           canUpload,
		ClosedReason:        closedReason,
		UploadMaxFileBytes:  s.cfg.UploadMaxFileBytes,
		AINSFWMode:          link.AINSFWMode,
		LoggedIn:            user != nil,
	}
	if user != nil {
		info.LoggedInName = user.DisplayName
		info.LoggedInInstagram = user.InstagramHandle
	}
	return info, nil
}

type ExternalUploadInput struct {
	Slug                 string
	ContributorName      string
	ContributorInstagram string
	ShowCreditPublic     bool
	Note                 string
	OriginalFilename     string
	FileReader           io.Reader
}

type ExternalUploadResult struct {
	SubmissionID uuid.UUID               `json:"submission_id"`
	Status       domain.SubmissionStatus `json:"status"`
	NSFWStatus   domain.NSFWStatus       `json:"nsfw_status"`
	FileSize     int64                   `json:"file_size"`
	Message      string                  `json:"message"`
}

func (s *ExternalSubmissionService) ReceiveExternalUpload(
	ctx context.Context,
	user *domain.User,
	in ExternalUploadInput,
	clientIP, reqID string,
) (*ExternalUploadResult, error) {
	link, err := s.repo.FindLinkBySlug(ctx, in.Slug)
	if err != nil {
		return nil, err
	}
	if link == nil {
		return nil, domain.ErrNotFound
	}
	if link.RequireLogin && user == nil {
		return nil, domain.NewError(http.StatusUnauthorized, "LOGIN_REQUIRED", "ลิงก์นี้กำหนดให้ต้องเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อนส่งรูปภาพ", nil)
	}

	name := sanitizePlainText(in.ContributorName, 120)
	if name == "" && user != nil {
		name = sanitizePlainText(user.DisplayName, 120)
	}
	if name == "" {
		name = "ผู้ส่งภาพภายนอก"
	}

	igHandle, err := normalizeInstagramHandle(in.ContributorInstagram)
	if err != nil {
		return nil, err
	}
	if igHandle == "" && user != nil && user.InstagramHandle != "" {
		igHandle, _ = normalizeInstagramHandle(user.InstagramHandle)
	}

	note := sanitizePlainText(in.Note, 500)
	origName := sanitizePlainText(in.OriginalFilename, 240)
	if origName == "" {
		origName = "upload.jpg"
	}

	subID := uuid.New()
	relName, size, digest, det, err := s.fs.WriteSubmission(subID, in.FileReader, s.cfg.UploadMaxFileBytes)
	if err != nil {
		s.log.Warn("external_submission_write_failed", "link", link.Slug, "error", err.Error())
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_UPLOAD_FILE", "ไฟล์รูปภาพไม่ถูกต้อง รองรับเฉพาะ JPEG, PNG, HEIC และขนาดไม่เกินที่กำหนด", nil)
	}

	// Duplicate detection against main gallery and active submissions for this link
	dupGallery, err := s.photos.ExistsByFileHash(ctx, digest, uuid.Nil)
	if err == nil && dupGallery {
		s.fs.RemoveSubmissionFiles(relName, "")
		return nil, domain.NewError(http.StatusConflict, "DUPLICATE_PHOTO", "รูปภาพนี้มีอยู่ในแกลเลอรี่หลักแล้ว", nil)
	}
	dupSub, err := s.repo.ExistsDuplicateInLink(ctx, link.ID, digest)
	if err == nil && dupSub {
		s.fs.RemoveSubmissionFiles(relName, "")
		return nil, domain.NewError(http.StatusConflict, "DUPLICATE_SUBMISSION", "รูปภาพนี้ถูกส่งเข้ามาในลิงก์นี้แล้ว", nil)
	}

	fp := s.uploaderFingerprint(user, clientIP)
	var contribUserID *uuid.UUID
	if user != nil {
		uid := user.ID
		contribUserID = &uid
	}

	nsfwStatus := domain.NSFWPending
	var nsfwScore float32
	var nsfwLabels []string
	var aiCat, aiSummary, thumbRel string
	var aiTags []domain.VisionTag
	var width, height int

	// If link explicitly configured auto_reject, screen synchronously before accepting;
	// otherwise (default: quarantine) save immediately and screen asynchronously on GPU.
	syncMod := link.AINSFWMode == "auto_reject"
	if syncMod {
		if modRes, modErr := s.callModerationAI(ctx, relName); modErr == nil && modRes != nil {
			width = modRes.Width
			height = modRes.Height
			nsfwStatus = modRes.Status
			nsfwScore = modRes.Score
			nsfwLabels = modRes.Labels
			aiCat = modRes.PrimaryCategory
			aiTags = modRes.Tags
			aiSummary = modRes.SceneSummary
			if len(modRes.ThumbBytes) > 0 {
				thumbRel, _ = s.fs.WriteSubmissionThumb(subID, modRes.ThumbBytes)
			}
			if nsfwStatus == domain.NSFWFlagged {
				s.fs.RemoveSubmissionFiles(relName, thumbRel)
				_ = s.repo.CreateSubmissionAtomic(ctx, repository.CreateSubmissionInput{
					ID:                   subID,
					LinkID:               link.ID,
					ContributorUserID:    contribUserID,
					ContributorName:      name,
					ContributorInstagram: igHandle,
					ShowCreditPublic:     in.ShowCreditPublic,
					Note:                 note,
					OriginalFilename:     origName,
					StagingRelPath:       "",
					ThumbRelPath:         "",
					MimeType:             det.MIME,
					FileSize:             size,
					FileHash:             digest,
					Width:                width,
					Height:               height,
					NSFWStatus:           nsfwStatus,
					NSFWScore:            nsfwScore,
					NSFWLabels:           nsfwLabels,
					AISuggestedCategory:  aiCat,
					AITags:               aiTags,
					AISceneSummary:       aiSummary,
					Status:               domain.SubmissionRejected,
					RejectReason:         "ถูกปฏิเสธอัตโนมัติโดย AI คัดกรองเนื้อหาไม่เหมาะสม",
					UploaderFingerprint:  fp,
					IPAddress:            clientIP,
				})
				return nil, domain.NewError(http.StatusUnprocessableEntity, "NSFW_BLOCKED", "ระบบ AI ตรวจพบเนื้อหาไม่เหมาะสม จึงไม่สามารถรับรูปภาพนี้ได้", nil)
			}
		} else {
			nsfwStatus = domain.NSFWManualReview
		}
	}

	err = s.repo.CreateSubmissionAtomic(ctx, repository.CreateSubmissionInput{
		ID:                   subID,
		LinkID:               link.ID,
		ContributorUserID:    contribUserID,
		ContributorName:      name,
		ContributorInstagram: igHandle,
		ShowCreditPublic:     in.ShowCreditPublic,
		Note:                 note,
		OriginalFilename:     origName,
		StagingRelPath:       relName,
		ThumbRelPath:         thumbRel,
		MimeType:             det.MIME,
		FileSize:             size,
		FileHash:             digest,
		Width:                width,
		Height:               height,
		NSFWStatus:           nsfwStatus,
		NSFWScore:            nsfwScore,
		NSFWLabels:           nsfwLabels,
		AISuggestedCategory:  aiCat,
		AITags:               aiTags,
		AISceneSummary:       aiSummary,
		Status:               domain.SubmissionPending,
		UploaderFingerprint:  fp,
		IPAddress:            clientIP,
	})
	if err != nil {
		s.fs.RemoveSubmissionFiles(relName, thumbRel)
		return nil, err
	}

	if !syncMod {
		s.enqueueModerationScan(subID, relName)
	}

	return &ExternalUploadResult{
		SubmissionID: subID,
		Status:       domain.SubmissionPending,
		NSFWStatus:   nsfwStatus,
		FileSize:     size,
		Message:      "อัปโหลดสำเร็จ รูปภาพถูกส่งเข้าคลังตรวจสอบของสภานักเรียนเรียบร้อยแล้ว",
	}, nil
}

type moderationAIOutput struct {
	Width           int
	Height          int
	Status          domain.NSFWStatus
	Score           float32
	Labels          []string
	PrimaryCategory string
	Tags            []domain.VisionTag
	SceneSummary    string
	ThumbBytes      []byte
}

func (s *ExternalSubmissionService) callModerationAI(ctx context.Context, relPath string) (*moderationAIOutput, error) {
	if s.aiBaseURL == "" {
		return nil, fmt.Errorf("AI service URL not configured")
	}
	payload, _ := json.Marshal(map[string]string{"rel_path": relPath})
	reqCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, s.aiBaseURL+"/vision/moderate-submission", bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if len(s.aiAuthHeader) > 0 {
		req.Header.Set("X-Internal-AI-Token", s.aiAuthHeader)
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("AI moderation status %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}

	var parsed struct {
		Width           int                `json:"width"`
		Height          int                `json:"height"`
		NSFWStatus      string             `json:"nsfw_status"`
		NSFWScore       float32            `json:"nsfw_score"`
		NSFWLabels      []string           `json:"nsfw_labels"`
		PrimaryCategory string             `json:"primary_category"`
		Tags            []domain.VisionTag `json:"tags"`
		SceneSummary    string             `json:"scene_summary"`
		ThumbB64        string             `json:"thumb_b64"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&parsed); err != nil {
		return nil, err
	}

	st := domain.NSFWStatus(parsed.NSFWStatus)
	switch st {
	case domain.NSFWSafe, domain.NSFWWarning, domain.NSFWFlagged, domain.NSFWManualReview:
	default:
		st = domain.NSFWManualReview
	}

	var thumbBytes []byte
	if len(parsed.ThumbB64) > 0 {
		thumbBytes, _ = base64.StdEncoding.DecodeString(parsed.ThumbB64)
	}

	return &moderationAIOutput{
		Width:           parsed.Width,
		Height:          parsed.Height,
		Status:          st,
		Score:           parsed.NSFWScore,
		Labels:          parsed.NSFWLabels,
		PrimaryCategory: parsed.PrimaryCategory,
		Tags:            parsed.Tags,
		SceneSummary:    parsed.SceneSummary,
		ThumbBytes:      thumbBytes,
	}, nil
}

func (s *ExternalSubmissionService) enqueueModerationScan(subID uuid.UUID, relName string) {
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		s.modSem <- struct{}{}
		defer func() { <-s.modSem }()

		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		res, err := s.callModerationAI(ctx, relName)
		if err != nil {
			s.log.Warn("external_submission_ai_scan_failed", "submission_id", subID.String(), "error", err.Error())
			_ = s.repo.UpdateModerationResult(ctx, subID, 0, 0, "", domain.NSFWManualReview, 0,
				[]string{"AI ไม่พร้อมใช้งานขณะอัปโหลด — รอตรวจสอบด้วยสายตา"}, "ภาพจากผู้ส่งภายนอก", nil, "")
			return
		}

		thumbRel := ""
		if len(res.ThumbBytes) > 0 {
			thumbRel, _ = s.fs.WriteSubmissionThumb(subID, res.ThumbBytes)
		}
		if err := s.repo.UpdateModerationResult(ctx, subID, res.Width, res.Height, thumbRel, res.Status, res.Score, res.Labels, res.PrimaryCategory, res.Tags, res.SceneSummary); err != nil {
			s.log.Warn("external_submission_ai_save_failed", "submission_id", subID.String(), "error", err.Error())
		}
	}()
}

func (s *ExternalSubmissionService) RescanSubmission(ctx context.Context, admin *domain.User, subID uuid.UUID) (*domain.ExternalSubmission, error) {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return nil, domain.ErrForbidden
	}
	sub, err := s.repo.FindSubmissionByID(ctx, subID)
	if err != nil {
		return nil, err
	}
	if sub == nil {
		return nil, domain.ErrNotFound
	}
	if sub.Status != domain.SubmissionPending || sub.StagingRelPath == "" {
		return nil, domain.NewError(http.StatusBadRequest, "NOT_PENDING", "สามารถสแกน AI ซ้ำได้เฉพาะรายการที่ยังรอตรวจสอบเท่านั้น", nil)
	}
	res, err := s.callModerationAI(ctx, sub.StagingRelPath)
	if err != nil {
		return nil, domain.NewError(http.StatusBadGateway, "AI_SCAN_FAILED", "ไม่สามารถสแกนภาพด้วย AI ได้ในขณะนี้: "+err.Error(), nil)
	}
	thumbRel := sub.ThumbRelPath
	if len(res.ThumbBytes) > 0 {
		if saved, err := s.fs.WriteSubmissionThumb(subID, res.ThumbBytes); err == nil {
			thumbRel = saved
		}
	}
	if err := s.repo.UpdateModerationResult(ctx, subID, res.Width, res.Height, thumbRel, res.Status, res.Score, res.Labels, res.PrimaryCategory, res.Tags, res.SceneSummary); err != nil {
		return nil, err
	}
	return s.repo.FindSubmissionByID(ctx, subID)
}

func (s *ExternalSubmissionService) ListSubmissions(ctx context.Context, f repository.ListSubmissionsFilter) ([]domain.ExternalSubmission, int64, error) {
	return s.repo.ListSubmissions(ctx, f)
}

func (s *ExternalSubmissionService) GetStats(ctx context.Context) (*domain.ExternalSubmissionStats, error) {
	return s.repo.GetStats(ctx)
}

func (s *ExternalSubmissionService) ResolveAdminMedia(ctx context.Context, subID uuid.UUID, kind string) (absPath, mimeType, filename string, err error) {
	sub, err := s.repo.FindSubmissionByID(ctx, subID)
	if err != nil {
		return "", "", "", err
	}
	if sub == nil || sub.Status != domain.SubmissionPending {
		return "", "", "", domain.ErrNotFound
	}

	if kind == "thumb" && sub.ThumbRelPath != "" {
		if p, rErr := s.fs.ResolveSubmissionThumb(sub.ThumbRelPath); rErr == nil {
			if _, statErr := os.Stat(p); statErr == nil {
				return p, "image/jpeg", subID.String() + ".jpg", nil
			}
		}
	}
	if sub.StagingRelPath == "" {
		return "", "", "", domain.ErrNotFound
	}
	p, err := s.fs.ResolveSubmission(sub.StagingRelPath)
	if err != nil {
		return "", "", "", domain.ErrNotFound
	}
	if _, statErr := os.Stat(p); statErr != nil {
		return "", "", "", domain.ErrNotFound
	}
	return p, sub.MimeType, sub.OriginalFilename, nil
}

type ApproveSubmissionsParams struct {
	SubmissionIDs  []uuid.UUID
	EventID        uuid.UUID
	AlbumID        *uuid.UUID
	AutoCategorize bool
	CreditMode     string // "external" (default, respects contributor disclosure consent) | "staff"
	PhotographerID *uuid.UUID
}

type ApproveSubmissionsResult struct {
	ApprovedCount int         `json:"approved_count"`
	FailedCount   int         `json:"failed_count"`
	PhotoIDs      []uuid.UUID `json:"photo_ids"`
	Errors        []string    `json:"errors,omitempty"`
}

func (s *ExternalSubmissionService) ApproveSubmissions(ctx context.Context, admin *domain.User, in ApproveSubmissionsParams, ip, reqID string) (*ApproveSubmissionsResult, error) {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return nil, domain.ErrForbidden
	}
	if len(in.SubmissionIDs) == 0 {
		return nil, domain.NewError(http.StatusBadRequest, "EMPTY_SELECTION", "กรุณาเลือกรูปภาพอย่างน้อย 1 รูป", nil)
	}
	if len(in.SubmissionIDs) > 100 {
		return nil, domain.NewError(http.StatusBadRequest, "TOO_MANY_ITEMS", "อนุมัติพร้อมกันได้สูงสุด 100 รูปต่อครั้ง", nil)
	}
	if in.EventID == uuid.Nil {
		return nil, domain.NewError(http.StatusBadRequest, "EVENT_REQUIRED", "กรุณาเลือกอีเวนต์ปลายทาง", nil)
	}
	if !in.AutoCategorize {
		if in.AlbumID == nil || *in.AlbumID == uuid.Nil {
			return nil, domain.NewError(http.StatusBadRequest, "ALBUM_REQUIRED", "กรุณาเลือกอัลบั้มปลายทาง หรือเปิดโหมดให้ AI จัดหมวดหมู่อัตโนมัติ", nil)
		}
		ok, err := s.eventsAlbums.AlbumBelongsToEvent(ctx, *in.AlbumID, in.EventID)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, domain.NewError(http.StatusBadRequest, "ALBUM_EVENT_MISMATCH", "อัลบั้มที่เลือกไม่ได้อยู่ในอีเวนต์นี้", nil)
		}
	}

	creditMode := strings.ToLower(strings.TrimSpace(in.CreditMode))
	if creditMode == "" {
		creditMode = "external"
	}

	res := &ApproveSubmissionsResult{
		PhotoIDs: make([]uuid.UUID, 0, len(in.SubmissionIDs)),
	}

	for _, subID := range in.SubmissionIDs {
		sub, err := s.repo.FindSubmissionByID(ctx, subID)
		if err != nil || sub == nil {
			res.FailedCount++
			res.Errors = append(res.Errors, fmt.Sprintf("%s: ไม่พบรายการ", subID.String()[:8]))
			continue
		}
		if sub.Status != domain.SubmissionPending || sub.StagingRelPath == "" {
			res.FailedCount++
			res.Errors = append(res.Errors, fmt.Sprintf("%s: รายการนี้ถูกดำเนินการไปแล้ว", sub.OriginalFilename))
			continue
		}

		targetAlbumID := uuid.Nil
		if in.AutoCategorize {
			catMeta, found := aiCategoryAlbumMap[strings.TrimSpace(sub.AISuggestedCategory)]
			if !found {
				catMeta = struct {
					Slug  string
					Title string
				}{
					Slug:  "ai-external-general",
					Title: "ภาพจากผู้ส่งภายนอก (AI จัดหมวด)",
				}
			}
			aid, aErr := s.repo.FindOrCreateAlbumBySlug(ctx, in.EventID, catMeta.Slug, catMeta.Title, "อัลบั้มที่ระบบ AI จัดหมวดหมู่อัตโนมัติจากคลังตรวจรับภายนอก")
			if aErr != nil {
				res.FailedCount++
				res.Errors = append(res.Errors, fmt.Sprintf("%s: สร้างอัลบั้ม AI ไม่สำเร็จ", sub.OriginalFilename))
				continue
			}
			targetAlbumID = aid
		} else {
			targetAlbumID = *in.AlbumID
		}

		photoID := uuid.New()
		stagingRel, err := s.fs.PromoteSubmissionToStaging(sub.StagingRelPath, photoID)
		if err != nil {
			res.FailedCount++
			res.Errors = append(res.Errors, fmt.Sprintf("%s: ย้ายไฟล์เข้าคิวประมวลผลไม่สำเร็จ", sub.OriginalFilename))
			continue
		}

		photographerID := admin.ID
		if creditMode == "staff" && in.PhotographerID != nil && *in.PhotographerID != uuid.Nil {
			photographerID = *in.PhotographerID
		}

		isExt := creditMode != "staff"
		extName := ""
		extIG := ""
		if isExt && sub.ShowCreditPublic {
			extName = sub.ContributorName
			extIG = sub.ContributorInstagram
		}

		var shortCode string
		var createErr error
		for attempt := 0; attempt < 3; attempt++ {
			shortCode, createErr = security.GenerateShortCode()
			if createErr != nil {
				break
			}
			_, createErr = s.photos.CreatePendingWithJob(ctx, repository.PendingUploadInput{
				PhotoID:                 photoID,
				ShortCode:               shortCode,
				EventID:                 in.EventID,
				AlbumID:                 targetAlbumID,
				PhotographerID:          photographerID,
				UploadedBy:              admin.ID,
				OriginalFilename:        sub.OriginalFilename,
				MimeType:                sub.MimeType,
				FileSize:                sub.FileSize,
				StagingRelPath:          stagingRel,
				MaxAttempts:             s.cfg.WorkerMaxAttempts,
				IsExternalSubmission:    isExt,
				ExternalCreditName:      extName,
				ExternalCreditInstagram: extIG,
			})
			if createErr == nil {
				break
			}
			var pgErr *pgconn.PgError
			if errors.As(createErr, &pgErr) && pgErr.Code == "23505" && strings.Contains(pgErr.ConstraintName, "short_code") {
				continue
			}
			break
		}

		if createErr != nil {
			// Roll back staging file back to submissions on DB failure
			if srcP, rErr := s.fs.ResolveStaging(stagingRel); rErr == nil {
				if dstP, dErr := s.fs.ResolveSubmission(sub.StagingRelPath); dErr == nil {
					_ = storage.AtomicMoveCrossDevice(srcP, dstP)
				}
			}
			res.FailedCount++
			res.Errors = append(res.Errors, fmt.Sprintf("%s: บันทึกเข้าคลังหลักไม่สำเร็จ", sub.OriginalFilename))
			continue
		}

		if err := s.repo.MarkApproved(ctx, sub.ID, admin.ID, photoID, in.EventID, targetAlbumID); err != nil {
			s.log.Warn("mark_submission_approved_failed", "submission_id", sub.ID.String(), "error", err.Error())
		}
		// Remove temporary moderation thumbnail once promoted
		s.fs.RemoveSubmissionFiles("", sub.ThumbRelPath)

		_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "external_submission.approve", "external_submission", sub.ID.String(),
			map[string]any{
				"photo_id":        photoID.String(),
				"short_code":      shortCode,
				"event_id":        in.EventID.String(),
				"album_id":        targetAlbumID.String(),
				"auto_categorize": in.AutoCategorize,
				"show_credit":     sub.ShowCreditPublic,
			}, ip, reqID)

		res.ApprovedCount++
		res.PhotoIDs = append(res.PhotoIDs, photoID)
	}

	return res, nil
}

func (s *ExternalSubmissionService) RejectSubmissions(ctx context.Context, admin *domain.User, ids []uuid.UUID, reason, ip, reqID string) (int, error) {
	if admin == nil || admin.Role.Rank() < domain.RoleAdmin.Rank() {
		return 0, domain.ErrForbidden
	}
	if len(ids) == 0 {
		return 0, domain.NewError(http.StatusBadRequest, "EMPTY_SELECTION", "กรุณาเลือกรูปภาพอย่างน้อย 1 รูป", nil)
	}
	if len(ids) > 100 {
		return 0, domain.NewError(http.StatusBadRequest, "TOO_MANY_ITEMS", "คัดทิ้งพร้อมกันได้สูงสุด 100 รูปต่อครั้ง", nil)
	}

	cleanReason := sanitizePlainText(reason, 300)
	rejected := 0
	for _, subID := range ids {
		sub, err := s.repo.FindSubmissionByID(ctx, subID)
		if err != nil || sub == nil || sub.Status != domain.SubmissionPending {
			continue
		}
		if err := s.repo.MarkRejected(ctx, sub.ID, admin.ID, cleanReason); err != nil {
			continue
		}
		s.fs.RemoveSubmissionFiles(sub.StagingRelPath, sub.ThumbRelPath)
		_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "external_submission.reject", "external_submission", sub.ID.String(),
			map[string]any{"link_id": sub.LinkID.String(), "nsfw_status": sub.NSFWStatus, "reason": cleanReason}, ip, reqID)
		rejected++
	}
	return rejected, nil
}
