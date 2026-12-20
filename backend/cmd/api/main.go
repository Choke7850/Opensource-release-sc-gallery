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
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/database"
	"github.com/Choke7850/sc-gallery-oss/internal/http/handler"
	"github.com/Choke7850/sc-gallery-oss/internal/http/router"
	"github.com/Choke7850/sc-gallery-oss/internal/integrations"
	"github.com/Choke7850/sc-gallery-oss/internal/logger"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL config validation failed: %v\n", err)
		os.Exit(1)
	}

	log := logger.New(cfg.LogLevel)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.NewPool(ctx, cfg.DatabaseURL(), 80)
	if err != nil {
		log.Error("failed connecting to postgresql", "error", err.Error())
		os.Exit(1)
	}
	defer pool.Close()

	// Dedicated isolated pool for async activity logs & telemetry writes so analytics never starve live gallery reads
	logPool, err := database.NewPool(ctx, cfg.DatabaseURL(), 12)
	if err != nil {
		log.Warn("dedicated log pool unavailable; falling back to main pool", "error", err.Error())
		logPool = pool
	} else {
		defer logPool.Close()
	}

	if err := database.RunMigrations(ctx, pool, log); err != nil {
		log.Error("failed running database migrations", "error", err.Error())
		os.Exit(1)
	}

	// Repositories
	userRepo := repository.NewUserRepo(pool)
	sessionRepo := repository.NewSessionRepo(pool)
	eventAlbumRepo := repository.NewEventAlbumRepo(pool)
	photoRepo := repository.NewPhotoRepo(pool)
	jobRepo := repository.NewJobRepo(pool)
	takedownRepo := repository.NewTakedownRepo(pool)
	announcementRepo := repository.NewAnnouncementRepo(pool)
	auditRepo := repository.NewAuditRepo(pool)
	notificationRepo := repository.NewNotificationRepo(pool)
	telemetryRepo := repository.NewTelemetryRepo(logPool)
	activityLogRepo := repository.NewActivityLogRepo(logPool)
	zipUploadRepo := repository.NewZIPUploadRepo(pool)
	engagementRepo := repository.NewEngagementRepo(pool)
	issueReportRepo := repository.NewIssueReportRepo(pool)
	extSubRepo := repository.NewExternalSubmissionRepo(pool)

	// Storage & External Integrations
	tieredFS := storage.NewTieredFS(cfg.MediaRoot, cfg.OriginalsRoot)
	googleClient := integrations.NewGoogleOAuthClient(cfg.GoogleClientID, cfg.GoogleClientSecret)
	cfPurger := integrations.NewCloudflarePurger(cfg.CloudflareZoneID, cfg.CloudflarePurgeAPIToken, log)
	webhook := integrations.NewWebhookNotifier(cfg.TakedownWebhookURL, log)
	mailer := integrations.NewSMTPMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUsername, cfg.SMTPPassword, cfg.SMTPFromName, log)

	// Services
	teleSvc := service.NewTelemetryService(cfg, pool, telemetryRepo, tieredFS, log)
	activityLogSvc := service.NewActivityLogService(cfg, activityLogRepo, log)
	teleSvc.SetActivityLogService(activityLogSvc)
	notifSvc := service.NewNotificationService(cfg, mailer, notificationRepo, userRepo, eventAlbumRepo, log)
	authSvc := service.NewAuthService(cfg, userRepo, sessionRepo, auditRepo, googleClient, notifSvc)
	gallerySvc := service.NewGalleryDownloadService(cfg, photoRepo, tieredFS, teleSvc)
	gallerySvc.SetHotCachePool(logPool)
	opsSvc := service.NewUploadTakedownAdminService(
		cfg, photoRepo, eventAlbumRepo, jobRepo, takedownRepo, auditRepo, tieredFS, cfPurger, webhook, notifSvc, log,
	)
	zipSvc := service.NewZIPUploadService(cfg, zipUploadRepo, eventAlbumRepo, auditRepo, opsSvc, tieredFS, log)
	faceRepo := repository.NewFaceRepo(pool)
	faceSvc := service.NewFaceService(faceRepo, os.Getenv("FACE_SERVICE_URL"), cfg.GalleryImgHost, log)
	faceSvc.Start(ctx)
	visionRepo := repository.NewVisionRepo(pool)
	visionSvc := service.NewVisionService(visionRepo, os.Getenv("FACE_SERVICE_URL"), cfg.GalleryImgHost, log)
	visionSvc.Start(ctx)
	gallerySvc.SetVisionService(visionSvc)
	opsSvc.SetAIServices(faceSvc, visionSvc)
	issueReportSvc := service.NewIssueReportService(cfg, issueReportRepo, auditRepo, notifSvc, log)
	extSubSvc := service.NewExternalSubmissionService(cfg, extSubRepo, photoRepo, eventAlbumRepo, auditRepo, tieredFS, os.Getenv("FACE_SERVICE_URL"), log)

	// Periodic cleanup of expired sessions
	go func() {
		ticker := time.NewTicker(6 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if n, err := sessionRepo.PurgeExpired(ctx); err == nil && n > 0 {
					log.Info("purged expired sessions", "count", n)
				}
			}
		}
	}()

	pubH := handler.NewPublicAuthHandler(cfg, pool, authSvc, gallerySvc, opsSvc, teleSvc, eventAlbumRepo, photoRepo, userRepo, announcementRepo, takedownRepo, notificationRepo, engagementRepo)
	admH := handler.NewAdminUploadHandler(cfg, authSvc, opsSvc, gallerySvc, notifSvc, teleSvc, zipSvc, eventAlbumRepo, photoRepo, userRepo, takedownRepo, announcementRepo, jobRepo, auditRepo, notificationRepo)
	faceH := handler.NewFaceHandler(faceSvc)
	reportH := handler.NewIssueReportHandler(authSvc, issueReportSvc)
	visionH := handler.NewVisionHandler(visionSvc)
	extSubH := handler.NewExternalSubmissionHandler(cfg, extSubSvc)
	rewardsRepo := repository.NewRewardsRepo(pool)
	rewardsH := handler.NewRewardsHandler(rewardsRepo)

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.APIPort),
		Handler:           router.New(cfg, log, authSvc, teleSvc, pubH, admH, faceH, reportH, visionH, extSubH, rewardsH),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       180 * time.Second,
		WriteTimeout:      600 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Info("scphoto_api listening", "port", cfg.APIPort, "env", cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Error("http server fatal error", "error", err.Error())
			stop()
		}
	}()

	<-ctx.Done()
	log.Info("shutting down scphoto_api gracefully...")
	shutCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutCtx)
	zipSvc.Shutdown()
	extSubSvc.Shutdown()
	teleSvc.Shutdown()
	activityLogSvc.Shutdown()
	notifSvc.Shutdown()
	log.Info("scphoto_api stopped")
}
