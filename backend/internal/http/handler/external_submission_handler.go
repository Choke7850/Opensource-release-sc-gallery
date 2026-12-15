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
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type ExternalSubmissionHandler struct {
	cfg *config.Config
	svc *service.ExternalSubmissionService
}

func NewExternalSubmissionHandler(cfg *config.Config, svc *service.ExternalSubmissionService) *ExternalSubmissionHandler {
	return &ExternalSubmissionHandler{cfg: cfg, svc: svc}
}

// --- Public Contributor Endpoints (/api/v1/submit/{slug}...) ---

func (h *ExternalSubmissionHandler) GetPublicLinkInfo(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	user := middleware.GetUser(r.Context())
	ip := middleware.GetClientIP(r.Context())

	info, err := h.svc.GetPublicLinkInfo(r.Context(), slug, user, ip)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, info)
}

func (h *ExternalSubmissionHandler) UploadExternalPhoto(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	user := middleware.GetUser(r.Context())
	ip := middleware.GetClientIP(r.Context())
	reqID := middleware.GetRequestID(r.Context())

	maxBody := h.cfg.UploadMaxFileBytes + (4 << 20)
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	if err := r.ParseMultipartForm(16 << 20); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_MULTIPART", "ไฟล์มีขนาดใหญ่เกินกำหนดหรือข้อมูลอัปโหลดไม่ถูกต้อง", nil))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()

	file, header, err := r.FormFile("file")
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "MISSING_FILE", "กรุณาเลือกไฟล์รูปภาพที่ต้องการส่ง", nil))
		return
	}
	defer file.Close()

	showCredit := true
	if raw := strings.ToLower(strings.TrimSpace(r.FormValue("show_credit_public"))); raw == "false" || raw == "0" || raw == "no" {
		showCredit = false
	}

	res, err := h.svc.ReceiveExternalUpload(r.Context(), user, service.ExternalUploadInput{
		Slug:                 slug,
		ContributorName:      r.FormValue("contributor_name"),
		ContributorInstagram: r.FormValue("contributor_instagram"),
		ShowCreditPublic:     showCredit,
		Note:                 r.FormValue("note"),
		OriginalFilename:     header.Filename,
		FileReader:           file,
	}, ip, reqID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, res)
}

// --- Admin Endpoints (/api/v1/admin/submissions...) — Strictly RoleAdmin & RoleSuperAdmin ---

func (h *ExternalSubmissionHandler) GetStats(w http.ResponseWriter, r *http.Request) {
	st, err := h.svc.GetStats(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, st)
}

func (h *ExternalSubmissionHandler) ListLinks(w http.ResponseWriter, r *http.Request) {
	items, err := h.svc.ListLinks(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func parseOptionalTime(raw *string) (*time.Time, bool, error) {
	if raw == nil {
		return nil, false, nil
	}
	s := strings.TrimSpace(*raw)
	if s == "" {
		return nil, true, nil
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		u := t.UTC()
		return &u, false, nil
	}
	if t, err := time.ParseInLocation("2006-01-02T15:04", s, time.FixedZone("Asia/Bangkok", 7*3600)); err == nil {
		u := t.UTC()
		return &u, false, nil
	}
	return nil, false, domain.NewError(http.StatusBadRequest, "INVALID_DATETIME", "รูปแบบวันเวลาไม่ถูกต้อง", nil)
}

func parseOptionalUUID(raw *string) (*uuid.UUID, bool, error) {
	if raw == nil {
		return nil, false, nil
	}
	s := strings.TrimSpace(*raw)
	if s == "" {
		return nil, true, nil
	}
	id, err := uuid.Parse(s)
	if err != nil {
		return nil, false, domain.NewError(http.StatusBadRequest, "INVALID_ID", "รูปแบบรหัสอ้างอิงไม่ถูกต้อง", nil)
	}
	return &id, false, nil
}

func (h *ExternalSubmissionHandler) CreateLink(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	var body struct {
		Slug           string  `json:"slug"`
		Title          string  `json:"title"`
		Description    string  `json:"description"`
		RequireLogin   bool    `json:"require_login"`
		MaxPhotos      *int    `json:"max_photos"`
		MaxPerUploader *int    `json:"max_per_uploader"`
		StartsAt       *string `json:"starts_at"`
		ExpiresAt      *string `json:"expires_at"`
		DefaultEventID *string `json:"default_event_id"`
		DefaultAlbumID *string `json:"default_album_id"`
		AINSFWMode     string  `json:"ai_nsfw_mode"`
		IsActive       *bool   `json:"is_active"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}

	startsAt, _, err := parseOptionalTime(body.StartsAt)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	expiresAt, _, err := parseOptionalTime(body.ExpiresAt)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	defEventID, _, err := parseOptionalUUID(body.DefaultEventID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	defAlbumID, _, err := parseOptionalUUID(body.DefaultAlbumID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	isActive := true
	if body.IsActive != nil {
		isActive = *body.IsActive
	}

	created, err := h.svc.CreateLink(r.Context(), admin, service.AdminCreateLinkParams{
		Slug:           body.Slug,
		Title:          body.Title,
		Description:    body.Description,
		RequireLogin:   body.RequireLogin,
		MaxPhotos:      body.MaxPhotos,
		MaxPerUploader: body.MaxPerUploader,
		StartsAt:       startsAt,
		ExpiresAt:      expiresAt,
		DefaultEventID: defEventID,
		DefaultAlbumID: defAlbumID,
		AINSFWMode:     body.AINSFWMode,
		IsActive:       isActive,
	}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, created)
}

func (h *ExternalSubmissionHandler) UpdateLink(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ID", "รหัสลิงก์ไม่ถูกต้อง", nil))
		return
	}

	var body struct {
		Title          *string `json:"title"`
		Description    *string `json:"description"`
		RequireLogin   *bool   `json:"require_login"`
		MaxPhotos      *int    `json:"max_photos"`
		ClearMaxPhotos bool    `json:"clear_max_photos"`
		MaxPerUploader *int    `json:"max_per_uploader"`
		ClearMaxPerUp  bool    `json:"clear_max_per_uploader"`
		StartsAt       *string `json:"starts_at"`
		ExpiresAt      *string `json:"expires_at"`
		DefaultEventID *string `json:"default_event_id"`
		DefaultAlbumID *string `json:"default_album_id"`
		AINSFWMode     *string `json:"ai_nsfw_mode"`
		IsActive       *bool   `json:"is_active"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}

	startsAt, clearStarts, err := parseOptionalTime(body.StartsAt)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	expiresAt, clearExpires, err := parseOptionalTime(body.ExpiresAt)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	defEventID, clearEvent, err := parseOptionalUUID(body.DefaultEventID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	defAlbumID, clearAlbum, err := parseOptionalUUID(body.DefaultAlbumID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	updated, err := h.svc.UpdateLink(r.Context(), admin, id, repository.UpdateLinkInput{
		Title:          body.Title,
		Description:    body.Description,
		RequireLogin:   body.RequireLogin,
		MaxPhotos:      body.MaxPhotos,
		ClearMaxPhotos: body.ClearMaxPhotos,
		MaxPerUploader: body.MaxPerUploader,
		ClearMaxPerUp:  body.ClearMaxPerUp,
		StartsAt:       startsAt,
		ClearStartsAt:  clearStarts,
		ExpiresAt:      expiresAt,
		ClearExpiresAt: clearExpires,
		DefaultEventID: defEventID,
		ClearDefEvent:  clearEvent,
		DefaultAlbumID: defAlbumID,
		ClearDefAlbum:  clearAlbum,
		AINSFWMode:     body.AINSFWMode,
		IsActive:       body.IsActive,
	}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, updated)
}

func (h *ExternalSubmissionHandler) DeleteLink(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ID", "รหัสลิงก์ไม่ถูกต้อง", nil))
		return
	}
	if err := h.svc.DeleteLink(r.Context(), admin, id, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context())); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"deleted": true})
}

func (h *ExternalSubmissionHandler) ListSubmissions(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var linkID *uuid.UUID
	if raw := strings.TrimSpace(q.Get("link_id")); raw != "" {
		if parsed, err := uuid.Parse(raw); err == nil {
			linkID = &parsed
		}
	}
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))

	items, total, err := h.svc.ListSubmissions(r.Context(), repository.ListSubmissionsFilter{
		LinkID:     linkID,
		Status:     strings.TrimSpace(q.Get("status")),
		NSFWStatus: strings.TrimSpace(q.Get("nsfw_status")),
		Limit:      limit,
		Offset:     offset,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"items": items,
		"total": total,
	})
}

func (h *ExternalSubmissionHandler) ServeSubmissionMedia(w http.ResponseWriter, r *http.Request) {
	subID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	kind := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("kind")))
	if kind != "original" {
		kind = "thumb"
	}

	absPath, mimeType, filename, err := h.svc.ResolveAdminMedia(r.Context(), subID, kind)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	f, err := os.Open(absPath)
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}

	cleanName := filepath.Base(strings.ReplaceAll(strings.TrimSpace(filename), "\\", "/"))
	cleanName = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f || r == '"' || r == ';' {
			return -1
		}
		return r
	}, cleanName)
	if cleanName == "" || cleanName == "." || cleanName == "/" {
		cleanName = "submission.jpg"
	}

	w.Header().Set("Content-Type", mimeType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox;")
	w.Header().Set("Cache-Control", "private, no-store, max-age=0")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow, noai, noimageai")
	if disp := mime.FormatMediaType("inline", map[string]string{"filename": cleanName}); disp != "" {
		w.Header().Set("Content-Disposition", disp)
	}
	http.ServeContent(w, r, cleanName, st.ModTime(), f)
}

func (h *ExternalSubmissionHandler) RescanSubmission(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	subID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ID", "รหัสรายการไม่ถูกต้อง", nil))
		return
	}
	updated, err := h.svc.RescanSubmission(r.Context(), admin, subID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, updated)
}

func (h *ExternalSubmissionHandler) ApproveSubmissions(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	var body struct {
		SubmissionIDs  []string `json:"submission_ids"`
		EventID        string   `json:"event_id"`
		AlbumID        *string  `json:"album_id"`
		AutoCategorize bool     `json:"auto_categorize"`
		CreditMode     string   `json:"credit_mode"`
		PhotographerID *string  `json:"photographer_id"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}

	ids := make([]uuid.UUID, 0, len(body.SubmissionIDs))
	for _, raw := range body.SubmissionIDs {
		if id, err := uuid.Parse(strings.TrimSpace(raw)); err == nil {
			ids = append(ids, id)
		}
	}
	eventID, err := uuid.Parse(strings.TrimSpace(body.EventID))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_EVENT", "กรุณาเลือกอีเวนต์ปลายทางให้ถูกต้อง", nil))
		return
	}
	albumID, _, err := parseOptionalUUID(body.AlbumID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	photogID, _, err := parseOptionalUUID(body.PhotographerID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	res, err := h.svc.ApproveSubmissions(r.Context(), admin, service.ApproveSubmissionsParams{
		SubmissionIDs:  ids,
		EventID:        eventID,
		AlbumID:        albumID,
		AutoCategorize: body.AutoCategorize,
		CreditMode:     body.CreditMode,
		PhotographerID: photogID,
	}, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *ExternalSubmissionHandler) RejectSubmissions(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	var body struct {
		SubmissionIDs []string `json:"submission_ids"`
		Reason        string   `json:"reason"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	ids := make([]uuid.UUID, 0, len(body.SubmissionIDs))
	for _, raw := range body.SubmissionIDs {
		if id, err := uuid.Parse(strings.TrimSpace(raw)); err == nil {
			ids = append(ids, id)
		}
	}
	count, err := h.svc.RejectSubmissions(r.Context(), admin, ids, body.Reason, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"rejected_count": count})
}
