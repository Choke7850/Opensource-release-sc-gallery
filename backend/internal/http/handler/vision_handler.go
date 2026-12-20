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
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type VisionHandler struct {
	visionSvc *service.VisionService
}

func NewVisionHandler(visionSvc *service.VisionService) *VisionHandler {
	return &VisionHandler{visionSvc: visionSvc}
}

// PublicStatus handles GET /api/v1/vision/status
func (h *VisionHandler) PublicStatus(w http.ResponseWriter, r *http.Request) {
	if h.visionSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, &domain.PublicVisionStatus{Ready: false, Categories: []domain.VisionCategoryCount{}})
		return
	}
	st, err := h.visionSvc.GetPublicStatus(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, st)
}

// AdminOverview handles GET /api/v1/admin/vision/overview
func (h *VisionHandler) AdminOverview(w http.ResponseWriter, r *http.Request) {
	if h.visionSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, &domain.AdminVisionOverview{Available: false, Categories: []domain.VisionCategoryCount{}})
		return
	}
	ov, err := h.visionSvc.GetAdminOverview(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, ov)
}

// AdminListPhotos handles GET /api/v1/admin/vision/photos
func (h *VisionHandler) AdminListPhotos(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	res, err := h.visionSvc.ListAdminPhotos(r.Context(), q.Get("category"), q.Get("status"), q.Get("q"), limit, offset)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

// AdminUpdatePhotoContext handles PATCH /api/v1/admin/vision/photos/{id}
func (h *VisionHandler) AdminUpdatePhotoContext(w http.ResponseWriter, r *http.Request) {
	photoID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_PHOTO_ID", "รหัสรูปภาพไม่ถูกต้อง", nil))
		return
	}
	var body struct {
		PrimaryCategory string             `json:"primary_category"`
		Tags            []domain.VisionTag `json:"tags"`
		SceneSummary    string             `json:"scene_summary"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	if strings.TrimSpace(body.PrimaryCategory) == "" {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "CATEGORY_REQUIRED", "กรุณาระบุหมวดหมู่หลัก", nil))
		return
	}
	if err := h.visionSvc.UpdateAdminPhotoContext(r.Context(), photoID, body.PrimaryCategory, body.Tags, body.SceneSummary); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"updated": true, "photo_id": photoID})
}

// AdminRescanPhoto handles POST /api/v1/admin/vision/photos/{id}/rescan
func (h *VisionHandler) AdminRescanPhoto(w http.ResponseWriter, r *http.Request) {
	photoID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_PHOTO_ID", "รหัสรูปภาพไม่ถูกต้อง", nil))
		return
	}
	rec, err := h.visionSvc.RescanPhotoNow(r.Context(), photoID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, rec)
}

// AdminRescanMissing handles POST /api/v1/admin/vision/rescan-missing
func (h *VisionHandler) AdminRescanMissing(w http.ResponseWriter, r *http.Request) {
	reset, err := h.visionSvc.TriggerRescanMissing(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"triggered":    true,
		"reset_failed": reset,
	})
}

// AdminReindexAll handles POST /api/v1/admin/vision/reindex-all
// Queues every ready photo in the entire gallery for fresh AI categorization (mode: "smart" | "full_reembed").
func (h *VisionHandler) AdminReindexAll(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Mode string `json:"mode"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&body)
	fullReembed := strings.EqualFold(strings.TrimSpace(body.Mode), "full_reembed")
	affected, err := h.visionSvc.TriggerReindexAll(r.Context(), fullReembed)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"triggered":    true,
		"mode":         map[bool]string{true: "full_reembed", false: "smart"}[fullReembed],
		"queued_count": affected,
	})
}

// AdminAIAnalytics handles GET /api/v1/admin/ai/analytics?range=24h|7d|30d|90d
func (h *VisionHandler) AdminAIAnalytics(w http.ResponseWriter, r *http.Request) {
	rangeKey := r.URL.Query().Get("range")
	res, err := h.visionSvc.GetAIUsageAnalytics(r.Context(), rangeKey)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

// SuggestEnglishSlug handles POST /api/v1/admin/ai/suggest-slug (accessible to Photographer+)
func (h *VisionHandler) SuggestEnglishSlug(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title string `json:"title"`
		Kind  string `json:"kind"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<10)).Decode(&body); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_JSON", "ข้อมูลคำขอไม่ถูกต้อง", nil))
		return
	}
	title := strings.TrimSpace(body.Title)
	if title == "" {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"concepts": []string{}, "ai_powered": false})
		return
	}
	if h.visionSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"concepts": []string{}, "ai_powered": false})
		return
	}
	concepts, ok := h.visionSvc.SuggestEnglishSlugConcepts(r.Context(), title, body.Kind)
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"concepts":   concepts,
		"ai_powered": ok,
	})
}
