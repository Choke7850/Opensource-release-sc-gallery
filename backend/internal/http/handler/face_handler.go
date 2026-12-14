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
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type FaceHandler struct {
	faceSvc *service.FaceService
}

func NewFaceHandler(faceSvc *service.FaceService) *FaceHandler {
	return &FaceHandler{faceSvc: faceSvc}
}

func (h *FaceHandler) Status(w http.ResponseWriter, r *http.Request) {
	if h.faceSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, &domain.FaceServiceStatus{Available: false, PolicyVersion: domain.FacePolicyVersion})
		return
	}
	var uid *uuid.UUID
	isAdmin := false
	if u := middleware.GetUser(r.Context()); u != nil {
		id := u.ID
		uid = &id
		isAdmin = u.Role.Rank() >= domain.RoleAdmin.Rank()
	}
	status, err := h.faceSvc.GetStatus(r.Context(), uid)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	// Never disclose internal AI provider/model identifiers or global indexing counts to non-admin callers
	if !isAdmin && status != nil {
		status.Provider = ""
		status.Model = ""
		status.IndexedPhotos = 0
		status.TotalPhotos = 0
		status.TotalFaces = 0
	}
	httpserver.WriteJSON(w, r, http.StatusOK, status)
}

func (h *FaceHandler) AcceptConsent(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	var body struct {
		AgeConfirmed13Plus   bool `json:"age_confirmed_13plus"`
		GuardianAcknowledged bool `json:"guardian_acknowledged"`
		BiometricConsented   bool `json:"biometric_consented"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	consent, err := h.faceSvc.RecordConsent(
		r.Context(),
		user.ID,
		body.AgeConfirmed13Plus,
		body.GuardianAcknowledged,
		body.BiometricConsented,
		middleware.GetClientIP(r.Context()),
		r.UserAgent(),
	)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, consent)
}

func (h *FaceHandler) SearchBySelfie(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	// Cap total multipart request body and always clean up spilled temporary files
	r.Body = http.MaxBytesReader(w, r.Body, 16<<20)
	if err := r.ParseMultipartForm(16 << 20); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusRequestEntityTooLarge, "FILE_TOO_LARGE", "ขนาดภาพใบหน้าต้องไม่เกิน 15 MB หรือไม่สามารถอ่านไฟล์ได้", nil))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()
	file, header, err := r.FormFile("file")
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "MISSING_FILE", "กรุณาเลือกรูปภาพใบหน้าก่อนค้นหา", nil))
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, 15<<20+1))
	if err != nil || len(data) == 0 {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "EMPTY_FILE", "ไฟล์ภาพว่างเปล่าหรือไม่สามารถอ่านได้", nil))
		return
	}
	if len(data) > 15<<20 {
		httpserver.WriteError(w, r, domain.NewError(http.StatusRequestEntityTooLarge, "FILE_TOO_LARGE", "ขนาดภาพใบหน้าต้องไม่เกิน 15 MB", nil))
		return
	}

	saveProfile := strings.EqualFold(r.FormValue("save_profile"), "true") || r.FormValue("save_profile") == "1"
	var threshold float32
	if raw := strings.TrimSpace(r.FormValue("threshold")); raw != "" {
		if f, err := strconv.ParseFloat(raw, 32); err == nil {
			threshold = float32(f)
		}
	}

	res, err := h.faceSvc.SearchBySelfie(r.Context(), user.ID, header.Filename, data, saveProfile, threshold, middleware.GetClientIP(r.Context()))
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *FaceHandler) MyPhotos(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	var threshold float32
	if raw := strings.TrimSpace(r.URL.Query().Get("threshold")); raw != "" {
		if f, err := strconv.ParseFloat(raw, 32); err == nil {
			threshold = float32(f)
		}
	}
	res, err := h.faceSvc.SearchBySavedProfile(r.Context(), user.ID, threshold)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *FaceHandler) DeleteProfile(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	if err := h.faceSvc.RevokeAndDeleteProfile(r.Context(), user.ID, middleware.GetClientIP(r.Context())); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"deleted": true,
		"message": "ลบข้อมูลใบหน้าและถอนความยินยอมเรียบร้อยแล้ว",
	})
}

func (h *FaceHandler) AdminUnban(w http.ResponseWriter, r *http.Request) {
	rawID := chi.URLParam(r, "userId")
	targetID, err := uuid.Parse(rawID)
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_USER_ID", "รหัสผู้ใช้งานไม่ถูกต้อง", nil))
		return
	}
	if err := h.faceSvc.AdminUnban(r.Context(), targetID, middleware.GetClientIP(r.Context())); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"unbanned": true,
		"message":  "ปลดระงับสิทธิ์ AI ค้นหาใบหน้าและรีเซ็ตการเตือนเรียบร้อยแล้ว",
	})
}
