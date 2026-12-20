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
package handler

import (
	"fmt"
	"io"
	"net/http"
	"net/mail"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type AdminUploadHandler struct {
	cfg           *config.Config
	authSvc       *service.AuthService
	opsSvc        *service.UploadTakedownAdminService
	gallerySvc    *service.GalleryDownloadService
	notifSvc      *service.NotificationService
	teleSvc       *service.TelemetryService
	zipSvc        *service.ZIPUploadService
	eventsAlbums  *repository.EventAlbumRepo
	photos        *repository.PhotoRepo
	users         *repository.UserRepo
	takedowns     *repository.TakedownRepo
	announcements *repository.AnnouncementRepo
	jobs          *repository.JobRepo
	audits        *repository.AuditRepo
	notifs        *repository.NotificationRepo

	uploadBatchMu  sync.Mutex
	uploadBatchLog map[uuid.UUID][]time.Time
}

const (
	standardUploadBatchLimit  = 25
	standardUploadBatchWindow = 30 * time.Second
)

func (h *AdminUploadHandler) allowStandardUploadBatch(userID uuid.UUID) (bool, int) {
	now := time.Now()
	cutoff := now.Add(-standardUploadBatchWindow)
	h.uploadBatchMu.Lock()
	defer h.uploadBatchMu.Unlock()
	if h.uploadBatchLog == nil {
		h.uploadBatchLog = make(map[uuid.UUID][]time.Time)
	}
	// Periodically prune expired user entries to prevent unbounded memory growth
	if len(h.uploadBatchLog) > 100 {
		for uid, timestamps := range h.uploadBatchLog {
			if uid == userID {
				continue
			}
			active := false
			for _, ts := range timestamps {
				if ts.After(cutoff) {
					active = true
					break
				}
			}
			if !active {
				delete(h.uploadBatchLog, uid)
			}
		}
	}
	prev := h.uploadBatchLog[userID]
	kept := prev[:0]
	for _, ts := range prev {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= standardUploadBatchLimit {
		h.uploadBatchLog[userID] = kept
		waitSec := int(time.Until(kept[0].Add(standardUploadBatchWindow)).Seconds()) + 1
		if waitSec < 1 {
			waitSec = 1
		}
		return false, waitSec
	}
	kept = append(kept, now)
	h.uploadBatchLog[userID] = kept
	return true, 0
}

func NewAdminUploadHandler(
	cfg *config.Config,
	authSvc *service.AuthService,
	opsSvc *service.UploadTakedownAdminService,
	gallerySvc *service.GalleryDownloadService,
	notifSvc *service.NotificationService,
	teleSvc *service.TelemetryService,
	zipSvc *service.ZIPUploadService,
	eventsAlbums *repository.EventAlbumRepo,
	photos *repository.PhotoRepo,
	users *repository.UserRepo,
	takedowns *repository.TakedownRepo,
	announcements *repository.AnnouncementRepo,
	jobs *repository.JobRepo,
	audits *repository.AuditRepo,
	notifs *repository.NotificationRepo,
) *AdminUploadHandler {
	return &AdminUploadHandler{
		cfg:           cfg,
		authSvc:       authSvc,
		opsSvc:        opsSvc,
		gallerySvc:    gallerySvc,
		notifSvc:      notifSvc,
		teleSvc:       teleSvc,
		zipSvc:        zipSvc,
		eventsAlbums:  eventsAlbums,
		photos:        photos,
		users:         users,
		takedowns:     takedowns,
		announcements: announcements,
		jobs:          jobs,
		audits:        audits,
		notifs:        notifs,
	}
}

// --- Photographer Uploads & Own Photos ---

func (h *AdminUploadHandler) UploadPhoto(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user != nil && user.Role != domain.RoleSuperAdmin {
		if ok, waitSec := h.allowStandardUploadBatch(user.ID); !ok {
			httpserver.WriteError(w, r, domain.NewError(
				http.StatusTooManyRequests,
				"UPLOAD_BATCH_LIMIT_REACHED",
				"สิทธิ์ช่างภาพและแอดมินอัปโหลดได้ไม่เกิน 25 รูปต่อ 30 วินาที กรุณารอสักครู่ก่อนอัปโหลดชุดถัดไป",
				map[string]any{
					"max_batch_photos":    standardUploadBatchLimit,
					"retry_after_seconds": waitSec,
				},
			))
			return
		}
	}
	r.Body = http.MaxBytesReader(w, r.Body, h.cfg.UploadMaxFileBytes+1024*1024)
	if err := r.ParseMultipartForm(16 << 20); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusRequestEntityTooLarge, "UPLOAD_TOO_LARGE", "ไฟล์มีขนาดเกินเพดานที่อนุญาต (95 MB)", nil))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()

	eventID, err := uuid.Parse(strings.TrimSpace(r.FormValue("event_id")))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_EVENT_ID", "กรุณาระบุ event_id ให้ถูกต้อง", nil))
		return
	}
	albumID, err := uuid.Parse(strings.TrimSpace(r.FormValue("album_id")))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ALBUM_ID", "กรุณาระบุ album_id ให้ถูกต้อง", nil))
		return
	}
	var photographerID uuid.UUID
	if rawPID := strings.TrimSpace(r.FormValue("photographer_id")); rawPID != "" {
		if parsed, err := uuid.Parse(rawPID); err == nil {
			photographerID = parsed
		}
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "MISSING_FILE", "กรุณาแนบไฟล์รูปภาพในฟิลด์ file", nil))
		return
	}
	defer file.Close()

	res, err := h.opsSvc.ReceivePhotoUpload(
		r.Context(), user, eventID, albumID, photographerID,
		header.Filename, file,
		middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()),
	)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusAccepted, res)
}

func (h *AdminUploadHandler) UploadStatus(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	rawIDs := strings.TrimSpace(r.URL.Query().Get("ids"))
	if rawIDs == "" {
		httpserver.WriteJSON(w, r, http.StatusOK, []any{})
		return
	}
	parts := strings.Split(rawIDs, ",")
	if len(parts) > 100 {
		parts = parts[:100]
	}
	ids := make([]uuid.UUID, 0, len(parts))
	for _, p := range parts {
		if id, err := uuid.Parse(strings.TrimSpace(p)); err == nil {
			ids = append(ids, id)
		}
	}
	var uploaderScope *uuid.UUID
	if user != nil && user.Role.Rank() < domain.RoleAdmin.Rank() {
		uid := user.ID
		uploaderScope = &uid
	}
	items, err := h.photos.FindStatusesByIDs(r.Context(), ids, uploaderScope, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) ListMyPhotos(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	filter, err := parsePhotoFilterFromQuery(r, true)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	filter.UploadedByID = &user.ID
	cards, nextCursor, hasMore, err := h.gallerySvc.ListPhotos(r.Context(), filter)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WritePaginatedJSON(w, r, cards, httpserver.PaginationMeta{
		NextCursor: nextCursor,
		HasMore:    hasMore,
		Limit:      filter.Limit,
	})
}

// --- Dashboard ---

func (h *AdminUploadHandler) DashboardStats(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	stats, err := h.opsSvc.DashboardStats(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	// Hide admin-only takedown counts and worker queue internals from photographer role
	if user != nil && user.Role.Rank() < domain.RoleAdmin.Rank() && stats != nil {
		stats.OpenTakedowns = 0
		stats.Jobs = domain.JobCounts{}
	}
	httpserver.WriteJSON(w, r, http.StatusOK, stats)
}

// --- Events & Albums ---

var englishSlugRegex = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

func normalizeAndValidateEnglishSlug(raw string) (string, error) {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.Trim(s, "/")
	if len(s) < 1 || len(s) > 80 || !englishSlugRegex.MatchString(s) {
		return "", domain.NewError(
			http.StatusBadRequest,
			"INVALID_SLUG",
			"รหัสลิงก์ (slug) ต้องเป็นภาษาอังกฤษตัวพิมพ์เล็ก ตัวเลข และขีดกลาง (-) เท่านั้น เช่น sports-69 หรือ day-11-dec-69",
			nil,
		)
	}
	return s, nil
}

func (h *AdminUploadHandler) ListAllEvents(w http.ResponseWriter, r *http.Request) {
	items, err := h.eventsAlbums.ListEvents(r.Context(), false, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) CreateEvent(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	var body struct {
		Slug        string `json:"slug"`
		Title       string `json:"title"`
		Description string `json:"description"`
		EventDate   string `json:"event_date"`
		Priority    int    `json:"priority"`
		IsPublished *bool  `json:"is_published"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if strings.TrimSpace(body.Slug) == "" || strings.TrimSpace(body.Title) == "" || strings.TrimSpace(body.EventDate) == "" {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_EVENT", "กรุณาระบุชื่อกิจกรรม รหัสลิงก์ (slug) และวันที่จัดกิจกรรมให้ครบถ้วน", nil))
		return
	}
	cleanSlug, slugErr := normalizeAndValidateEnglishSlug(body.Slug)
	if slugErr != nil {
		httpserver.WriteError(w, r, slugErr)
		return
	}
	body.Slug = cleanSlug
	pub := true
	if body.IsPublished != nil {
		pub = *body.IsPublished
	}
	ev, err := h.eventsAlbums.CreateEvent(r.Context(), body.Slug, body.Title, body.Description, body.EventDate, body.Priority, pub, user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &user.ID, user.Email, "event.create", "event", ev.ID.String(),
		map[string]any{"slug": ev.Slug, "title": ev.Title, "priority": ev.Priority}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if h.notifSvc != nil {
		h.notifSvc.NotifyEventCreated(user, ev)
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, ev)
}

func (h *AdminUploadHandler) UpdateEvent(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		Slug         *string    `json:"slug"`
		Title        *string    `json:"title"`
		Description  *string    `json:"description"`
		EventDate    *string    `json:"event_date"`
		CoverPhotoID *uuid.UUID `json:"cover_photo_id"`
		ClearCover   bool       `json:"clear_cover"`
		Priority     *int       `json:"priority"`
		IsPublished  *bool      `json:"is_published"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if body.Slug != nil {
		cleanSlug, slugErr := normalizeAndValidateEnglishSlug(*body.Slug)
		if slugErr != nil {
			httpserver.WriteError(w, r, slugErr)
			return
		}
		body.Slug = &cleanSlug
	}
	ev, err := h.eventsAlbums.UpdateEvent(r.Context(), id, body.Slug, body.Title, body.Description, body.EventDate, body.CoverPhotoID, body.ClearCover, body.Priority, body.IsPublished)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if ev == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	_ = h.audits.Insert(r.Context(), &user.ID, user.Email, "event.update", "event", ev.ID.String(),
		map[string]any{"slug": ev.Slug, "title": ev.Title, "priority": ev.Priority}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, ev)
}

func (h *AdminUploadHandler) DeleteEvent(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	force := strings.EqualFold(strings.TrimSpace(r.URL.Query().Get("force")), "true")
	deletedPhotos, err := h.opsSvc.DeleteEventSafely(r.Context(), user, id, force, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"deleted":        true,
		"deleted_photos": deletedPhotos,
	})
}

func (h *AdminUploadHandler) ListEventAlbums(w http.ResponseWriter, r *http.Request) {
	eventID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	items, err := h.eventsAlbums.ListAlbumsByEvent(r.Context(), eventID, false)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) CreateAlbum(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	eventID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		Slug        string `json:"slug"`
		Title       string `json:"title"`
		Description string `json:"description"`
		SortOrder   int    `json:"sort_order"`
		Priority    int    `json:"priority"`
		IsPublished *bool  `json:"is_published"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if strings.TrimSpace(body.Slug) == "" || strings.TrimSpace(body.Title) == "" {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ALBUM", "กรุณาระบุชื่ออัลบั้มและรหัสลิงก์ (slug) ให้ครบถ้วน", nil))
		return
	}
	cleanSlug, slugErr := normalizeAndValidateEnglishSlug(body.Slug)
	if slugErr != nil {
		httpserver.WriteError(w, r, slugErr)
		return
	}
	body.Slug = cleanSlug
	pub := true
	if body.IsPublished != nil {
		pub = *body.IsPublished
	}
	al, err := h.eventsAlbums.CreateAlbum(r.Context(), eventID, body.Slug, body.Title, body.Description, body.SortOrder, body.Priority, pub)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &user.ID, user.Email, "album.create", "album", al.ID.String(),
		map[string]any{"event_id": eventID.String(), "title": al.Title, "slug": al.Slug, "priority": al.Priority}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if h.notifSvc != nil {
		h.notifSvc.NotifyAlbumCreated(user, eventID, al)
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, al)
}

func (h *AdminUploadHandler) UpdateAlbum(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	albumID, err := uuid.Parse(chi.URLParam(r, "albumId"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		Slug        *string `json:"slug"`
		Title       *string `json:"title"`
		Description *string `json:"description"`
		SortOrder   *int    `json:"sort_order"`
		Priority    *int    `json:"priority"`
		IsPublished *bool   `json:"is_published"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if body.Slug != nil {
		cleanSlug, slugErr := normalizeAndValidateEnglishSlug(*body.Slug)
		if slugErr != nil {
			httpserver.WriteError(w, r, slugErr)
			return
		}
		body.Slug = &cleanSlug
	}
	al, err := h.eventsAlbums.UpdateAlbum(r.Context(), albumID, body.Slug, body.Title, body.Description, body.SortOrder, body.Priority, body.IsPublished)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if al == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	_ = h.audits.Insert(r.Context(), &user.ID, user.Email, "album.update", "album", al.ID.String(),
		map[string]any{"slug": al.Slug, "title": al.Title, "priority": al.Priority, "sort_order": al.SortOrder}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, al)
}

func (h *AdminUploadHandler) DeleteAlbum(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	albumID, err := uuid.Parse(chi.URLParam(r, "albumId"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	force := strings.EqualFold(strings.TrimSpace(r.URL.Query().Get("force")), "true")
	deletedPhotos, err := h.opsSvc.DeleteAlbumSafely(r.Context(), user, albumID, force, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"deleted":        true,
		"deleted_photos": deletedPhotos,
	})
}

// --- Photos Management ---

func (h *AdminUploadHandler) ListAdminPhotos(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	filter, err := parsePhotoFilterFromQuery(r, true)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	// Scope non-admin photographers strictly to their own uploaded photos (never expose others' hidden/PDPA photos)
	if user != nil && user.Role.Rank() < domain.RoleAdmin.Rank() {
		uid := user.ID
		filter.UploadedByID = &uid
	}
	cards, nextCursor, hasMore, err := h.gallerySvc.ListPhotos(r.Context(), filter)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WritePaginatedJSON(w, r, cards, httpserver.PaginationMeta{
		NextCursor: nextCursor,
		HasMore:    hasMore,
		Limit:      filter.Limit,
	})
}

func (h *AdminUploadHandler) PatchPhoto(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		Visibility     *domain.PhotoVisibility `json:"visibility"`
		AlbumID        *uuid.UUID              `json:"album_id"`
		PhotographerID *uuid.UUID              `json:"photographer_id"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	var purged bool
	if body.Visibility != nil {
		purged, err = h.opsSvc.ChangePhotoVisibility(r.Context(), user, id, *body.Visibility, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
		if err != nil {
			httpserver.WriteError(w, r, err)
			return
		}
	}
	if body.AlbumID != nil || body.PhotographerID != nil {
		photo, err := h.photos.FindByIDOrShortCode(r.Context(), id.String())
		if err != nil {
			httpserver.WriteError(w, r, err)
			return
		}
		if photo == nil {
			httpserver.WriteError(w, r, domain.ErrNotFound)
			return
		}
		// Enforce ownership: non-admin photographers may only update metadata on their own uploaded photos
		if user.Role.Rank() < domain.RoleAdmin.Rank() && photo.UploadedBy != user.ID {
			httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "EDIT_OWN_ONLY", "คุณสามารถแก้ไขข้อมูลได้เฉพาะรูปที่คุณเป็นผู้อัปโหลดเท่านั้น", nil))
			return
		}
		if user.Role.Rank() < domain.RoleAdmin.Rank() {
			body.PhotographerID = nil
		}
		if body.AlbumID != nil {
			belongs, bErr := h.eventsAlbums.AlbumBelongsToEvent(r.Context(), *body.AlbumID, photo.EventID)
			if bErr != nil {
				httpserver.WriteError(w, r, bErr)
				return
			}
			if !belongs {
				httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ALBUM_EVENT", "อัลบั้มปลายทางไม่ได้อยู่ในอีเวนต์เดียวกับรูปภาพนี้", nil))
				return
			}
		}
		if body.AlbumID != nil || body.PhotographerID != nil {
			if err := h.photos.UpdateMetadata(r.Context(), id, body.AlbumID, body.PhotographerID); err != nil {
				httpserver.WriteError(w, r, err)
				return
			}
			_ = h.audits.Insert(r.Context(), &user.ID, user.Email, "photo.update_metadata", "photo", id.String(),
				map[string]any{"album_id": body.AlbumID, "photographer_id": body.PhotographerID},
				middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
		}
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"updated": true, "cache_purged": purged})
}

func (h *AdminUploadHandler) GetAdminPhotoDetail(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	detail, err := h.opsSvc.GetAdminPhotoDetail(r.Context(), id)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if user != nil && user.Role.Rank() < domain.RoleAdmin.Rank() && (detail.UploadedBy == nil || *detail.UploadedBy != user.ID) {
		httpserver.WriteError(w, r, domain.ErrForbidden)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, detail)
}

func (h *AdminUploadHandler) DeleteAdminPhoto(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	purged, err := h.opsSvc.PermanentDeletePhoto(r.Context(), admin, id, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"deleted": true, "cache_purged": purged})
}

func (h *AdminUploadHandler) BulkAdminPhotos(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	var body struct {
		Action   string   `json:"action"`
		PhotoIDs []string `json:"photo_ids"`
	}
	if err := httpserver.DecodeJSON(r, &body, 64*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	ids := make([]uuid.UUID, 0, len(body.PhotoIDs))
	for _, raw := range body.PhotoIDs {
		if parsed, err := uuid.Parse(strings.TrimSpace(raw)); err == nil {
			ids = append(ids, parsed)
		}
	}
	affected, err := h.opsSvc.BulkPhotoAction(r.Context(), admin, strings.ToLower(strings.TrimSpace(body.Action)), ids, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"affected": affected, "action": body.Action})
}

func (h *AdminUploadHandler) ReprocessAdminPhoto(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if err := h.opsSvc.ReprocessPhoto(r.Context(), admin, id, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context())); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"requeued": true})
}

// --- Admin Takedowns ---

func (h *AdminUploadHandler) ListAdminTakedowns(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	items, err := h.takedowns.ListAdmin(r.Context(), status, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) ApproveTakedown(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		ReviewNote string `json:"review_note"`
	}
	_ = httpserver.DecodeJSON(r, &body, 16*1024)
	res, err := h.opsSvc.ApproveTakedown(r.Context(), admin, id, body.ReviewNote, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *AdminUploadHandler) RejectTakedown(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		ReviewNote string `json:"review_note"`
	}
	_ = httpserver.DecodeJSON(r, &body, 16*1024)
	if err := h.opsSvc.RejectTakedown(r.Context(), admin, id, body.ReviewNote, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context())); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"status": "rejected"})
}

// --- Admin Users & Selectable Photographers ---

func (h *AdminUploadHandler) ListSelectablePhotographers(w http.ResponseWriter, r *http.Request) {
	items, err := h.users.ListSelectablePhotographers(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) isImmutableRootAdmin(addr string) bool {
	return security.SecureContainsFold(h.cfg.InitialAdminEmails, addr)
}

func (h *AdminUploadHandler) ListUsers(w http.ResponseWriter, r *http.Request) {
	items, err := h.users.List(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	for i := range items {
		if h.isImmutableRootAdmin(items[i].Email) {
			items[i].IsLockedRootAdmin = true
		}
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) InviteUser(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	if admin.Role != domain.RoleSuperAdmin {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่มีสิทธิ์เพิ่มหรือเปลี่ยนสิทธิ์ผู้ใช้", nil))
		return
	}
	var body struct {
		Email               string          `json:"email"`
		DisplayName         string          `json:"display_name"`
		Role                domain.UserRole `json:"role"`
		AllowExternalDomain bool            `json:"allow_external_domain"`
		StudentID           string          `json:"student_id"`
		Nickname            string          `json:"nickname"`
		ClassRoom           string          `json:"class_room"`
		Department          string          `json:"department"`
		Position            string          `json:"position"`
		InstagramHandle     string          `json:"instagram_handle"`
		Bio                 string          `json:"bio"`
		IsPhotographer      bool            `json:"is_photographer"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	cleanAddr, okAddr := validateStrictEmail(body.Email)
	if !body.Role.Valid() || !okAddr {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_USER", "กรุณาระบุอีเมลและสิทธิ์ผู้ใช้ให้ถูกต้อง", nil))
		return
	}
	body.Email = cleanAddr
	// Immutable protection for the 3 initial root super_admin emails
	if h.isImmutableRootAdmin(body.Email) && body.Role != domain.RoleSuperAdmin {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "IMMUTABLE_ROOT_ADMIN", "บัญชีผู้ดูแลระบบหลักนี้ถูกล็อกสิทธิ์ไว้ที่ระดับสูงสุดถาวร ไม่สามารถลดระดับได้", nil))
		return
	}
	isPhotog := body.IsPhotographer || body.Role == domain.RolePhotographer
	u, err := h.users.CreateInvited(r.Context(), body.Email, body.DisplayName, body.Role, body.AllowExternalDomain, repository.UserProfileInput{
		StudentID:       body.StudentID,
		Nickname:        body.Nickname,
		ClassRoom:       body.ClassRoom,
		Department:      body.Department,
		Position:        body.Position,
		InstagramHandle: body.InstagramHandle,
		Bio:             body.Bio,
		IsPhotographer:  isPhotog,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	u.IsLockedRootAdmin = h.isImmutableRootAdmin(u.Email)
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "user.invite", "user", u.ID.String(),
		map[string]any{"email": u.Email, "role": u.Role, "allow_external": u.AllowExternalDomain, "instagram": u.InstagramHandle},
		middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusCreated, u)
}

func (h *AdminUploadHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		DisplayName         *string          `json:"display_name"`
		Role                *domain.UserRole `json:"role"`
		AllowExternalDomain *bool            `json:"allow_external_domain"`
		IsActive            *bool            `json:"is_active"`
		StudentID           *string          `json:"student_id"`
		Nickname            *string          `json:"nickname"`
		ClassRoom           *string          `json:"class_room"`
		Department          *string          `json:"department"`
		Position            *string          `json:"position"`
		InstagramHandle     *string          `json:"instagram_handle"`
		Bio                 *string          `json:"bio"`
		IsPhotographer      *bool            `json:"is_photographer"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if body.Role != nil && !body.Role.Valid() {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ROLE", "สิทธิ์ผู้ใช้ไม่ถูกต้อง", nil))
		return
	}
	target, err := h.users.FindByID(r.Context(), id)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if target == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	// ONLY super_admin may change roles, active status, external-domain allowance, or student_id
	// (student_id links OAuth role inheritance & admin alert emails, so restricting it prevents privilege escalation)
	if (body.Role != nil || body.IsActive != nil || body.AllowExternalDomain != nil || body.StudentID != nil) &&
		admin.Role != domain.RoleSuperAdmin {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่มีสิทธิ์เปลี่ยนระดับสิทธิ์ สถานะ หรือรหัสนักเรียนของผู้ใช้", nil))
		return
	}
	// Immutable lock on the 3 initial root super_admin emails — NEVER allow downgrade or deactivation
	if h.isImmutableRootAdmin(target.Email) {
		if (body.Role != nil && *body.Role != domain.RoleSuperAdmin) || (body.IsActive != nil && !*body.IsActive) {
			httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "IMMUTABLE_ROOT_ADMIN", "บัญชีผู้ดูแลระบบหลักนี้ถูกล็อกสิทธิ์ไว้ที่ระดับสูงสุดถาวร ไม่สามารถลดระดับหรือระงับสิทธิ์ได้", nil))
			return
		}
	}
	// Protect super_admin and peer admin accounts from edits by lower/equal-tier admins
	if admin.Role != domain.RoleSuperAdmin && target.Role.Rank() >= admin.Role.Rank() && target.ID != admin.ID {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่แก้ไขบัญชีระดับนี้ได้", nil))
		return
	}
	u, err := h.users.UpdateAdmin(r.Context(), id, repository.UserAdminPatch{
		DisplayName:         body.DisplayName,
		Role:                body.Role,
		AllowExternalDomain: body.AllowExternalDomain,
		IsActive:            body.IsActive,
		StudentID:           body.StudentID,
		Nickname:            body.Nickname,
		ClassRoom:           body.ClassRoom,
		Department:          body.Department,
		Position:            body.Position,
		InstagramHandle:     body.InstagramHandle,
		Bio:                 body.Bio,
		IsPhotographer:      body.IsPhotographer,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if u == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if h.authSvc != nil {
		if body.IsActive != nil && !*body.IsActive {
			_ = h.authSvc.RevokeUserSessions(r.Context(), u.ID)
		} else if body.Role != nil || body.AllowExternalDomain != nil || body.IsActive != nil {
			h.authSvc.InvalidateUserSessions(u.ID)
		}
	}
	u.IsLockedRootAdmin = h.isImmutableRootAdmin(u.Email)
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "user.update", "user", u.ID.String(),
		map[string]any{"role": u.Role, "is_active": u.IsActive, "instagram": u.InstagramHandle}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, u)
}

// --- Admin Announcements ---

func (h *AdminUploadHandler) ListAllAnnouncements(w http.ResponseWriter, r *http.Request) {
	items, err := h.announcements.ListAll(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) CreateAnnouncement(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	var body struct {
		Title     string                   `json:"title"`
		Content   string                   `json:"content"`
		Level     domain.AnnouncementLevel `json:"level"`
		IsPinned  bool                     `json:"is_pinned"`
		StartsAt  *time.Time               `json:"starts_at"`
		ExpiresAt *time.Time               `json:"expires_at"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if strings.TrimSpace(body.Title) == "" || strings.TrimSpace(body.Content) == "" {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ANNOUNCEMENT", "กรุณาระบุหัวข้อและเนื้อหาประกาศ", nil))
		return
	}
	if body.Level == "" {
		body.Level = domain.LevelInfo
	}
	starts := time.Now()
	if body.StartsAt != nil {
		starts = *body.StartsAt
	}
	a, err := h.announcements.Create(r.Context(), strings.TrimSpace(body.Title), strings.TrimSpace(body.Content), body.Level, body.IsPinned, starts, body.ExpiresAt, admin.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "announcement.create", "announcement", a.ID.String(), nil, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if h.notifSvc != nil {
		h.notifSvc.NotifyAnnouncementCreated(admin, a)
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, a)
}

func (h *AdminUploadHandler) UpdateAnnouncement(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	var body struct {
		Title       *string                   `json:"title"`
		Content     *string                   `json:"content"`
		Level       *domain.AnnouncementLevel `json:"level"`
		IsPinned    *bool                     `json:"is_pinned"`
		StartsAt    *time.Time                `json:"starts_at"`
		ExpiresAt   *time.Time                `json:"expires_at"`
		ClearExpiry bool                      `json:"clear_expiry"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	a, err := h.announcements.Update(r.Context(), id, body.Title, body.Content, body.Level, body.IsPinned, body.StartsAt, body.ExpiresAt, body.ClearExpiry)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if a == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "announcement.update", "announcement", a.ID.String(), nil, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, a)
}

func (h *AdminUploadHandler) DeleteAnnouncement(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if err := h.announcements.Delete(r.Context(), id); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "announcement.delete", "announcement", id.String(), nil, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"deleted": true})
}

// --- Worker Jobs & Audit Logs ---

func (h *AdminUploadHandler) ListJobs(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	counts, err := h.jobs.Counts(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	items, err := h.jobs.List(r.Context(), status, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"counts": counts,
		"jobs":   items,
	})
}

func (h *AdminUploadHandler) RetryJob(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if err := h.jobs.RetryJob(r.Context(), id); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "job.retry", "image_job", strconv.FormatInt(id, 10), nil, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"requeued": true})
}

func (h *AdminUploadHandler) RetryAllFailedJobs(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	n, err := h.jobs.RetryAllFailed(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "job.retry_all_failed", "image_job", "all",
		map[string]any{"count": n}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"requeued_count": n})
}

func (h *AdminUploadHandler) ListAuditLogs(w http.ResponseWriter, r *http.Request) {
	action := strings.TrimSpace(r.URL.Query().Get("action"))
	targetType := strings.TrimSpace(r.URL.Query().Get("target_type"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	items, err := h.audits.List(r.Context(), action, targetType, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

// --- Admin Notifications & SMTP Test ---

func (h *AdminUploadHandler) ListAdminNotifications(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	includeAdmin := user.Role.Rank() >= domain.RoleAdmin.Rank()
	items, unread, err := h.notifs.ListForFeed(r.Context(), &user.ID, includeAdmin, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"items":        items,
		"unread_count": unread,
	})
}

func (h *AdminUploadHandler) MarkAdminNotificationRead(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	includeAdmin := user.Role.Rank() >= domain.RoleAdmin.Rank()
	if err := h.notifs.MarkRead(r.Context(), user.ID, id, includeAdmin); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"read": true})
}

func (h *AdminUploadHandler) MarkAllAdminNotificationsRead(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	includeAdmin := user.Role.Rank() >= domain.RoleAdmin.Rank()
	if err := h.notifs.MarkAllRead(r.Context(), user.ID, includeAdmin); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"read_all": true})
}

func (h *AdminUploadHandler) SendTestEmail(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	if admin == nil || admin.Role != domain.RoleSuperAdmin {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่สามารถทดสอบการส่งอีเมลระบบได้", nil))
		return
	}
	var body struct {
		To string `json:"to"`
	}
	_ = httpserver.DecodeJSON(r, &body, 8*1024)
	target := strings.TrimSpace(body.To)
	if len(target) == 0 {
		target = admin.Email
	} else {
		cleanTarget, okTarget := validateStrictEmail(target)
		if !okTarget {
			httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_EMAIL", "รูปแบบอีเมลปลายทางไม่ถูกต้อง", nil))
			return
		}
		target = cleanTarget
	}
	if err := h.notifSvc.SendTestEmail(target, admin.DisplayName); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadGateway, "SMTP_TEST_FAILED", "ไม่สามารถส่งอีเมลทดสอบได้: "+err.Error(), nil))
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "notification.test_email", "smtp", target, nil, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"sent": true,
		"to":   target,
	})
}

// LiveVisitorMonitor returns ONLY live online visitor counts strictly from in-memory TelemetryService state
// with ZERO PostgreSQL queries and ZERO database writes for 24/7 wall-monitor screens.
func (h *AdminUploadHandler) LiveVisitorMonitor(w http.ResponseWriter, r *http.Request) {
	now := time.Now().UTC()
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate")
	if h.teleSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
			"sampled_at":             now,
			"server_time":            now,
			"active_visitors":        0,
			"active_public_visitors": 0,
			"active_admin_visitors":  0,
			"total_online":           0,
			"requests_per_min":       0,
			"congestion_level":       domain.CongestionNormal,
			"monitor_mode_enabled":   false,
		})
		return
	}
	live := h.teleSvc.GetLiveSnapshot()
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"sampled_at":             live.SampledAt,
		"server_time":            now,
		"active_visitors":        live.ActivePublicVisitors,
		"active_public_visitors": live.ActivePublicVisitors,
		"active_admin_visitors":  live.ActiveAdminVisitors,
		"total_online":           live.ActivePublicVisitors + live.ActiveAdminVisitors,
		"requests_per_min":       live.RequestsPerMin,
		"congestion_level":       live.CongestionLevel,
		"monitor_mode_enabled":   h.teleSvc.IsMonitorModeEnabled(),
	})
}

func (h *AdminUploadHandler) GetMonitorMode(w http.ResponseWriter, r *http.Request) {
	enabled := h.teleSvc != nil && h.teleSvc.IsMonitorModeEnabled()
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"enabled": enabled})
}

func (h *AdminUploadHandler) SetMonitorMode(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	if admin == nil || (!admin.IsMonitorAccount && admin.Role != domain.RoleSuperAdmin) {
		httpserver.WriteError(w, r, domain.ErrForbidden)
		return
	}
	var body struct {
		Enabled bool `json:"enabled"`
	}
	if err := httpserver.DecodeJSON(r, &body, 4*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if h.teleSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"enabled": false})
		return
	}
	if err := h.teleSvc.SetMonitorModeEnabled(r.Context(), body.Enabled); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"enabled": body.Enabled})
}

func (h *AdminUploadHandler) TelemetryOverview(w http.ResponseWriter, r *http.Request) {
	rangeParam := strings.TrimSpace(r.URL.Query().Get("range"))
	var fromPtr, toPtr *time.Time
	if rawFrom := strings.TrimSpace(r.URL.Query().Get("from")); rawFrom != "" {
		if t, err := time.Parse(time.RFC3339, rawFrom); err == nil {
			u := t.UTC()
			fromPtr = &u
		}
	}
	if rawTo := strings.TrimSpace(r.URL.Query().Get("to")); rawTo != "" {
		if t, err := time.Parse(time.RFC3339, rawTo); err == nil {
			u := t.UTC()
			toPtr = &u
		}
	}
	overview, err := h.teleSvc.GetAdminOverviewWithBounds(r.Context(), rangeParam, fromPtr, toPtr)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, overview)
}

func (h *AdminUploadHandler) UpdateTelemetrySettings(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	if admin == nil || admin.Role != domain.RoleSuperAdmin {
		httpserver.WriteError(w, r, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่สามารถปรับการตั้งค่าแจ้งเตือนความหนาแน่นระบบได้", nil))
		return
	}
	var body domain.CongestionSettings
	if err := httpserver.DecodeJSON(r, &body, 16*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	saved, err := h.teleSvc.UpdateCongestionSettings(r.Context(), body)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "telemetry.update_settings", "congestion_alert", string(saved.Mode), map[string]any{
		"mode":               saved.Mode,
		"congested_visitors": saved.CongestedVisitors,
		"congested_ping_ms":  saved.CongestedPingMs,
		"congested_rpm":      saved.CongestedRPM,
	}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"settings":      saved,
		"public_status": h.teleSvc.GetPublicTrafficStatus(),
	})
}

func (h *AdminUploadHandler) ListTelemetryLogs(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"items": []any{}, "has_more": false})
		return
	}
	q := r.URL.Query()
	rangeKey, dur, _, _, _ := service.ParseTelemetryRangeDuration(strings.TrimSpace(q.Get("range")))
	if strings.TrimSpace(q.Get("range")) == "" {
		rangeKey = "24h"
		dur = 24 * time.Hour
	}
	limit, _ := strconv.Atoi(strings.TrimSpace(q.Get("limit")))
	if limit <= 0 || limit > 200 {
		limit = 80
	}
	statusMin, _ := strconv.Atoi(strings.TrimSpace(q.Get("status_min")))
	beforeID, _ := strconv.ParseInt(strings.TrimSpace(q.Get("before_id")), 10, 64)

	items, hasMore, err := h.teleSvc.ActivityLogs().Repo().QueryLogs(r.Context(), domain.ActivityLogFilter{
		Since:     time.Now().UTC().Add(-dur),
		Category:  strings.TrimSpace(q.Get("category")),
		Severity:  strings.TrimSpace(q.Get("severity")),
		Actor:     strings.TrimSpace(q.Get("actor")),
		IP:        strings.TrimSpace(q.Get("ip")),
		Action:    strings.TrimSpace(q.Get("action")),
		Query:     strings.TrimSpace(q.Get("q")),
		StatusMin: statusMin,
		BeforeID:  beforeID,
		Limit:     limit,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	var nextBeforeID int64
	if hasMore && len(items) > 0 {
		nextBeforeID = items[len(items)-1].ID
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"range":          rangeKey,
		"items":          items,
		"has_more":       hasMore,
		"next_before_id": nextBeforeID,
	})
}

func (h *AdminUploadHandler) ListTelemetryTrackedUsers(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"items": []any{}})
		return
	}
	q := r.URL.Query()
	rangeKey, dur, _, _, _ := service.ParseTelemetryRangeDuration(strings.TrimSpace(q.Get("range")))
	if strings.TrimSpace(q.Get("range")) == "" {
		rangeKey = "24h"
		dur = 24 * time.Hour
	}
	limit, _ := strconv.Atoi(strings.TrimSpace(q.Get("limit")))
	items, err := h.teleSvc.ActivityLogs().Repo().ListTrackedUsers(
		r.Context(),
		time.Now().UTC().Add(-dur),
		strings.TrimSpace(q.Get("role")),
		strings.TrimSpace(q.Get("q")),
		limit,
	)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"range": rangeKey,
		"items": items,
	})
}

func (h *AdminUploadHandler) ListTelemetryBackups(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"items": []any{}})
		return
	}
	items, err := h.teleSvc.ActivityLogs().Repo().ListBackupRuns(r.Context(), 40)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	ret, _ := h.teleSvc.ActivityLogs().Repo().ComputeRetentionSummary(r.Context())
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"items":     items,
		"retention": ret,
	})
}

func (h *AdminUploadHandler) RunTelemetryBackupNow(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusInternalServerError, "LOG_SERVICE_UNAVAILABLE", "ระบบสำรอง Log ยังไม่พร้อมใช้งาน", nil))
		return
	}
	run, err := h.teleSvc.ActivityLogs().RunBackupNow(r.Context(), "manual")
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if admin := middleware.GetUser(r.Context()); admin != nil {
		_ = h.audits.Insert(r.Context(), &admin.ID, admin.Email, "telemetry.backup_logs", "log_backup", run.Filename, map[string]any{
			"rows":  run.RowCount,
			"bytes": run.FileSizeBytes,
		}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	}
	httpserver.WriteJSON(w, r, http.StatusOK, run)
}

func (h *AdminUploadHandler) DownloadTelemetryBackup(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id <= 0 {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	run, err := h.teleSvc.ActivityLogs().Repo().FindBackupRunByID(r.Context(), id)
	if err != nil || run == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	baseDir := filepath.Clean(filepath.Join(h.cfg.OriginalsRoot, "_system_log_backups"))
	cleanTarget := filepath.Clean(run.FilePath)
	if !strings.HasPrefix(cleanTarget, baseDir+string(filepath.Separator)) {
		httpserver.WriteError(w, r, domain.ErrForbidden)
		return
	}
	f, err := os.Open(cleanTarget)
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	defer func() { _ = f.Close() }()

	w.Header().Set("Content-Type", "application/gzip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filepath.Base(cleanTarget)))
	w.Header().Set("Cache-Control", "no-store, private")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, f)
}

// --- Super Admin Resumable Chunked ZIP Uploads ---

func (h *AdminUploadHandler) InitZIPUpload(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	var body struct {
		EventID         string `json:"event_id"`
		AlbumID         string `json:"album_id"`
		PhotographerID  string `json:"photographer_id"`
		Filename        string `json:"filename"`
		FileFingerprint string `json:"file_fingerprint"`
		TotalSize       int64  `json:"total_size"`
		ChunkSize       int    `json:"chunk_size"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	eventID, err := uuid.Parse(strings.TrimSpace(body.EventID))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_EVENT_ID", "กรุณาเลือกอีเวนต์ให้ถูกต้อง", nil))
		return
	}
	albumID, err := uuid.Parse(strings.TrimSpace(body.AlbumID))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ALBUM_ID", "กรุณาเลือกอัลบั้มให้ถูกต้อง", nil))
		return
	}
	var photogID uuid.UUID
	if raw := strings.TrimSpace(body.PhotographerID); len(raw) > 0 {
		if parsed, pErr := uuid.Parse(raw); pErr == nil {
			photogID = parsed
		}
	}
	res, err := h.zipSvc.InitSession(r.Context(), actor, service.InitZIPRequest{
		EventID:         eventID,
		AlbumID:         albumID,
		PhotographerID:  photogID,
		Filename:        body.Filename,
		FileFingerprint: body.FileFingerprint,
		TotalSize:       body.TotalSize,
		ChunkSize:       body.ChunkSize,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *AdminUploadHandler) UploadZIPChunk(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	sessionID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	chunkIndex, err := strconv.Atoi(chi.URLParam(r, "index"))
	if err != nil || chunkIndex < 0 {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_INDEX", "ลำดับชิ้นส่วนไม่ถูกต้อง", nil))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, service.MaxZIPChunkSize+1024*1024)
	sess, err := h.zipSvc.UploadChunk(r.Context(), actor, sessionID, chunkIndex, r.Body, r.Header.Get("X-Chunk-SHA256"))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, sess)
}

func (h *AdminUploadHandler) CompleteZIPUpload(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	sessionID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	sess, err := h.zipSvc.CompleteSession(r.Context(), actor, sessionID, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusAccepted, sess)
}

func (h *AdminUploadHandler) GetZIPUploadSession(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	sessionID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	sess, err := h.zipSvc.GetSession(r.Context(), actor, sessionID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, sess)
}

func (h *AdminUploadHandler) ListZIPUploadSessions(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	items, err := h.zipSvc.ListSessions(r.Context(), actor)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *AdminUploadHandler) CancelZIPUploadSession(w http.ResponseWriter, r *http.Request) {
	actor := middleware.GetUser(r.Context())
	sessionID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if err := h.zipSvc.CancelSession(r.Context(), actor, sessionID); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"cancelled": true})
}

func (h *AdminUploadHandler) SidebarBadges(w http.ResponseWriter, r *http.Request) {
	badges, err := h.teleSvc.GetAdminSidebarBadges(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, badges)
}

func validateStrictEmail(raw string) (string, bool) {
	trimmed := strings.ToLower(strings.TrimSpace(raw))
	if len(trimmed) < 3 || len(trimmed) > 254 {
		return "", false
	}
	if strings.ContainsAny(trimmed, "\r\n\t <>\",;:\\") {
		return "", false
	}
	parsed, err := mail.ParseAddress(trimmed)
	if err != nil || !strings.EqualFold(parsed.Address, trimmed) {
		return "", false
	}
	return trimmed, true
}
