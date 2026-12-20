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
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type IssueReportHandler struct {
	authSvc   *service.AuthService
	reportSvc *service.IssueReportService
}

func NewIssueReportHandler(authSvc *service.AuthService, reportSvc *service.IssueReportService) *IssueReportHandler {
	return &IssueReportHandler{
		authSvc:   authSvc,
		reportSvc: reportSvc,
	}
}

// SubmitManual handles POST /api/v1/reports
// - Text-only JSON or multipart: login is NOT required (guest allowed, Same-Origin + rate-limited).
// - With image/video attachments: login + CSRF token REQUIRED (max 5 images + 1 video).
func (h *IssueReportHandler) SubmitManual(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	ip := middleware.GetClientIP(r.Context())
	ua := r.UserAgent()
	reqID := middleware.GetRequestID(r.Context())

	// If authenticated, always verify CSRF for safety
	if user != nil {
		sess := middleware.GetSession(r.Context())
		if !h.authSvc.VerifyCSRF(sess, strings.TrimSpace(r.Header.Get("X-CSRF-Token"))) {
			httpserver.WriteError(w, r, domain.ErrCSRFInvalid)
			return
		}
	}

	ct := strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Type")))
	var in service.SubmitManualReportInput

	if strings.HasPrefix(ct, "multipart/form-data") {
		// Max 76 MB total body (5 * 10MB images + 50MB video + form fields)
		r.Body = http.MaxBytesReader(w, r.Body, 76<<20)
		if err := r.ParseMultipartForm(16 << 20); err != nil {
			httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_MULTIPART", "ขนาดไฟล์รวมใหญ่เกินกำหนด (สูงสุด 75 MB) หรือข้อมูลอัปโหลดไม่ถูกต้อง", nil))
			return
		}
		defer func() {
			if r.MultipartForm != nil {
				_ = r.MultipartForm.RemoveAll()
			}
		}()

		in.Urgency = r.FormValue("urgency")
		in.Category = r.FormValue("category")
		in.Title = r.FormValue("title")
		in.Description = r.FormValue("description")
		in.TechnicalDetails = r.FormValue("technical_details")
		in.AttachmentNote = r.FormValue("attachment_note")
		in.PageURL = r.FormValue("page_url")
		in.GuestName = r.FormValue("guest_name")
		in.VideoSessionID = r.FormValue("video_session_id")

		if r.MultipartForm != nil {
			if imgs := r.MultipartForm.File["images"]; len(imgs) > 0 {
				in.ImageFiles = imgs
			}
			if vids := r.MultipartForm.File["video"]; len(vids) > 0 {
				if len(vids) > service.MaxReportVideos {
					httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "TOO_MANY_VIDEOS", "แนบวิดีโอได้สูงสุด 1 คลิปต่อการรายงาน 1 ครั้ง", nil))
					return
				}
				in.VideoFile = vids[0]
			}
		}
	} else {
		var body struct {
			Urgency          string `json:"urgency"`
			Category         string `json:"category"`
			Title            string `json:"title"`
			Description      string `json:"description"`
			TechnicalDetails string `json:"technical_details"`
			AttachmentNote   string `json:"attachment_note"`
			PageURL          string `json:"page_url"`
			GuestName        string `json:"guest_name"`
			VideoSessionID   string `json:"video_session_id"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
			httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "รูปแบบข้อมูลคำขอไม่ถูกต้อง", nil))
			return
		}
		in = service.SubmitManualReportInput{
			Urgency:          body.Urgency,
			Category:         body.Category,
			Title:            body.Title,
			Description:      body.Description,
			TechnicalDetails: body.TechnicalDetails,
			AttachmentNote:   body.AttachmentNote,
			PageURL:          body.PageURL,
			GuestName:        body.GuestName,
			VideoSessionID:   body.VideoSessionID,
			ImageFiles:       []*multipart.FileHeader{},
		}
	}

	rep, err := h.reportSvc.SubmitManual(r.Context(), user, in, ip, ua, reqID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, rep)
}

// SubmitAuto handles POST /api/v1/reports/auto (automatic client error detection beacon)
func (h *IssueReportHandler) SubmitAuto(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	ip := middleware.GetClientIP(r.Context())
	ua := r.UserAgent()

	var body struct {
		Category         string `json:"category"`
		Title            string `json:"title"`
		Description      string `json:"description"`
		PageURL          string `json:"page_url"`
		ErrorFingerprint string `json:"error_fingerprint"`
		ErrorStack       string `json:"error_stack"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลรายงานอัตโนมัติไม่ถูกต้อง", nil))
		return
	}

	rep, deduplicated, err := h.reportSvc.SubmitAuto(r.Context(), user, service.SubmitAutoReportInput{
		Category:         body.Category,
		Title:            body.Title,
		Description:      body.Description,
		PageURL:          body.PageURL,
		ErrorFingerprint: body.ErrorFingerprint,
		ErrorStack:       body.ErrorStack,
	}, ip, ua)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	status := http.StatusCreated
	if deduplicated {
		status = http.StatusOK
	}
	httpserver.WriteJSON(w, r, status, map[string]any{
		"ticket_code":  rep.TicketCode,
		"deduplicated": deduplicated,
		"report_id":    rep.ID,
	})
}

// ListAdmin handles GET /api/v1/admin/reports
func (h *IssueReportHandler) ListAdmin(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.reportSvc.ListAdmin(r.Context(), q.Get("status"), q.Get("source"), q.Get("urgency"), q.Get("q"), limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

// UpdateAdmin handles PATCH /api/v1/admin/reports/{id}
func (h *IssueReportHandler) UpdateAdmin(w http.ResponseWriter, r *http.Request) {
	admin := middleware.GetUser(r.Context())
	if admin == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	reportID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ID", "รหัสรายงานไม่ถูกต้อง", nil))
		return
	}
	var body struct {
		Status    string `json:"status"`
		AdminNote string `json:"admin_note"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}

	rep, err := h.reportSvc.UpdateAdmin(
		r.Context(),
		admin,
		reportID,
		body.Status,
		body.AdminNote,
		middleware.GetClientIP(r.Context()),
		middleware.GetRequestID(r.Context()),
	)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, rep)
}

// ServeAttachment handles GET /api/v1/admin/reports/{id}/attachments/{attId}
// Private admin-only media stream with HTTP Range support for smooth video playback.
func (h *IssueReportHandler) ServeAttachment(w http.ResponseWriter, r *http.Request) {
	reportID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	attID, err := uuid.Parse(chi.URLParam(r, "attId"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	att, absPath, err := h.reportSvc.ResolveAttachmentFile(r.Context(), reportID, attID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	cleanName := filepath.Base(strings.ReplaceAll(strings.TrimSpace(att.Filename), "\\", "/"))
	cleanName = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f || r == '"' || r == ';' {
			return -1
		}
		return r
	}, cleanName)
	if cleanName == "" || cleanName == "." || cleanName == "/" {
		cleanName = "attachment"
	}

	w.Header().Set("Content-Type", att.MimeType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox;")
	w.Header().Set("Cache-Control", "private, no-store, max-age=0")
	if disp := mime.FormatMediaType("inline", map[string]string{"filename": cleanName}); disp != "" {
		w.Header().Set("Content-Disposition", disp)
	} else {
		w.Header().Set("Content-Disposition", `inline; filename="attachment"`)
	}
	http.ServeFile(w, r, absPath)
}

// TrackReport handles POST /api/v1/reports/track (guest-safe status lookup using ticket_code + tracking_token)
func (h *IssueReportHandler) TrackReport(w http.ResponseWriter, r *http.Request) {
	var body struct {
		TicketCode    string `json:"ticket_code"`
		TrackingToken string `json:"tracking_token"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "รูปแบบข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	view, err := h.reportSvc.TrackReport(r.Context(), body.TicketCode, body.TrackingToken)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpserver.WriteJSON(w, r, http.StatusOK, view)
}

// InitVideoUpload handles POST /api/v1/reports/video/init (login + CSRF required)
func (h *IssueReportHandler) InitVideoUpload(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	var body struct {
		Filename        string  `json:"filename"`
		MimeType        string  `json:"mime_type"`
		TotalSize       int64   `json:"total_size"`
		DurationSeconds float64 `json:"duration_seconds"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	res, err := h.reportSvc.InitVideoUpload(r.Context(), user, body.Filename, body.MimeType, body.TotalSize, body.DurationSeconds)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, res)
}

// UploadVideoChunk handles PUT /api/v1/reports/video/{sessionId}/chunks/{index}
func (h *IssueReportHandler) UploadVideoChunk(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	sessID, err := uuid.Parse(chi.URLParam(r, "sessionId"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_SESSION_ID", "รหัสเซสชันไม่ถูกต้อง", nil))
		return
	}
	idx, err := strconv.Atoi(chi.URLParam(r, "index"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_INDEX", "ลำดับชิ้นส่วนไม่ถูกต้อง", nil))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, service.ReportVideoChunkSize+1024)
	if err := h.reportSvc.UploadVideoChunk(r.Context(), user, sessID, idx, r.Body); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"uploaded": true, "index": idx})
}

// CompleteVideoUpload handles POST /api/v1/reports/video/{sessionId}/complete
func (h *IssueReportHandler) CompleteVideoUpload(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	sessID, err := uuid.Parse(chi.URLParam(r, "sessionId"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_SESSION_ID", "รหัสเซสชันไม่ถูกต้อง", nil))
		return
	}
	res, err := h.reportSvc.CompleteVideoUpload(r.Context(), user, sessID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}
