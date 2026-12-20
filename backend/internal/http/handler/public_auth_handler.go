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
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	httpserver "github.com/Choke7850/sc-gallery-oss/internal/http"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type PublicAuthHandler struct {
	cfg           *config.Config
	pool          *pgxpool.Pool
	authSvc       *service.AuthService
	gallerySvc    *service.GalleryDownloadService
	opsSvc        *service.UploadTakedownAdminService
	teleSvc       *service.TelemetryService
	eventsAlbums  *repository.EventAlbumRepo
	photos        *repository.PhotoRepo
	users         *repository.UserRepo
	announcements *repository.AnnouncementRepo
	takedowns     *repository.TakedownRepo
	notifs        *repository.NotificationRepo
	engagement    *repository.EngagementRepo
}

func NewPublicAuthHandler(
	cfg *config.Config,
	pool *pgxpool.Pool,
	authSvc *service.AuthService,
	gallerySvc *service.GalleryDownloadService,
	opsSvc *service.UploadTakedownAdminService,
	teleSvc *service.TelemetryService,
	eventsAlbums *repository.EventAlbumRepo,
	photos *repository.PhotoRepo,
	users *repository.UserRepo,
	announcements *repository.AnnouncementRepo,
	takedowns *repository.TakedownRepo,
	notifs *repository.NotificationRepo,
	engagement *repository.EngagementRepo,
) *PublicAuthHandler {
	return &PublicAuthHandler{
		cfg:           cfg,
		pool:          pool,
		authSvc:       authSvc,
		gallerySvc:    gallerySvc,
		opsSvc:        opsSvc,
		teleSvc:       teleSvc,
		eventsAlbums:  eventsAlbums,
		photos:        photos,
		users:         users,
		announcements: announcements,
		takedowns:     takedowns,
		notifs:        notifs,
		engagement:    engagement,
	}
}

func (h *PublicAuthHandler) Health(w http.ResponseWriter, r *http.Request) {
	if err := h.pool.Ping(r.Context()); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusServiceUnavailable, "DB_UNAVAILABLE", "ฐานข้อมูลไม่พร้อมใช้งาน", nil))
		return
	}
	if _, err := os.Stat(h.cfg.MediaRoot); err != nil {
		httpserver.WriteError(w, r, domain.NewError(http.StatusServiceUnavailable, "STORAGE_UNAVAILABLE", "SSD media storage ไม่พร้อมใช้งาน", nil))
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"status": "ok",
		"time":   time.Now().Format(time.RFC3339),
	})
}

func (h *PublicAuthHandler) PublicConfig(w http.ResponseWriter, r *http.Request) {
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"gallery_public_host":   h.cfg.GalleryPublicHost,
		"gallery_admin_host":    h.cfg.GalleryAdminHost,
		"img_base_url":          h.cfg.ImgBaseURL(),
		"allowed_school_domain": h.cfg.AllowedSchoolDomain,
		"bulk_zip_max_photos":   h.cfg.BulkZIPMaxPhotos,
		"upload_max_file_bytes": h.cfg.UploadMaxFileBytes,
		"csrf_cookie_name":      h.cfg.CSRFCookieName,
	})
}

func (h *PublicAuthHandler) PublicTrafficStatus(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, domain.PublicTrafficStatus{
			Level:     domain.CongestionNormal,
			ShowAlert: false,
			Title:     "ระบบพร้อมใช้งานปกติ",
			UpdatedAt: time.Now().UTC(),
		})
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, h.teleSvc.GetPublicTrafficStatus())
}

// --- Google OAuth 2.0 ---

func (h *PublicAuthHandler) cookieOptionsForHost(reqHost, cookieName string) (domainAttr string, secure bool) {
	if !security.SecureEqualFold(h.cfg.AppEnv, "production") && isLocalHost(reqHost) {
		return "", false
	}
	// RFC 6265bis: __Host- cookies MUST have Secure=true, Path=/, and NO Domain attribute (prevents Cookie Tossing)
	if strings.HasPrefix(cookieName, "__Host-") {
		return "", true
	}
	return h.cfg.CookieDomain, true
}

func (h *PublicAuthHandler) GoogleLogin(w http.ResponseWriter, r *http.Request) {
	returnTo := r.URL.Query().Get("return_to")
	authURL, signedState, err := h.authSvc.StartGoogleLogin(r.Host, returnTo)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	_, secureCookie := h.cookieOptionsForHost(r.Host, h.cfg.OAuthCookieName)
	oauthPath := "/api/v1/auth"
	if strings.HasPrefix(h.cfg.OAuthCookieName, "__Host-") {
		oauthPath = "/"
	}
	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.OAuthCookieName,
		Value:    signedState,
		Path:     oauthPath,
		HttpOnly: true,
		Secure:   secureCookie,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   600,
	})
	http.Redirect(w, r, authURL, http.StatusFound)
}

func (h *PublicAuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	stateCookie, err := r.Cookie(h.cfg.OAuthCookieName)
	var cookieVal string
	if err == nil {
		cookieVal = stateCookie.Value
	}
	_, secureOAuth := h.cookieOptionsForHost(r.Host, h.cfg.OAuthCookieName)
	oauthPath := "/api/v1/auth"
	if strings.HasPrefix(h.cfg.OAuthCookieName, "__Host-") {
		oauthPath = "/"
	}
	// Clear one-time state cookie immediately
	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.OAuthCookieName,
		Value:    "",
		Path:     oauthPath,
		HttpOnly: true,
		Secure:   secureOAuth,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})

	if oauthErr := r.URL.Query().Get("error"); oauthErr != "" {
		http.Redirect(w, r, "/?auth_error="+url.QueryEscape(oauthErr), http.StatusFound)
		return
	}

	outcome, err := h.authSvc.CompleteGoogleCallback(
		r.Context(),
		cookieVal,
		r.URL.Query().Get("code"),
		r.URL.Query().Get("state"),
		middleware.GetClientIP(r.Context()),
		r.UserAgent(),
		middleware.GetRequestID(r.Context()),
	)
	if err != nil {
		code := "AUTH_FAILED"
		if ae, ok := domain.AsAppError(err); ok {
			code = ae.Code
		}
		http.Redirect(w, r, "/?auth_error="+url.QueryEscape(code), http.StatusFound)
		return
	}

	sidDomain, sidSecure := h.cookieOptionsForHost(r.Host, h.cfg.SessionCookieName)
	csrfDomain, csrfSecure := h.cookieOptionsForHost(r.Host, h.cfg.CSRFCookieName)

	// Purge legacy non-__Host- cookies if migrating from earlier builds
	for _, legacyName := range []string{"scphoto_sid", "scphoto_csrf"} {
		if !security.SecureEqual(legacyName, h.cfg.SessionCookieName) && !security.SecureEqual(legacyName, h.cfg.CSRFCookieName) {
			http.SetCookie(w, &http.Cookie{
				Name:     legacyName,
				Value:    "",
				Path:     "/",
				Domain:   h.cfg.CookieDomain,
				HttpOnly: security.SecureEqual(legacyName, "scphoto_sid"),
				Secure:   sidSecure,
				SameSite: http.SameSiteLaxMode,
				MaxAge:   -1,
			})
		}
	}

	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.SessionCookieName,
		Value:    outcome.SessionToken,
		Path:     "/",
		Domain:   sidDomain,
		HttpOnly: true,
		Secure:   sidSecure,
		SameSite: http.SameSiteLaxMode,
		Expires:  outcome.ExpiresAt,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.CSRFCookieName,
		Value:    outcome.CSRFToken,
		Path:     "/",
		Domain:   csrfDomain,
		HttpOnly: false,
		Secure:   csrfSecure,
		SameSite: http.SameSiteLaxMode,
		Expires:  outcome.ExpiresAt,
	})

	http.Redirect(w, r, outcome.ReturnTo, http.StatusFound)
}

func (h *PublicAuthHandler) enrichUserFlags(user *domain.User) *domain.User {
	if user == nil {
		return nil
	}
	cp := *user
	if cp.IsMonitorAccount || h.cfg.IsMonitorEmail(cp.Email) {
		cp.IsMonitorAccount = true
		cp.MonitorModeActive = h.teleSvc != nil && h.teleSvc.IsMonitorModeEnabled()
	}
	return &cp
}

func (h *PublicAuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, h.enrichUserFlags(user))
}

// SessionStatus returns 200 OK for both authenticated and anonymous visitors so public pages do not emit 401 console errors.
func (h *PublicAuthHandler) SessionStatus(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
			"authenticated": false,
			"user":          nil,
		})
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"authenticated": true,
		"user":          h.enrichUserFlags(user),
	})
}

func (h *PublicAuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	sess := middleware.GetSession(r.Context())
	user := middleware.GetUser(r.Context())
	if sess != nil {
		_ = h.authSvc.Logout(r.Context(), sess.ID, user, middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()))
	}
	for _, name := range []string{h.cfg.SessionCookieName, h.cfg.CSRFCookieName} {
		dom, sec := h.cookieOptionsForHost(r.Host, name)
		http.SetCookie(w, &http.Cookie{
			Name:     name,
			Value:    "",
			Path:     "/",
			Domain:   dom,
			HttpOnly: security.SecureEqual(name, h.cfg.SessionCookieName),
			Secure:   sec,
			SameSite: http.SameSiteLaxMode,
			MaxAge:   -1,
		})
	}
	// Also clear any legacy wildcard cookies
	for _, legacyName := range []string{"scphoto_sid", "scphoto_csrf"} {
		http.SetCookie(w, &http.Cookie{
			Name:     legacyName,
			Value:    "",
			Path:     "/",
			Domain:   h.cfg.CookieDomain,
			HttpOnly: security.SecureEqual(legacyName, "scphoto_sid"),
			Secure:   !isLocalHost(r.Host),
			SameSite: http.SameSiteLaxMode,
			MaxAge:   -1,
		})
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"logged_out": true})
}

// --- Public Gallery, Facets & Announcements ---

func (h *PublicAuthHandler) ListActiveAnnouncements(w http.ResponseWriter, r *http.Request) {
	items, err := h.announcements.ListActive(r.Context())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *PublicAuthHandler) ListPublicEvents(w http.ResponseWriter, r *http.Request) {
	items, err := h.eventsAlbums.ListEvents(r.Context(), true, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *PublicAuthHandler) GetPublicEvent(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	ev, err := h.eventsAlbums.FindEventBySlug(r.Context(), slug, true, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if ev == nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, ev)
}

func (h *PublicAuthHandler) ListPublicPhotographers(w http.ResponseWriter, r *http.Request) {
	eventSlug := strings.TrimSpace(r.URL.Query().Get("event"))
	items, err := h.users.ListPublicPhotographers(r.Context(), eventSlug)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func (h *PublicAuthHandler) ListPublicPhotos(w http.ResponseWriter, r *http.Request) {
	filter, err := parsePhotoFilterFromQuery(r, false)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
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

func (h *PublicAuthHandler) GetPublicPhotoFacets(w http.ResponseWriter, r *http.Request) {
	filter, err := parsePhotoFilterFromQuery(r, false)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	facets, err := h.photos.ComputeFacets(r.Context(), filter)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, facets)
}

func (h *PublicAuthHandler) ListTrendingPhotos(w http.ResponseWriter, r *http.Request) {
	eventSlug := strings.TrimSpace(r.URL.Query().Get("event"))
	if eventSlug == "all" {
		eventSlug = ""
	}
	limit := 12
	if rawLim := strings.TrimSpace(r.URL.Query().Get("limit")); rawLim != "" {
		if n, err := strconv.Atoi(rawLim); err == nil && n >= 1 && n <= 24 {
			limit = n
		}
	}
	cards, err := h.gallerySvc.ListTrendingPhotos(r.Context(), eventSlug, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, cards)
}

func (h *PublicAuthHandler) ListRandomPhotos(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	eventSlug := strings.TrimSpace(q.Get("event"))
	if eventSlug == "all" {
		eventSlug = ""
	}
	limit := 24
	if rawLim := strings.TrimSpace(q.Get("limit")); rawLim != "" {
		if n, err := strconv.Atoi(rawLim); err == nil && n >= 1 && n <= 40 {
			limit = n
		}
	}
	var excludeIDs []uuid.UUID
	if rawEx := strings.TrimSpace(q.Get("exclude")); rawEx != "" {
		for _, part := range strings.Split(rawEx, ",") {
			if id, err := uuid.Parse(strings.TrimSpace(part)); err == nil {
				excludeIDs = append(excludeIDs, id)
			}
		}
	}
	cards, err := h.gallerySvc.ListRandomPhotos(r.Context(), eventSlug, excludeIDs, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, cards)
}

func (h *PublicAuthHandler) GetMyWrapped(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	stats, err := h.engagement.GetUserWrapped(r.Context(), user, h.cfg.ImgBaseURL())
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, stats)
}

func (h *PublicAuthHandler) ListMyEventAlerts(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	ids, err := h.eventsAlbums.ListUserPendingDropAlerts(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"event_ids": ids})
}

func (h *PublicAuthHandler) ToggleEventDropAlert(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	eventID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	res, err := h.eventsAlbums.ToggleEventDropAlert(r.Context(), eventID, user.ID, user.Email)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *PublicAuthHandler) RecordClientTelemetryEvent(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	user := h.enrichUserFlags(middleware.GetUser(r.Context()))
	if user != nil && user.MonitorModeActive {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	var body struct {
		Action     string         `json:"action"`
		Path       string         `json:"path"`
		TargetType string         `json:"target_type"`
		TargetID   string         `json:"target_id"`
		Detail     map[string]any `json:"detail"`
	}
	if err := httpserver.DecodeJSON(r, &body, 8*1024); err != nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if strings.EqualFold(strings.TrimSpace(body.Action), "photo_view") && strings.TrimSpace(body.TargetID) != "" && h.photos != nil {
		h.photos.IncrementViewCount(r.Context(), body.TargetID)
	}
	clientIP := middleware.GetClientIP(r.Context())
	vKey := h.teleSvc.VisitorKey(clientIP, r.UserAgent())
	h.teleSvc.ActivityLogs().RecordClientEvent(
		user, vKey, clientIP, r.UserAgent(), r.Referer(),
		middleware.GetRequestID(r.Context()),
		body.Action, body.Path, body.TargetType, body.TargetID, body.Detail,
	)
	w.WriteHeader(http.StatusNoContent)
}

// RecordClientTelemetryBatch ingests a batched array of up to 40 client UI events in a single HTTP request,
// cutting origin analytics requests by ~80% during 400+ concurrent user traffic peaks.
func (h *PublicAuthHandler) RecordClientTelemetryBatch(w http.ResponseWriter, r *http.Request) {
	if h.teleSvc == nil || h.teleSvc.ActivityLogs() == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	user := h.enrichUserFlags(middleware.GetUser(r.Context()))
	if user != nil && user.MonitorModeActive {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	var body struct {
		Events []struct {
			Action     string         `json:"action"`
			Path       string         `json:"path"`
			TargetType string         `json:"target_type"`
			TargetID   string         `json:"target_id"`
			Detail     map[string]any `json:"detail"`
		} `json:"events"`
	}
	if err := httpserver.DecodeJSON(r, &body, 64*1024); err != nil || len(body.Events) == 0 {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	clientIP := middleware.GetClientIP(r.Context())
	vKey := h.teleSvc.VisitorKey(clientIP, r.UserAgent())
	reqID := middleware.GetRequestID(r.Context())
	maxEvents := len(body.Events)
	if maxEvents > 40 {
		maxEvents = 40
	}
	for i := 0; i < maxEvents; i++ {
		ev := body.Events[i]
		if strings.EqualFold(strings.TrimSpace(ev.Action), "photo_view") && strings.TrimSpace(ev.TargetID) != "" && h.photos != nil {
			h.photos.IncrementViewCount(r.Context(), ev.TargetID)
		}
		h.teleSvc.ActivityLogs().RecordClientEvent(
			user, vKey, clientIP, r.UserAgent(), r.Referer(),
			reqID, ev.Action, ev.Path, ev.TargetType, ev.TargetID, ev.Detail,
		)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *PublicAuthHandler) GetPublicPhotoDetail(w http.ResponseWriter, r *http.Request) {
	idOrCode := chi.URLParam(r, "idOrCode")
	card, err := h.gallerySvc.GetPublicPhotoDetail(r.Context(), idOrCode)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if h.photos != nil {
		h.photos.IncrementViewCount(r.Context(), card.ID.String())
	}
	httpserver.WriteJSON(w, r, http.StatusOK, card)
}

// --- Downloads (X-Accel-Redirect & Bulk ZIP Store Streaming) ---

func (h *PublicAuthHandler) DownloadSinglePhoto(w http.ResponseWriter, r *http.Request) {
	idOrCode := chi.URLParam(r, "idOrCode")
	plan, err := h.gallerySvc.PrepareSingleDownload(r.Context(), idOrCode)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	user := h.enrichUserFlags(middleware.GetUser(r.Context()))
	isSilentMonitor := user != nil && user.MonitorModeActive
	if h.engagement != nil {
		h.claimVisitorLikesIfNeeded(w, r, user)
		var actorKey string
		var userID *uuid.UUID
		if user != nil {
			uid := user.ID
			userID = &uid
			actorKey = "u:" + user.ID.String()
		} else {
			actorKey = h.getOrCreateVisitorKey(w, r, true)
		}
		_ = h.engagement.EnsureLikedBatch(r.Context(), []uuid.UUID{plan.PhotoID}, actorKey, userID, user != nil && !isSilentMonitor)
		if user != nil && !isSilentMonitor {
			pid := plan.PhotoID
			h.engagement.RecordActivity(r.Context(), user.ID, "download", &pid, plan.ShortCode, plan.DownloadFilename)
		}
	}
	w.Header().Set("Content-Type", plan.ContentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, plan.DownloadFilename))
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("X-Accel-Redirect", plan.AccelRedirectPath)
	w.WriteHeader(http.StatusOK)
}

func (h *PublicAuthHandler) DownloadBulkZIP(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PhotoIDs []string `json:"photo_ids"`
	}
	if err := httpserver.DecodeJSON(r, &body, 64*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	ids := make([]uuid.UUID, 0, len(body.PhotoIDs))
	for _, raw := range body.PhotoIDs {
		parsed, err := uuid.Parse(strings.TrimSpace(raw))
		if err != nil {
			httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_PHOTO_ID", "รหัสรูปภาพไม่ถูกต้อง", nil))
			return
		}
		ids = append(ids, parsed)
	}

	user := h.enrichUserFlags(middleware.GetUser(r.Context()))
	isSilentMonitor := user != nil && user.MonitorModeActive
	var actorKey string
	var userID *uuid.UUID
	if h.engagement != nil && len(ids) > 0 && len(ids) <= h.cfg.BulkZIPMaxPhotos {
		h.claimVisitorLikesIfNeeded(w, r, user)
		if user != nil {
			uid := user.ID
			userID = &uid
			actorKey = "u:" + user.ID.String()
		} else {
			// Ensure Set-Cookie is written BEFORE StreamBulkZIP calls w.WriteHeader(http.StatusOK)
			actorKey = h.getOrCreateVisitorKey(w, r, true)
		}
	}

	var streamedIDs []uuid.UUID
	if err := h.gallerySvc.StreamBulkZIP(r.Context(), w, ids, func(downloadedIDs []uuid.UUID) {
		streamedIDs = downloadedIDs
		if h.engagement != nil && actorKey != "" {
			postCtx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 5*time.Second)
			defer cancel()
			_ = h.engagement.EnsureLikedBatch(postCtx, downloadedIDs, actorKey, userID, user != nil && !isSilentMonitor)
		}
	}); err != nil {
		// If the stream aborted after HTTP 200 headers were sent, do NOT append a JSON error into the ZIP stream.
		if errors.Is(err, service.ErrZIPStreamAborted) {
			return
		}
		httpserver.WriteError(w, r, err)
		return
	}
	if user != nil && !isSilentMonitor && h.engagement != nil && len(streamedIDs) > 0 {
		firstID := streamedIDs[0]
		h.engagement.RecordActivity(r.Context(), user.ID, "download_zip", &firstID, "", fmt.Sprintf("ดาวน์โหลดชุด ZIP (%d รูป)", len(streamedIDs)))
	}
}

// --- Photo Likes (Public Guest + Logged-In), Favorites (Login Required), Activity History & Smart Error Diagnostics ---

const visitorCookieName = "scphoto_vid"

func (h *PublicAuthHandler) signVisitorID(rawID string) string {
	mac := hmac.New(sha256.New, h.cfg.SessionHMACKey)
	_, _ = mac.Write([]byte("scphoto-vid-v1:" + rawID))
	return rawID + "." + hex.EncodeToString(mac.Sum(nil))[:24]
}

func (h *PublicAuthHandler) verifySignedVisitorID(cookieVal string) (string, bool) {
	parts := strings.SplitN(strings.TrimSpace(cookieVal), ".", 2)
	if len(parts) != 2 || len(parts[0]) < 16 || len(parts[0]) > 64 || len(parts[1]) != 24 {
		return "", false
	}
	expected := h.signVisitorID(parts[0])
	if !security.SecureEqual(expected, strings.TrimSpace(cookieVal)) {
		return "", false
	}
	return parts[0], true
}

func (h *PublicAuthHandler) getOrCreateVisitorKey(w http.ResponseWriter, r *http.Request, createIfMissing bool) string {
	if c, err := r.Cookie(visitorCookieName); err == nil {
		if verifiedID, ok := h.verifySignedVisitorID(c.Value); ok {
			return "v:" + verifiedID
		}
	}
	if !createIfMissing {
		return ""
	}
	rawID, err := security.RandomToken(24)
	if err != nil {
		rawID = uuid.NewString()
	}
	signed := h.signVisitorID(rawID)
	http.SetCookie(w, &http.Cookie{
		Name:     visitorCookieName,
		Value:    signed,
		Path:     "/",
		MaxAge:   365 * 24 * 3600,
		HttpOnly: true,
		Secure:   strings.EqualFold(h.cfg.AppEnv, "production") || r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https"),
		SameSite: http.SameSiteLaxMode,
	})
	return "v:" + rawID
}

func (h *PublicAuthHandler) claimVisitorLikesIfNeeded(w http.ResponseWriter, r *http.Request, user *domain.User) {
	if user == nil {
		return
	}
	if vk := h.getOrCreateVisitorKey(w, r, false); len(vk) > 0 {
		_ = h.engagement.ClaimVisitorLikes(r.Context(), vk, user.ID)
	}
}

func (h *PublicAuthHandler) GetEngagementMine(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	h.claimVisitorLikesIfNeeded(w, r, user)
	actorKeys := make([]string, 0, 2)
	var userID *uuid.UUID
	if user != nil {
		uid := user.ID
		userID = &uid
		actorKeys = append(actorKeys, "u:"+user.ID.String())
	}
	if vk := h.getOrCreateVisitorKey(w, r, false); len(vk) > 0 {
		actorKeys = append(actorKeys, vk)
	}
	res, err := h.engagement.GetMine(r.Context(), actorKeys, userID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *PublicAuthHandler) GetEngagementCounts(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PhotoIDs []string `json:"photo_ids"`
	}
	if err := httpserver.DecodeJSON(r, &body, 64*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if len(body.PhotoIDs) == 0 {
		httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"counts": map[string]any{}})
		return
	}
	const maxBatch = 300
	seen := make(map[uuid.UUID]struct{}, len(body.PhotoIDs))
	ids := make([]uuid.UUID, 0, len(body.PhotoIDs))
	for _, raw := range body.PhotoIDs {
		if len(ids) >= maxBatch {
			break
		}
		parsed, err := uuid.Parse(strings.TrimSpace(raw))
		if err != nil {
			continue
		}
		if _, dup := seen[parsed]; dup {
			continue
		}
		seen[parsed] = struct{}{}
		ids = append(ids, parsed)
	}
	counts, err := h.engagement.GetCountsByPhotoIDs(r.Context(), ids)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"counts": counts})
}

func (h *PublicAuthHandler) TogglePhotoLike(w http.ResponseWriter, r *http.Request) {
	photoID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	user := middleware.GetUser(r.Context())
	h.claimVisitorLikesIfNeeded(w, r, user)
	var actorKey string
	var userID *uuid.UUID
	if user != nil {
		uid := user.ID
		userID = &uid
		actorKey = "u:" + user.ID.String()
	} else {
		actorKey = h.getOrCreateVisitorKey(w, r, true)
	}

	res, _, err := h.engagement.ToggleLike(r.Context(), photoID, actorKey, userID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *PublicAuthHandler) TogglePhotoFavorite(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	photoID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	res, _, err := h.engagement.ToggleFavorite(r.Context(), photoID, user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, res)
}

func (h *PublicAuthHandler) ListMyLikes(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	h.claimVisitorLikesIfNeeded(w, r, user)
	records, err := h.engagement.ListLikedPhotos(r.Context(), user.ID, 200)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	cards := make([]domain.PhotoCard, 0, len(records))
	for _, rec := range records {
		cards = append(cards, h.gallerySvc.ToPhotoCard(rec, false))
	}
	httpserver.WriteJSON(w, r, http.StatusOK, cards)
}

func (h *PublicAuthHandler) ListMyFavorites(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	records, err := h.engagement.ListFavoritePhotos(r.Context(), user.ID, 200)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	cards := make([]domain.PhotoCard, 0, len(records))
	for _, rec := range records {
		cards = append(cards, h.gallerySvc.ToPhotoCard(rec, false))
	}
	httpserver.WriteJSON(w, r, http.StatusOK, cards)
}

func (h *PublicAuthHandler) GetMyActivity(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	h.claimVisitorLikesIfNeeded(w, r, user)
	feed, err := h.engagement.GetUserActivity(r.Context(), user.ID, h.cfg.ImgBaseURL(), 100)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, feed)
}

func (h *PublicAuthHandler) ReportDownloadError(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ErrorCode      string `json:"error_code"`
		HTTPStatus     int    `json:"http_status"`
		PhotoID        string `json:"photo_id"`
		PhotoShortCode string `json:"photo_short_code"`
		DownloadKind   string `json:"download_kind"`
		Detail         string `json:"detail"`
	}
	if err := httpserver.DecodeJSON(r, &body, 16*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	code := strings.ToUpper(strings.TrimSpace(body.ErrorCode))
	allowedCodes := map[string]string{
		"DOWNLOAD_SERVER_ERROR": "เซิร์ฟเวอร์ตอบกลับผิดพลาด (5xx)",
		"DOWNLOAD_NOT_FOUND":    "ไม่พบไฟล์ต้นฉบับบนเซิร์ฟเวอร์ (404)",
		"DOWNLOAD_TIMEOUT":      "หมดเวลาการเชื่อมต่อขณะดาวน์โหลด",
		"DOWNLOAD_CORRUPT":      "ไฟล์ที่ได้รับไม่สมบูรณ์ (0 byte หรือชนิดไฟล์ผิดพลาด)",
		"ZIP_SERVER_ERROR":      "สร้างไฟล์ ZIP ล้มเหลวฝั่งเซิร์ฟเวอร์",
		"ZIP_TIMEOUT":           "หมดเวลาขณะสร้างไฟล์ ZIP",
	}
	reasonTH, ok := allowedCodes[code]
	if !ok {
		httpserver.WriteError(w, r, domain.NewError(http.StatusBadRequest, "INVALID_ERROR_CODE", "ประเภทข้อผิดพลาดนี้ไม่ต้องรายงานแอดมิน", nil))
		return
	}

	kind := strings.ToLower(strings.TrimSpace(body.DownloadKind))
	if kind != "zip" {
		kind = "single"
	}

	var photoID *uuid.UUID
	if parsed, err := uuid.Parse(strings.TrimSpace(body.PhotoID)); err == nil {
		photoID = &parsed
	}
	shortCode := strings.TrimSpace(body.PhotoShortCode)
	if len(shortCode) > 32 {
		shortCode = shortCode[:32]
	}
	detail := strings.TrimSpace(body.Detail)
	if len(detail) > 400 {
		detail = detail[:400]
	}

	var userID *uuid.UUID
	userEmail := ""
	actorName := "ผู้ใช้งานทั่วไป"
	if user := middleware.GetUser(r.Context()); user != nil {
		uid := user.ID
		userID = &uid
		userEmail = user.Email
		actorName = user.DisplayName
	}

	ua := r.UserAgent()
	if len(ua) > 220 {
		ua = ua[:220]
	}

	shouldAlert, err := h.engagement.InsertErrorReport(r.Context(), repository.ClientErrorReportInput{
		ErrorCode:      code,
		HTTPStatus:     body.HTTPStatus,
		PhotoID:        photoID,
		PhotoShortCode: shortCode,
		DownloadKind:   kind,
		UserID:         userID,
		UserEmail:      userEmail,
		IPAddress:      middleware.GetClientIP(r.Context()),
		UserAgent:      ua,
		Detail:         detail,
	})
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}

	if shouldAlert && h.notifs != nil {
		title := "แจ้งปัญหาการดาวน์โหลดรูปภาพ"
		if shortCode != "" {
			title = fmt.Sprintf("แจ้งปัญหาดาวน์โหลด #%s ไม่สำเร็จ", shortCode)
		} else if kind == "zip" {
			title = "แจ้งปัญหาดาวน์โหลดไฟล์ ZIP ไม่สำเร็จ"
		}
		msg := fmt.Sprintf("สาเหตุที่ตรวจพบ: %s (HTTP %d)", reasonTH, body.HTTPStatus)
		if detail != "" {
			msg += " — " + detail
		}
		sev := "warning"
		if body.HTTPStatus >= 500 || code == "DOWNLOAD_NOT_FOUND" {
			sev = "urgent"
		}
		_, _ = h.notifs.Create(r.Context(), repository.CreateNotificationInput{
			Audience:           "admins",
			Kind:               "download_error",
			Severity:           sev,
			Title:              title,
			Message:            msg,
			ActorName:          actorName,
			PrimaryActionLabel: "ตรวจสอบสุขภาพระบบ",
			PrimaryActionURL:   "/admin/health",
			RefType:            "download_error",
			RefID:              shortCode,
		})
	}

	httpserver.WriteJSON(w, r, http.StatusCreated, map[string]any{
		"reported": true,
		"alerted":  shouldAlert,
	})
}

// --- Student PDPA Takedowns ---

func (h *PublicAuthHandler) SubmitTakedown(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	var body struct {
		PhotoID        string `json:"photo_id"`
		ReasonCategory string `json:"reason_category"`
		ReasonDetail   string `json:"reason_detail"`
	}
	if err := httpserver.DecodeJSON(r, &body, 32*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	report, err := h.opsSvc.SubmitTakedown(
		r.Context(), user, body.PhotoID, body.ReasonCategory, body.ReasonDetail,
		middleware.GetClientIP(r.Context()), middleware.GetRequestID(r.Context()),
	)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusCreated, report)
}

func (h *PublicAuthHandler) ListMyTakedowns(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	items, err := h.takedowns.ListByReporter(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, items)
}

func parsePhotoFilterFromQuery(r *http.Request, includeHidden bool) (domain.PhotoFilter, error) {
	q := r.URL.Query()
	limit := 40
	if rawLim := strings.TrimSpace(q.Get("limit")); rawLim != "" {
		if n, err := strconv.Atoi(rawLim); err == nil && n >= 1 && n <= 60 {
			limit = n
		}
	}

	sortMode := domain.SortNewestTaken
	switch strings.TrimSpace(q.Get("sort")) {
	case string(domain.SortOldestTaken):
		sortMode = domain.SortOldestTaken
	case string(domain.SortRecentlyUploaded):
		sortMode = domain.SortRecentlyUploaded
	case string(domain.SortMostDownloaded):
		sortMode = domain.SortMostDownloaded
	case string(domain.SortMostLiked):
		sortMode = domain.SortMostLiked
	case string(domain.SortTrending):
		sortMode = domain.SortTrending
	case string(domain.SortForYou):
		sortMode = domain.SortForYou
	}

	cursor, err := domain.DecodeCursor(strings.TrimSpace(q.Get("cursor")))
	if err != nil {
		return domain.PhotoFilter{}, domain.NewError(http.StatusBadRequest, "INVALID_CURSOR", "cursor ไม่ถูกต้อง", nil)
	}

	var albums []string
	if rawAlbums := strings.TrimSpace(q.Get("albums")); rawAlbums != "" {
		for _, a := range strings.Split(rawAlbums, ",") {
			if s := strings.TrimSpace(a); s != "" {
				albums = append(albums, s)
			}
		}
	} else if singleAlbum := strings.TrimSpace(q.Get("album")); singleAlbum != "" {
		albums = append(albums, singleAlbum)
	}

	var photographers []uuid.UUID
	if rawPhotogs := strings.TrimSpace(q.Get("photographers")); rawPhotogs != "" {
		for _, p := range strings.Split(rawPhotogs, ",") {
			if id, err := uuid.Parse(strings.TrimSpace(p)); err == nil {
				photographers = append(photographers, id)
			}
		}
	} else if singlePhotog := strings.TrimSpace(q.Get("photographer_id")); singlePhotog != "" {
		if id, err := uuid.Parse(singlePhotog); err == nil {
			photographers = append(photographers, id)
		}
	}

	orient := strings.ToLower(strings.TrimSpace(q.Get("orientation")))
	switch orient {
	case "", "landscape", "portrait", "square":
	default:
		orient = ""
	}

	var uploadedByID *uuid.UUID
	if rawUp := strings.TrimSpace(q.Get("uploaded_by")); rawUp != "" {
		if id, err := uuid.Parse(rawUp); err == nil {
			uploadedByID = &id
		}
	}
	parseUploadTime := func(raw string) *time.Time {
		s := strings.TrimSpace(raw)
		if s == "" {
			return nil
		}
		if sec, err := strconv.ParseInt(s, 10, 64); err == nil && sec > 0 {
			t := time.Unix(sec, 0).UTC()
			return &t
		}
		if t, err := time.Parse(time.RFC3339, s); err == nil {
			return &t
		}
		return nil
	}
	uploadedFrom := parseUploadTime(q.Get("uploaded_from"))
	uploadedTo := parseUploadTime(q.Get("uploaded_to"))

	statusFilter := ""
	if includeHidden {
		statusFilter = strings.TrimSpace(q.Get("status"))
	}
	var viewerID *uuid.UUID
	if u := middleware.GetUser(r.Context()); u != nil {
		id := u.ID
		viewerID = &id
	}
	var affEvents []string
	if rawAff := strings.TrimSpace(q.Get("aff_events")); rawAff != "" {
		for _, part := range strings.Split(rawAff, ",") {
			if s := strings.TrimSpace(part); s != "" && len(affEvents) < 8 {
				affEvents = append(affEvents, s)
			}
		}
	}
	return domain.PhotoFilter{
		EventSlug:       strings.TrimSpace(q.Get("event")),
		AlbumSlugs:      albums,
		PhotographerIDs: photographers,
		Date:            strings.TrimSpace(q.Get("date")),
		DateFrom:        strings.TrimSpace(q.Get("date_from")),
		DateTo:          strings.TrimSpace(q.Get("date_to")),
		TimeFrom:        strings.TrimSpace(q.Get("time_from")),
		TimeTo:          strings.TrimSpace(q.Get("time_to")),
		Orientation:     orient,
		Query:           strings.TrimSpace(q.Get("q")),
		AICategory:      strings.TrimSpace(q.Get("ai_category")),
		Sort:            sortMode,
		Limit:           limit,
		Cursor:          cursor,
		IncludeHidden:   includeHidden,
		UploadedByID:    uploadedByID,
		UploadedFrom:    uploadedFrom,
		UploadedTo:      uploadedTo,
		StatusFilter:    statusFilter,
		ViewerUserID:    viewerID,
		AffinityEvents:  affEvents,
	}, nil
}

func (h *PublicAuthHandler) ListPublicNotifications(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	var uid *uuid.UUID
	if u := middleware.GetUser(r.Context()); u != nil {
		uid = &u.ID
	}
	items, unread, err := h.notifs.ListForFeed(r.Context(), uid, false, limit)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{
		"items":        items,
		"unread_count": unread,
	})
}

func (h *PublicAuthHandler) MarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpserver.WriteError(w, r, domain.ErrNotFound)
		return
	}
	if err := h.notifs.MarkRead(r.Context(), user.ID, id, false); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"read": true})
}

func (h *PublicAuthHandler) MarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if err := h.notifs.MarkAllRead(r.Context(), user.ID, false); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, map[string]any{"read_all": true})
}

func (h *PublicAuthHandler) GetMyNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	prefs, err := h.notifs.GetUserPreferences(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, prefs)
}

func (h *PublicAuthHandler) UpdateMyNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUser(r.Context())
	if user == nil {
		httpserver.WriteError(w, r, domain.ErrUnauthorized)
		return
	}
	var body struct {
		EmailEnabled       *bool `json:"email_enabled"`
		EmailUploads       *bool `json:"email_uploads"`
		EmailAnnouncements *bool `json:"email_announcements"`
		EmailAccount       *bool `json:"email_account"`
		BrowserEnabled     *bool `json:"browser_enabled"`
	}
	if err := httpserver.DecodeJSON(r, &body, 8*1024); err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	cur, err := h.notifs.GetUserPreferences(r.Context(), user.ID)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	if body.EmailEnabled != nil {
		cur.EmailEnabled = *body.EmailEnabled
	}
	if body.EmailUploads != nil {
		cur.EmailUploads = *body.EmailUploads
	}
	if body.EmailAnnouncements != nil {
		cur.EmailAnnouncements = *body.EmailAnnouncements
	}
	if body.EmailAccount != nil {
		cur.EmailAccount = *body.EmailAccount
	}
	if body.BrowserEnabled != nil {
		cur.BrowserEnabled = *body.BrowserEnabled
	}
	saved, err := h.notifs.UpsertUserPreferences(r.Context(), cur)
	if err != nil {
		httpserver.WriteError(w, r, err)
		return
	}
	httpserver.WriteJSON(w, r, http.StatusOK, saved)
}

func isLocalHost(hostHeader string) bool {
	h := strings.ToLower(strings.TrimSpace(hostHeader))
	if idx := strings.IndexByte(h, ':'); idx > 0 {
		h = h[:idx]
	}
	return security.SecureEqual(h, "localhost") || security.SecureEqual(h, "127.0.0.1")
}
