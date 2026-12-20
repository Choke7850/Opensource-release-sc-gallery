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
	"net/http"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

type RewardsHandler struct {
	repo *repository.RewardsRepo
}

func NewRewardsHandler(repo *repository.RewardsRepo) *RewardsHandler {
	return &RewardsHandler{repo: repo}
}

// PublicCatalog handles GET /api/v1/rewards/catalog
func (h *RewardsHandler) PublicCatalog(w http.ResponseWriter, r *http.Request) {
	cat, err := h.repo.GetPublicCatalog(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, cat)
}

// MyRewards handles GET /api/v1/rewards/me
func (h *RewardsHandler) MyRewards(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	res, err := h.repo.GetAndEvaluateUserRewards(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

// SyncActivity handles POST /api/v1/rewards/sync
// Syncs incremental views, downloads, IG story shares, AI searches, guest 15-day cookie merge, and feed affinities.
func (h *RewardsHandler) SyncActivity(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	var body struct {
		AddViews        int64 `json:"add_views"`
		AddDownloads    int64 `json:"add_downloads"`
		AddStories      int64 `json:"add_stories"`
		AddAISearches   int64 `json:"add_ai_searches"`
		AddFaceSearches int64 `json:"add_face_searches"`
		Affinities      []struct {
			Dimension string  `json:"dimension"`
			Key       string  `json:"key"`
			Weight    float64 `json:"weight"`
		} `json:"affinities"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	if err := h.repo.SyncUserCounters(
		r.Context(),
		user.ID,
		body.AddViews,
		body.AddDownloads,
		body.AddStories,
		body.AddAISearches,
		body.AddFaceSearches,
	); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	if len(body.Affinities) > 0 {
		if len(body.Affinities) > 30 {
			body.Affinities = body.Affinities[:30]
		}
		sigs := make([]struct {
			Dimension string
			Key       string
			Weight    float64
		}, len(body.Affinities))
		for i, a := range body.Affinities {
			sigs[i].Dimension = a.Dimension
			sigs[i].Key = a.Key
			sigs[i].Weight = a.Weight
		}
		_ = h.repo.UpsertFeedAffinity(r.Context(), user.ID, sigs)
	}

	res, err := h.repo.GetAndEvaluateUserRewards(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

// AdminOverview handles GET /api/v1/admin/rewards/overview
func (h *RewardsHandler) AdminOverview(w http.ResponseWriter, r *http.Request) {
	res, err := h.repo.GetAdminRewardsOverview(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}
