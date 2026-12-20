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
package router

import (
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"golang.org/x/time/rate"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/http/handler"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

func New(
	cfg *config.Config,
	log *slog.Logger,
	authSvc *service.AuthService,
	teleSvc *service.TelemetryService,
	pubH *handler.PublicAuthHandler,
	admH *handler.AdminUploadHandler,
	faceH *handler.FaceHandler,
	reportH *handler.IssueReportHandler,
	visionH *handler.VisionHandler,
	extSubH *handler.ExternalSubmissionHandler,
	rewardsH *handler.RewardsHandler,
) http.Handler {
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recover(log))
	r.Use(middleware.CORS(cfg))
	r.Use(middleware.Authenticate(cfg, authSvc))
	r.Use(middleware.Telemetry(teleSvc))
	r.Use(middleware.AccessLog(log))
	r.Use(middleware.ActivityLog(teleSvc))

	// Distinct rate limit buckets per risk profile
	galleryRL := middleware.NewIPRateLimiter(rate.Limit(30), 60)
	authRL := middleware.NewIPRateLimiter(rate.Limit(0.5), 10)
	zipRL := middleware.NewIPRateLimiter(rate.Limit(4.0/300.0), 4)            // 4 req / 5 min
	takedownRL := middleware.NewUserOrIPRateLimiter(rate.Limit(5.0/3600.0), 5)    // 5 req / hour
	faceSearchRL := middleware.NewUserOrIPRateLimiter(rate.Limit(20.0/3600.0), 10) // 20 req / hour, burst 10 (DB quota enforces per-user limits)
	errorReportRL := middleware.NewIPRateLimiter(rate.Limit(5.0/300.0), 5)     // 5 req / 5 min
	trackReportRL := middleware.NewIPRateLimiter(rate.Limit(10.0/60.0), 10)    // 10 req / min for guest report status tracking
	videoChunkRL := middleware.NewUserOrIPRateLimiter(rate.Limit(1.0), 24)     // 1 chunk/sec, burst 24
	meRL := middleware.NewUserOrIPRateLimiter(rate.Limit(10.0), 25)            // 10 req/sec, burst 25
	rewardsSyncRL := middleware.NewUserOrIPRateLimiter(rate.Limit(0.25), 4)    // anti-cheat: 1 sync / 4s, burst 4
	uploadRL := middleware.NewUserOrIPRateLimiter(rate.Limit(15.0), 100)
	extSubmitRL := middleware.NewUserOrIPRateLimiter(rate.Limit(6.0), 25)      // 6 uploads/sec, burst 25 for external links

	r.Route("/api/v1", func(v1 chi.Router) {
		v1.Get("/health", pubH.Health)
		v1.Get("/config/public", pubH.PublicConfig)
		v1.Get("/status/traffic", pubH.PublicTrafficStatus)

		// Auth endpoints
		v1.Route("/auth", func(ar chi.Router) {
			ar.With(authRL.Middleware).Get("/google/login", pubH.GoogleLogin)
			ar.With(authRL.Middleware).Get("/callback/google", pubH.GoogleCallback)
			ar.Get("/session", pubH.SessionStatus)
			ar.With(middleware.RequireRole(domain.RoleStudent)).Get("/me", pubH.Me)
			ar.With(middleware.RequireRole(domain.RoleStudent), middleware.RequireCSRF(authSvc)).Post("/logout", pubH.Logout)
		})

		// Public Gallery & Announcements
		v1.Group(func(pub chi.Router) {
			pub.Use(galleryRL.Middleware)
			pub.Get("/announcements", pubH.ListActiveAnnouncements)
			pub.Get("/notifications", pubH.ListPublicNotifications)
			pub.Get("/events", pubH.ListPublicEvents)
			pub.Get("/events/{slug}", pubH.GetPublicEvent)
			pub.Get("/photographers", pubH.ListPublicPhotographers)
			pub.Get("/photos", pubH.ListPublicPhotos)
			pub.Get("/photos/facets", pubH.GetPublicPhotoFacets)
			pub.Get("/photos/trending", pubH.ListTrendingPhotos)
			pub.Get("/photos/random", pubH.ListRandomPhotos)
			pub.Get("/photos/{idOrCode}", pubH.GetPublicPhotoDetail)
			pub.Get("/photos/{idOrCode}/download", pubH.DownloadSinglePhoto)
			pub.Get("/engagement/mine", pubH.GetEngagementMine)
			pub.Post("/engagement/counts", pubH.GetEngagementCounts)
			pub.Get("/rewards/catalog", rewardsH.PublicCatalog)
		})

		// External Contributor Upload Links (Public metadata + Same-Origin/Rate-Limited upload into isolated moderation queue)
		v1.With(galleryRL.Middleware).Get("/submit/{slug}", extSubH.GetPublicLinkInfo)
		v1.With(extSubmitRL.Middleware, middleware.RequireSameOrigin(cfg), middleware.RequireCSRFIfAuthenticated(authSvc)).Post("/submit/{slug}/upload", extSubH.UploadExternalPhoto)

		// Public Photo Like (anyone including guests; Same-Origin + CSRF when logged in)
		v1.With(galleryRL.Middleware, middleware.RequireSameOrigin(cfg), middleware.RequireCSRFIfAuthenticated(authSvc)).Post("/photos/{id}/like", pubH.TogglePhotoLike)

		// Smart Client Download Error Diagnostic Report (rate-limited + Same-Origin + CSRF when logged in)
		v1.With(errorReportRL.Middleware, middleware.RequireSameOrigin(cfg), middleware.RequireCSRFIfAuthenticated(authSvc)).Post("/diagnostics/download-error", pubH.ReportDownloadError)

		// Public System Issue Reports (text-only allows guest; images/video require login+CSRF inside handler) + Auto Error Monitor + Guest Tracking
		v1.With(takedownRL.Middleware, middleware.RequireSameOrigin(cfg)).Post("/reports", reportH.SubmitManual)
		v1.With(trackReportRL.Middleware, middleware.RequireSameOrigin(cfg)).Post("/reports/track", reportH.TrackReport)
		v1.With(errorReportRL.Middleware, middleware.RequireSameOrigin(cfg), middleware.RequireCSRFIfAuthenticated(authSvc)).Post("/reports/auto", reportH.SubmitAuto)
		v1.Group(func(rv chi.Router) {
			rv.Use(middleware.RequireRole(domain.RoleStudent))
			rv.Use(middleware.RequireCSRF(authSvc))
			rv.With(takedownRL.Middleware).Post("/reports/video/init", reportH.InitVideoUpload)
			rv.With(videoChunkRL.Middleware).Put("/reports/video/{sessionId}/chunks/{index}", reportH.UploadVideoChunk)
			rv.With(takedownRL.Middleware).Post("/reports/video/{sessionId}/complete", reportH.CompleteVideoUpload)
		})

		// Client UI Movement Beacon (single + batched — Same-Origin)
		v1.With(galleryRL.Middleware, middleware.RequireSameOrigin(cfg)).Post("/telemetry/event", pubH.RecordClientTelemetryEvent)
		v1.With(galleryRL.Middleware, middleware.RequireSameOrigin(cfg)).Post("/telemetry/events", pubH.RecordClientTelemetryBatch)

		// AI Face Search (RTX A2000 InsightFace — Strict PDPA & @example.edu Opt-in)
		v1.With(galleryRL.Middleware).Get("/face/status", faceH.Status)
		// Multilingual Semantic Vision AI Public Category Discovery (no internal model/GPU specs)
		v1.With(galleryRL.Middleware).Get("/vision/status", visionH.PublicStatus)
		v1.Group(func(face chi.Router) {
			face.Use(middleware.RequireRole(domain.RoleStudent))
			face.With(meRL.Middleware).Get("/face/my-photos", faceH.MyPhotos)
			face.With(meRL.Middleware).Get("/face/profiles", faceH.ListNamedProfiles)
			face.With(meRL.Middleware, middleware.RequireCSRF(authSvc)).Patch("/face/profiles/{id}", faceH.RenameNamedProfile)
			face.With(meRL.Middleware, middleware.RequireCSRF(authSvc)).Delete("/face/profiles/{id}", faceH.DeleteNamedProfile)
			face.With(meRL.Middleware, middleware.RequireCSRF(authSvc)).Post("/face/consent", faceH.AcceptConsent)
			face.With(faceSearchRL.Middleware, middleware.RequireCSRF(authSvc)).Post("/face/search", faceH.SearchBySelfie)
			face.With(meRL.Middleware, middleware.RequireCSRF(authSvc)).Delete("/face/profile", faceH.DeleteProfile)
		})

		// Logged-in User Favorites, Likes, Wrapped, Event Drop Alerts & Personal Activity History
		v1.Group(func(me chi.Router) {
			me.Use(middleware.RequireRole(domain.RoleStudent))
			me.Use(meRL.Middleware)
			me.With(middleware.RequireCSRF(authSvc)).Post("/photos/{id}/favorite", pubH.TogglePhotoFavorite)
			me.With(middleware.RequireCSRF(authSvc)).Post("/events/{id}/drop-alert", pubH.ToggleEventDropAlert)
			me.Get("/me/likes", pubH.ListMyLikes)
			me.Get("/me/favorites", pubH.ListMyFavorites)
			me.Get("/me/activity", pubH.GetMyActivity)
			me.Get("/me/wrapped", pubH.GetMyWrapped)
			me.Get("/me/event-alerts", pubH.ListMyEventAlerts)
			me.Get("/me/notification-preferences", pubH.GetMyNotificationPreferences)
			me.With(middleware.RequireCSRF(authSvc)).Patch("/me/notification-preferences", pubH.UpdateMyNotificationPreferences)
			me.Get("/rewards/me", rewardsH.MyRewards)
			me.With(rewardsSyncRL.Middleware, middleware.RequireCSRF(authSvc)).Post("/rewards/sync", rewardsH.SyncActivity)
		})

		// Bulk ZIP Streaming (strict rate limit + Same-Origin + CSRF when logged in + HDD concurrency semaphore)
		v1.With(zipRL.Middleware, middleware.RequireSameOrigin(cfg), middleware.RequireCSRFIfAuthenticated(authSvc)).Post("/downloads/zip", pubH.DownloadBulkZIP)

		// Personal Notification Read Receipts
		v1.With(middleware.RequireRole(domain.RoleStudent), middleware.RequireCSRF(authSvc)).Post("/notifications/{id}/read", pubH.MarkNotificationRead)
		v1.With(middleware.RequireRole(domain.RoleStudent), middleware.RequireCSRF(authSvc)).Post("/notifications/read-all", pubH.MarkAllNotificationsRead)

		// Student PDPA Takedowns
		v1.Route("/takedowns", func(tr chi.Router) {
			tr.Use(middleware.RequireRole(domain.RoleStudent))
			tr.With(takedownRL.Middleware, middleware.RequireCSRF(authSvc)).Post("/", pubH.SubmitTakedown)
			tr.Get("/mine", pubH.ListMyTakedowns)
		})

		// Photographer Batch Upload & Own Photos
		v1.Route("/uploads", func(ur chi.Router) {
			ur.Use(middleware.RequireRole(domain.RolePhotographer))
			ur.With(uploadRL.Middleware, middleware.RequireCSRF(authSvc)).Post("/photo", admH.UploadPhoto)
			ur.Get("/status", admH.UploadStatus)

			// Strict Super Admin-Only Resumable Chunked ZIP Archive Upload
			ur.Route("/zip", func(zr chi.Router) {
				zr.Use(middleware.RequireRole(domain.RoleSuperAdmin))
				zr.Get("/sessions", admH.ListZIPUploadSessions)
				zr.Get("/{id}", admH.GetZIPUploadSession)
				zr.With(middleware.RequireCSRF(authSvc)).Post("/init", admH.InitZIPUpload)
				zr.With(middleware.RequireCSRF(authSvc)).Put("/{id}/chunks/{index}", admH.UploadZIPChunk)
				zr.With(middleware.RequireCSRF(authSvc)).Post("/{id}/complete", admH.CompleteZIPUpload)
				zr.With(middleware.RequireCSRF(authSvc)).Delete("/{id}", admH.CancelZIPUploadSession)
			})
		})

		v1.Route("/photographer", func(pr chi.Router) {
			pr.Use(middleware.RequireRole(domain.RolePhotographer))
			pr.Get("/photos", admH.ListMyPhotos)
			pr.With(middleware.RequireCSRF(authSvc)).Patch("/photos/{id}", admH.PatchPhoto)
		})

		// Admin & Photographer Portal
		v1.Route("/admin", func(adm chi.Router) {
			// Photographer+ accessible operational routes (ownership enforced inside service for delete/hide)
			adm.Group(func(staff chi.Router) {
				staff.Use(middleware.RequireRole(domain.RolePhotographer))
				staff.Get("/dashboard/stats", admH.DashboardStats)
				staff.Get("/sidebar/badges", admH.SidebarBadges)
				staff.Get("/telemetry/live-visitors", admH.LiveVisitorMonitor)
				staff.Get("/telemetry/monitor-mode", admH.GetMonitorMode)
				staff.With(middleware.RequireCSRF(authSvc)).Patch("/telemetry/monitor-mode", admH.SetMonitorMode)
				staff.Get("/notifications", admH.ListAdminNotifications)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/notifications/{id}/read", admH.MarkAdminNotificationRead)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/notifications/read-all", admH.MarkAllAdminNotificationsRead)
				staff.Get("/photographers", admH.ListSelectablePhotographers)
				staff.Get("/events", admH.ListAllEvents)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/events", admH.CreateEvent)
				staff.Get("/events/{id}/albums", admH.ListEventAlbums)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/events/{id}/albums", admH.CreateAlbum)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/ai/suggest-slug", visionH.SuggestEnglishSlug)

				staff.Get("/photos", admH.ListAdminPhotos)
				staff.Get("/photos/{id}/detail", admH.GetAdminPhotoDetail)
				staff.With(middleware.RequireCSRF(authSvc)).Patch("/photos/{id}", admH.PatchPhoto)
				staff.With(middleware.RequireCSRF(authSvc)).Delete("/photos/{id}", admH.DeleteAdminPhoto)
				staff.With(middleware.RequireCSRF(authSvc)).Post("/photos/bulk-action", admH.BulkAdminPhotos)
			})

			// Council Admin & Super Admin routes (Takedowns, Users, Announcements, Event/Album Update & Delete)
			adm.Group(func(onlyAdmin chi.Router) {
				onlyAdmin.Use(middleware.RequireRole(domain.RoleAdmin))
				onlyAdmin.Use(middleware.RequireCSRF(authSvc))

				onlyAdmin.Patch("/events/{id}", admH.UpdateEvent)
				onlyAdmin.Delete("/events/{id}", admH.DeleteEvent)
				onlyAdmin.Patch("/albums/{albumId}", admH.UpdateAlbum)
				onlyAdmin.Delete("/albums/{albumId}", admH.DeleteAlbum)
				onlyAdmin.Post("/photos/{id}/reprocess", admH.ReprocessAdminPhoto)

				onlyAdmin.Get("/takedowns", admH.ListAdminTakedowns)
				onlyAdmin.Post("/takedowns/{id}/approve", admH.ApproveTakedown)
				onlyAdmin.Post("/takedowns/{id}/reject", admH.RejectTakedown)

				onlyAdmin.Get("/reports", reportH.ListAdmin)
				onlyAdmin.Patch("/reports/{id}", reportH.UpdateAdmin)
				onlyAdmin.Get("/reports/{id}/attachments/{attId}", reportH.ServeAttachment)

				onlyAdmin.Get("/ai/analytics", visionH.AdminAIAnalytics)
				onlyAdmin.Get("/rewards/overview", rewardsH.AdminOverview)
				onlyAdmin.Get("/vision/overview", visionH.AdminOverview)
				onlyAdmin.Get("/vision/photos", visionH.AdminListPhotos)
				onlyAdmin.Patch("/vision/photos/{id}", visionH.AdminUpdatePhotoContext)
				onlyAdmin.Post("/vision/photos/{id}/rescan", visionH.AdminRescanPhoto)
				onlyAdmin.Post("/vision/rescan-missing", visionH.AdminRescanMissing)
				onlyAdmin.Post("/vision/reindex-all", visionH.AdminReindexAll)

				onlyAdmin.Get("/users", admH.ListUsers)
				onlyAdmin.Post("/users", admH.InviteUser)
				onlyAdmin.Patch("/users/{id}", admH.UpdateUser)

				onlyAdmin.Get("/announcements", admH.ListAllAnnouncements)
				onlyAdmin.Post("/announcements", admH.CreateAnnouncement)
				onlyAdmin.Patch("/announcements/{id}", admH.UpdateAnnouncement)
				onlyAdmin.Delete("/announcements/{id}", admH.DeleteAnnouncement)

				// External Contributor Upload Links & Council Moderation Queue (Admin & Super Admin ONLY)
				onlyAdmin.Get("/submissions/stats", extSubH.GetStats)
				onlyAdmin.Get("/submissions/links", extSubH.ListLinks)
				onlyAdmin.Post("/submissions/links", extSubH.CreateLink)
				onlyAdmin.Patch("/submissions/links/{id}", extSubH.UpdateLink)
				onlyAdmin.Delete("/submissions/links/{id}", extSubH.DeleteLink)
				onlyAdmin.Get("/submissions", extSubH.ListSubmissions)
				onlyAdmin.Get("/submissions/{id}/media", extSubH.ServeSubmissionMedia)
				onlyAdmin.Post("/submissions/{id}/rescan", extSubH.RescanSubmission)
				onlyAdmin.Post("/submissions/approve", extSubH.ApproveSubmissions)
				onlyAdmin.Post("/submissions/reject", extSubH.RejectSubmissions)
			})

			// Strict Super Admin-Only System routes (System Health Telemetry, Worker Queue, Audit Logs, SMTP Test)
			adm.Group(func(superAdmin chi.Router) {
				superAdmin.Use(middleware.RequireRole(domain.RoleSuperAdmin))
				superAdmin.Use(middleware.RequireCSRF(authSvc))

				superAdmin.Get("/jobs", admH.ListJobs)
				superAdmin.Post("/jobs/{id}/retry", admH.RetryJob)
				superAdmin.Post("/jobs/retry-all-failed", admH.RetryAllFailedJobs)

				superAdmin.Get("/audit-logs", admH.ListAuditLogs)
				superAdmin.Post("/notifications/test-email", admH.SendTestEmail)
				superAdmin.Get("/telemetry/overview", admH.TelemetryOverview)
				superAdmin.Patch("/telemetry/settings", admH.UpdateTelemetrySettings)
				superAdmin.Get("/telemetry/logs", admH.ListTelemetryLogs)
				superAdmin.Get("/telemetry/users", admH.ListTelemetryTrackedUsers)
				superAdmin.Get("/telemetry/backups", admH.ListTelemetryBackups)
				superAdmin.Post("/telemetry/backups/run", admH.RunTelemetryBackupNow)
				superAdmin.Get("/telemetry/backups/{id}/download", admH.DownloadTelemetryBackup)
				superAdmin.Post("/face/{userId}/unban", faceH.AdminUnban)
				superAdmin.Get("/face/dev-mode", faceH.AdminGetDevMode)
				superAdmin.Patch("/face/dev-mode", faceH.AdminSetDevMode)
			})
		})
	})

	return r
}
