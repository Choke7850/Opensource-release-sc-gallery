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
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/integrations"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

type UploadTakedownAdminService struct {
	cfg          *config.Config
	photos       *repository.PhotoRepo
	eventsAlbums *repository.EventAlbumRepo
	jobs         *repository.JobRepo
	takedowns    *repository.TakedownRepo
	audits       *repository.AuditRepo
	fs           *storage.TieredFS
	cfPurge      *integrations.CloudflarePurger
	webhook      *integrations.WebhookNotifier
	notifs       *NotificationService
	faceSvc      *FaceService
	visionSvc    *VisionService
	log          *slog.Logger
}

func (s *UploadTakedownAdminService) SetAIServices(face *FaceService, vision *VisionService) {
	s.faceSvc = face
	s.visionSvc = vision
}

func (s *UploadTakedownAdminService) evictPhotoCaches(ids ...uuid.UUID) {
	if len(ids) == 0 {
		return
	}
	if s.faceSvc != nil {
		s.faceSvc.EvictPhotos(ids...)
	}
	if s.visionSvc != nil {
		s.visionSvc.EvictPhotos(ids...)
	}
}

func NewUploadTakedownAdminService(
	cfg *config.Config,
	photos *repository.PhotoRepo,
	eventsAlbums *repository.EventAlbumRepo,
	jobs *repository.JobRepo,
	takedowns *repository.TakedownRepo,
	audits *repository.AuditRepo,
	fs *storage.TieredFS,
	cfPurge *integrations.CloudflarePurger,
	webhook *integrations.WebhookNotifier,
	notifs *NotificationService,
	log *slog.Logger,
) *UploadTakedownAdminService {
	return &UploadTakedownAdminService{
		cfg:          cfg,
		photos:       photos,
		eventsAlbums: eventsAlbums,
		jobs:         jobs,
		takedowns:    takedowns,
		audits:       audits,
		fs:           fs,
		cfPurge:      cfPurge,
		webhook:      webhook,
		notifs:       notifs,
		log:          log,
	}
}

type UploadResult struct {
	PhotoID          uuid.UUID          `json:"photo_id"`
	ShortCode        string             `json:"short_code"`
	JobID            int64              `json:"job_id"`
	ProcessingStatus domain.PhotoStatus `json:"processing_status"`
	FileSize         int64              `json:"file_size"`
}

func (s *UploadTakedownAdminService) ReceivePhotoUpload(
	ctx context.Context,
	actor *domain.User,
	eventID, albumID, photographerID uuid.UUID,
	origFilename string,
	fileReader io.Reader,
	ip, reqID string,
) (*UploadResult, error) {
	ok, err := s.eventsAlbums.AlbumBelongsToEvent(ctx, albumID, eventID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, domain.NewError(http.StatusBadRequest, "ALBUM_EVENT_MISMATCH", "อัลบั้มที่เลือกไม่ได้อยู่ในอีเวนต์นี้", nil)
	}

	// Any authorized uploader (photographer / admin / super_admin) can credit a registered photographer; default to actor
	if photographerID == uuid.Nil {
		photographerID = actor.ID
	}

	photoID := uuid.New()
	stagingRel, size, det, err := s.fs.WriteStaging(photoID, fileReader, s.cfg.UploadMaxFileBytes)
	if err != nil {
		s.log.Warn("photo_staging_write_failed", "photo_id", photoID.String(), "error", err.Error())
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_UPLOAD_FILE", "ไฟล์รูปภาพไม่ถูกต้อง ไม่รองรับรูปแบบนี้ หรือมีขนาดเกินกำหนด", nil)
	}

	// Retry up to 3 times if concurrent uploads ever collide on short_code
	var shortCode string
	var jobID int64
	for attempt := 0; attempt < 3; attempt++ {
		shortCode, err = security.GenerateShortCode()
		if err != nil {
			s.fs.RemoveStaging(stagingRel)
			return nil, err
		}
		jobID, err = s.photos.CreatePendingWithJob(ctx, repository.PendingUploadInput{
			PhotoID:          photoID,
			ShortCode:        shortCode,
			EventID:          eventID,
			AlbumID:          albumID,
			PhotographerID:   photographerID,
			UploadedBy:       actor.ID,
			OriginalFilename: strings.TrimSpace(origFilename),
			MimeType:         det.MIME,
			FileSize:         size,
			StagingRelPath:   stagingRel,
			MaxAttempts:      s.cfg.WorkerMaxAttempts,
		})
		if err == nil {
			break
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && strings.Contains(pgErr.ConstraintName, "short_code") {
			continue
		}
		s.fs.RemoveStaging(stagingRel)
		return nil, err
	}
	if err != nil {
		s.fs.RemoveStaging(stagingRel)
		return nil, err
	}

	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "photo.upload_queued", "photo", photoID.String(),
		map[string]any{"short_code": shortCode, "size": size, "mime": det.MIME}, ip, reqID)

	if s.notifs != nil {
		s.notifs.NotifyPhotoUploaded(actor, photographerID, eventID, albumID, shortCode, strings.TrimSpace(origFilename), size)
	}

	return &UploadResult{
		PhotoID:          photoID,
		ShortCode:        shortCode,
		JobID:            jobID,
		ProcessingStatus: domain.PhotoPending,
		FileSize:         size,
	}, nil
}

func (s *UploadTakedownAdminService) SubmitTakedown(ctx context.Context, actor *domain.User, photoIDOrCode, category, detail, ip, reqID string) (*domain.TakedownReport, error) {
	allowedCats := map[string]struct{}{
		"privacy": {}, "inappropriate": {}, "wrong_credit": {}, "other": {},
	}
	cat := strings.ToLower(strings.TrimSpace(category))
	if _, ok := allowedCats[cat]; !ok {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_REASON", "กรุณาเลือกเหตุผลที่ถูกต้อง", nil)
	}

	trimmedDetail := strings.TrimSpace(detail)
	if trimmedDetail != "" {
		if res := security.ValidateTextFast(trimmedDetail, 10, false); !res.Valid {
			return nil, domain.NewError(http.StatusBadRequest, "INVALID_REASON_CONTENT", res.Error, nil)
		}
	} else if cat == "other" {
		return nil, domain.NewError(http.StatusBadRequest, "REASON_DETAIL_REQUIRED", "กรุณาระบุเหตุผลเพิ่มเติมอย่างน้อย 10 ตัวอักษร", nil)
	}

	photo, err := s.photos.FindByIDOrShortCode(ctx, photoIDOrCode)
	if err != nil {
		return nil, err
	}
	if photo == nil || photo.ProcessingStatus != domain.PhotoReady || photo.Visibility != domain.VisibilityPublic || !photo.EventIsPublished || !photo.AlbumIsPublished {
		return nil, domain.ErrNotFound
	}

	report, err := s.takedowns.Create(ctx, photo.ID, actor.ID, actor.Email, cat, trimmedDetail)
	if err != nil {
		return nil, err
	}
	report.PhotoShortCode = photo.ShortCode

	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "takedown.submit", "takedown_report", report.ID.String(),
		map[string]any{"photo_id": photo.ID.String(), "short_code": photo.ShortCode, "category": cat}, ip, reqID)

	s.webhook.NotifyTakedownAsync(photo.ShortCode, actor.Email, cat, strings.TrimSpace(detail))
	if s.notifs != nil {
		s.notifs.NotifyTakedownSubmitted(report, photo, actor)
	}
	return report, nil
}

type TakedownApprovalResult struct {
	ReportID    uuid.UUID `json:"report_id"`
	PhotoID     uuid.UUID `json:"photo_id"`
	Status      string    `json:"status"`
	Quarantined bool      `json:"quarantined"`
	CachePurged bool      `json:"cache_purged"`
}

// ApproveTakedown atomically hides the photo in DB, moves thumb/preview to SSD quarantine,
// and purges both URLs from Cloudflare Edge Cache.
func (s *UploadTakedownAdminService) ApproveTakedown(ctx context.Context, admin *domain.User, reportID uuid.UUID, reviewNote, ip, reqID string) (*TakedownApprovalResult, error) {
	photoID, err := s.takedowns.ApproveAndHidePhoto(ctx, reportID, admin.ID, strings.TrimSpace(reviewNote))
	if err != nil {
		return nil, err
	}

	photo, err := s.photos.FindByIDOrShortCode(ctx, photoID.String())
	if err != nil || photo == nil {
		return nil, fmt.Errorf("load hidden photo for quarantine: %w", err)
	}

	quarantined := true
	if err := s.fs.MoveToQuarantine(photo.ThumbPath, photo.PreviewPath); err != nil {
		quarantined = false
		s.log.Error("failed moving takedown media to quarantine", "photo_id", photo.ID, "error", err.Error())
	}

	purged, purgeErr := s.purgePhotoFromCDN(ctx, photo)
	if purgeErr != nil {
		s.log.Error("cloudflare cache purge failed on takedown", "photo_id", photo.ID, "error", purgeErr.Error())
	}
	s.evictPhotoCaches(photo.ID)

	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "takedown.approve", "takedown_report", reportID.String(),
		map[string]any{
			"photo_id":    photo.ID.String(),
			"short_code":  photo.ShortCode,
			"quarantined": quarantined,
			"purged":      purged,
			"review_note": strings.TrimSpace(reviewNote),
		}, ip, reqID)

	if s.notifs != nil {
		if rep, rErr := s.takedowns.FindByID(ctx, reportID, s.cfg.ImgBaseURL()); rErr == nil && rep != nil {
			s.notifs.NotifyTakedownResolved(rep.ReporterUserID, rep.ReporterEmail, photo.ShortCode, true, strings.TrimSpace(reviewNote), admin.DisplayName)
		}
	}

	return &TakedownApprovalResult{
		ReportID:    reportID,
		PhotoID:     photo.ID,
		Status:      string(domain.TakedownApproved),
		Quarantined: quarantined,
		CachePurged: purged,
	}, nil
}

func (s *UploadTakedownAdminService) RejectTakedown(ctx context.Context, admin *domain.User, reportID uuid.UUID, reviewNote, ip, reqID string) error {
	if err := s.takedowns.Reject(ctx, reportID, admin.ID, strings.TrimSpace(reviewNote)); err != nil {
		return err
	}
	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "takedown.reject", "takedown_report", reportID.String(),
		map[string]any{"review_note": strings.TrimSpace(reviewNote)}, ip, reqID)
	if s.notifs != nil {
		if rep, rErr := s.takedowns.FindByID(ctx, reportID, s.cfg.ImgBaseURL()); rErr == nil && rep != nil {
			s.notifs.NotifyTakedownResolved(rep.ReporterUserID, rep.ReporterEmail, rep.PhotoShortCode, false, strings.TrimSpace(reviewNote), admin.DisplayName)
		}
	}
	return nil
}

func (s *UploadTakedownAdminService) ChangePhotoVisibility(ctx context.Context, actor *domain.User, photoID uuid.UUID, vis domain.PhotoVisibility, ip, reqID string) (bool, error) {
	photo, err := s.photos.FindByIDOrShortCode(ctx, photoID.String())
	if err != nil {
		return false, err
	}
	if photo == nil {
		return false, domain.ErrNotFound
	}
	// Only super_admin may hide/restore anyone's photo; other staff may only toggle their own uploaded photos
	if actor.Role != domain.RoleSuperAdmin {
		if photo.UploadedBy != actor.ID {
			return false, domain.NewError(http.StatusForbidden, "DELETE_OWN_ONLY", "คุณสามารถจัดการหรือซ่อนได้เฉพาะรูปที่คุณเป็นผู้อัปโหลดเท่านั้น", nil)
		}
	}

	if err := s.photos.UpdateVisibility(ctx, photo.ID, vis); err != nil {
		return false, err
	}

	purged := false
	switch vis {
	case domain.VisibilityHidden, domain.VisibilityDeleted:
		thumbQ := photo.ThumbPath
		previewQ := photo.PreviewPath
		if thumbQ != "" && s.photos.HasOtherPublicMediaRef(ctx, "thumb_path", thumbQ, photo.ID) {
			thumbQ = ""
		}
		if previewQ != "" && s.photos.HasOtherPublicMediaRef(ctx, "preview_path", previewQ, photo.ID) {
			previewQ = ""
		}
		if thumbQ != "" || previewQ != "" {
			if err := s.fs.MoveToQuarantine(thumbQ, previewQ); err != nil {
				s.log.Error("quarantine move failed", "photo_id", photo.ID, "error", err.Error())
			}
			purged, _ = s.purgePhotoFromCDN(ctx, &domain.PhotoRecord{ThumbPath: thumbQ, PreviewPath: previewQ})
		}
		s.evictPhotoCaches(photo.ID)
	case domain.VisibilityPublic:
		if err := s.fs.RestoreFromQuarantine(photo.ThumbPath, photo.PreviewPath); err != nil {
			s.log.Error("quarantine restore failed", "photo_id", photo.ID, "error", err.Error())
		}
	}

	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "photo.visibility_"+string(vis), "photo", photo.ID.String(),
		map[string]any{"short_code": photo.ShortCode, "cache_purged": purged}, ip, reqID)
	return purged, nil
}

func (s *UploadTakedownAdminService) DashboardStats(ctx context.Context) (*domain.DashboardStats, error) {
	total, ready, pending, hidden, totalDownloads, err := s.photos.CountDashboardStats(ctx)
	if err != nil {
		return nil, err
	}
	openTD, err := s.takedowns.CountOpen(ctx)
	if err != nil {
		return nil, err
	}
	jobCounts, err := s.jobs.Counts(ctx)
	if err != nil {
		return nil, err
	}
	return &domain.DashboardStats{
		TotalPhotos:     total,
		ReadyPhotos:     ready,
		PendingPhotos:   pending,
		HiddenPhotos:    hidden,
		TotalDownloads:  totalDownloads,
		OpenTakedowns:   openTD,
		Jobs:            jobCounts,
		SSDMemberUsage:  storage.StatDiskUsage(s.fs.ThumbDir()),
		HDDOriginalsUse: storage.StatDiskUsage(s.fs.OriginalsDir()),
	}, nil
}

func (s *UploadTakedownAdminService) GetAdminPhotoDetail(ctx context.Context, photoID uuid.UUID) (*domain.PhotoAdminDetail, error) {
	detail, err := s.photos.FindAdminDetailByID(ctx, photoID, s.cfg.ImgBaseURL())
	if err != nil {
		return nil, err
	}
	if detail == nil {
		return nil, domain.ErrNotFound
	}
	return detail, nil
}

func (s *UploadTakedownAdminService) PermanentDeletePhoto(ctx context.Context, actor *domain.User, photoID uuid.UUID, ip, reqID string) (bool, error) {
	// Strict ownership policy:
	// - super_admin (IT Head/Deputy/Secretary + President/VPs) can permanently delete ANY photo.
	// - admin / photographer can permanently delete ONLY photos they uploaded themselves.
	photo, err := s.photos.FindByIDOrShortCode(ctx, photoID.String())
	if err != nil {
		return false, err
	}
	if photo == nil {
		return false, domain.ErrNotFound
	}
	if actor.Role != domain.RoleSuperAdmin && photo.UploadedBy != actor.ID {
		return false, domain.NewError(http.StatusForbidden, "DELETE_OWN_ONLY", "คุณสามารถลบรูปได้เฉพาะรูปที่คุณเป็นผู้อัปโหลดเท่านั้น (เฉพาะผู้ดูแลระบบระดับสูงที่ลบได้ทุกรูป)", nil)
	}

	paths, err := s.photos.PermanentDeleteByID(ctx, photoID)
	if err != nil {
		return false, err
	}
	s.evictPhotoCaches(photoID)
	s.fs.DeletePhotoFiles(paths.ThumbPath, paths.PreviewPath, paths.OriginalPath, paths.StagingPath)

	urls := make([]string, 0, 2)
	imgBase := s.cfg.ImgBaseURL()
	if paths.ThumbPath != "" {
		urls = append(urls, imgBase+"/thumb/"+paths.ThumbPath)
	}
	if paths.PreviewPath != "" {
		urls = append(urls, imgBase+"/preview/"+paths.PreviewPath)
	}
	purged, _ := s.cfPurge.PurgeURLs(ctx, urls)

	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "photo.permanent_delete", "photo", photoID.String(),
		map[string]any{"short_code": paths.ShortCode, "cache_purged": purged}, ip, reqID)
	return purged, nil
}

func (s *UploadTakedownAdminService) BulkPhotoAction(ctx context.Context, actor *domain.User, action string, ids []uuid.UUID, ip, reqID string) (int, error) {
	if len(ids) < 1 || len(ids) > 100 {
		return 0, domain.NewError(http.StatusBadRequest, "INVALID_BULK_IDS", "กรุณาเลือกรูประหว่าง 1 ถึง 100 รูป", nil)
	}
	affected := 0
	var lastForbidden error
	for _, id := range ids {
		var err error
		switch action {
		case "delete":
			_, err = s.PermanentDeletePhoto(ctx, actor, id, ip, reqID)
		case "hide":
			_, err = s.ChangePhotoVisibility(ctx, actor, id, domain.VisibilityHidden, ip, reqID)
		case "restore":
			_, err = s.ChangePhotoVisibility(ctx, actor, id, domain.VisibilityPublic, ip, reqID)
		default:
			return 0, domain.NewError(http.StatusBadRequest, "INVALID_BULK_ACTION", "คำสั่งไม่ถูกต้อง (รองรับ delete, hide, restore)", nil)
		}
		if err == nil {
			affected++
		} else if ae, ok := domain.AsAppError(err); ok && ae.HTTPStatus == http.StatusForbidden {
			lastForbidden = err
		}
	}
	if affected == 0 && lastForbidden != nil {
		return 0, lastForbidden
	}
	return affected, nil
}

func (s *UploadTakedownAdminService) ReprocessPhoto(ctx context.Context, admin *domain.User, photoID uuid.UUID, ip, reqID string) error {
	if err := s.photos.RequeueLatestJobForPhoto(ctx, photoID); err != nil {
		return err
	}
	_ = s.audits.Insert(ctx, &admin.ID, admin.Email, "photo.reprocess", "photo", photoID.String(), nil, ip, reqID)
	return nil
}

func (s *UploadTakedownAdminService) purgePhotoFromCDN(ctx context.Context, photo *domain.PhotoRecord) (bool, error) {
	urls := make([]string, 0, 2)
	imgBase := s.cfg.ImgBaseURL()
	if photo.ThumbPath != "" {
		urls = append(urls, imgBase+"/thumb/"+photo.ThumbPath)
	}
	if photo.PreviewPath != "" {
		urls = append(urls, imgBase+"/preview/"+photo.PreviewPath)
	}
	return s.cfPurge.PurgeURLs(ctx, urls)
}

func (s *UploadTakedownAdminService) DeleteEventSafely(ctx context.Context, actor *domain.User, eventID uuid.UUID, force bool, ip, reqID string) (int, error) {
	refs, err := s.eventsAlbums.ListPhotoRefsByEvent(ctx, eventID)
	if err != nil {
		return 0, err
	}
	activeCount := 0
	for _, r := range refs {
		if r.ProcessingStatus != domain.PhotoFailed && r.Visibility != domain.VisibilityDeleted {
			activeCount++
		}
	}
	if activeCount > 0 {
		if !force {
			msg := fmt.Sprintf("อีเวนต์นี้ยังมีรูปภาพอยู่ %d รูป กรุณาลบรูปภาพก่อน หรือยืนยันการลบทั้งอีเวนต์พร้อมรูปทั้งหมด", activeCount)
			if actor.Role != domain.RoleSuperAdmin {
				msg = fmt.Sprintf("ไม่สามารถลบอีเวนต์นี้ได้ เนื่องจากยังมีรูปภาพอยู่ %d รูป (เฉพาะแอดมินระดับสูงเท่านั้นที่ลบทั้งอีเวนต์พร้อมรูปได้)", activeCount)
			}
			return 0, domain.NewError(http.StatusConflict, "EVENT_HAS_PHOTOS", msg, map[string]any{
				"photo_count": activeCount,
			})
		}
		if actor.Role != domain.RoleSuperAdmin {
			return 0, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่สามารถลบอีเวนต์พร้อมรูปภาพทั้งหมดได้", nil)
		}
	}

	if err := s.eventsAlbums.DeleteEventWithPhotos(ctx, eventID); err != nil {
		return 0, err
	}
	s.cleanupPhotoRefs(ctx, refs)
	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "event.delete", "event", eventID.String(), map[string]any{
		"force":          force,
		"deleted_photos": len(refs),
	}, ip, reqID)
	return len(refs), nil
}

func (s *UploadTakedownAdminService) DeleteAlbumSafely(ctx context.Context, actor *domain.User, albumID uuid.UUID, force bool, ip, reqID string) (int, error) {
	refs, err := s.eventsAlbums.ListPhotoRefsByAlbum(ctx, albumID)
	if err != nil {
		return 0, err
	}
	activeCount := 0
	for _, r := range refs {
		if r.ProcessingStatus != domain.PhotoFailed && r.Visibility != domain.VisibilityDeleted {
			activeCount++
		}
	}
	if activeCount > 0 {
		if !force {
			msg := fmt.Sprintf("อัลบั้มนี้ยังมีรูปภาพอยู่ %d รูป กรุณาลบรูปภาพก่อน หรือยืนยันการลบทั้งอัลบั้มพร้อมรูปทั้งหมด", activeCount)
			if actor.Role != domain.RoleSuperAdmin {
				msg = fmt.Sprintf("ไม่สามารถลบอัลบั้มนี้ได้ เนื่องจากยังมีรูปภาพอยู่ %d รูป (เฉพาะแอดมินระดับสูงเท่านั้นที่ลบทั้งอัลบั้มพร้อมรูปได้)", activeCount)
			}
			return 0, domain.NewError(http.StatusConflict, "ALBUM_HAS_PHOTOS", msg, map[string]any{
				"photo_count": activeCount,
			})
		}
		if actor.Role != domain.RoleSuperAdmin {
			return 0, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่สามารถลบอัลบั้มพร้อมรูปภาพทั้งหมดได้", nil)
		}
	}

	if err := s.eventsAlbums.DeleteAlbumWithPhotos(ctx, albumID); err != nil {
		return 0, err
	}
	s.cleanupPhotoRefs(ctx, refs)
	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "album.delete", "album", albumID.String(), map[string]any{
		"force":          force,
		"deleted_photos": len(refs),
	}, ip, reqID)
	return len(refs), nil
}

func (s *UploadTakedownAdminService) cleanupPhotoRefs(ctx context.Context, refs []repository.PhotoCleanupRef) {
	if len(refs) == 0 {
		return
	}
	imgBase := s.cfg.ImgBaseURL()
	urls := make([]string, 0, len(refs)*2)
	ids := make([]uuid.UUID, 0, len(refs))
	for _, p := range refs {
		ids = append(ids, p.ID)
		thumbDel := p.ThumbPath
		previewDel := p.PreviewPath
		origDel := p.OriginalPath
		// Reference-counted cleanup: keep physical file intact if another album still shares it
		if thumbDel != "" && s.photos.HasOtherMediaRef(ctx, "thumb_path", thumbDel) {
			thumbDel = ""
		}
		if previewDel != "" && s.photos.HasOtherMediaRef(ctx, "preview_path", previewDel) {
			previewDel = ""
		}
		if origDel != "" && s.photos.HasOtherMediaRef(ctx, "original_path", origDel) {
			origDel = ""
		}
		s.fs.DeletePhotoFiles(thumbDel, previewDel, origDel, p.ID.String()+".upload")
		if len(thumbDel) > 0 {
			urls = append(urls, imgBase+"/thumb/"+thumbDel)
		}
		if len(previewDel) > 0 {
			urls = append(urls, imgBase+"/preview/"+previewDel)
		}
	}
	s.evictPhotoCaches(ids...)
	// Purge Cloudflare CDN in chunks of 30 URLs
	for i := 0; i < len(urls); i += 30 {
		end := i + 30
		if end > len(urls) {
			end = len(urls)
		}
		_, _ = s.cfPurge.PurgeURLs(ctx, urls[i:end])
	}
}
