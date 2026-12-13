# `backend/internal/service/`

> **Overview:** Core business logic orchestration: authentication, gallery & streaming ZIP downloads, uploads & takedowns, resumable ZIP assembly, notifications & Event Drop Alerts, AI face search & background indexing, telemetry, and 90-day log backups.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`activity_log_service.go`](./activity_log_service.go) | Go source (569 lines). Key exported types/functions: `ActivityLogService`, `NewActivityLogService`, `Shutdown`, `Enqueue`, `RecordSystemEvent`, `RecordHTTPRequest`, `RecordClientEvent`, `RunBackupNow`, `Repo`, `ParseUserAgentMeta`. |
| [`auth_service.go`](./auth_service.go) | Go source (405 lines). Key exported types/functions: `AuthService`, `NewAuthService`, `ResolveAllowedRedirectURI`, `StartGoogleLogin`, `LoginOutcome`, `CompleteGoogleCallback`, `AuthenticateSession`, `VerifyCSRF`, `Logout`. |
| [`face_service.go`](./face_service.go) | Go source (575 lines). Key exported types/functions: `FaceService`, `NewFaceService`, `Start`, `GetStatus`, `RecordConsent`, `RevokeAndDeleteProfile`, `AdminUnban`, `SearchBySelfie`, `SearchBySavedProfile`. |
| [`gallery_download_service.go`](./gallery_download_service.go) | Go source (380 lines). Key exported types/functions: `GalleryDownloadService`, `NewGalleryDownloadService`, `SetVisionService`, `ToPhotoCard`, `ListPhotos`, `ListTrendingPhotos`, `ListRandomPhotos`, `GetPublicPhotoDetail`, `SingleDownloadPlan`, `PrepareSingleDownload` (+1 more). |
| [`issue_report_service.go`](./issue_report_service.go) | Go source (859 lines). Key exported types/functions: `IssueReportService`, `NewIssueReportService`, `SubmitManualReportInput`, `SubmitAutoReportInput`, `SubmitManual`, `SubmitAuto`, `ListAdmin`, `UpdateAdmin`, `ResolveAttachmentFile`, `VideoUploadInitResponse` (+4 more). |
| [`notification_service.go`](./notification_service.go) | Go source (964 lines). Key exported types/functions: `NotificationService`, `NewNotificationService`, `NotifyLogin`, `NotifyTakedownSubmitted`, `NotifyTakedownResolved`, `NotifyPhotoUploaded`, `NotifyEventCreated`, `NotifyAlbumCreated`, `NotifyAnnouncementCreated`, `NotifyIssueReportSubmitted` (+3 more). |
| [`telemetry_service.go`](./telemetry_service.go) | Go source (1139 lines). Key exported types/functions: `TelemetryService`, `NewTelemetryService`, `Shutdown`, `SetActivityLogService`, `ActivityLogs`, `VisitorKey`, `TrackRequestBegin`, `RecordSingleDownload`, `BeginZIPStream`, `GetPublicTrafficStatus` (+4 more). |
| [`upload_takedown_admin_service.go`](./upload_takedown_admin_service.go) | Go source (537 lines). Key exported types/functions: `UploadTakedownAdminService`, `NewUploadTakedownAdminService`, `UploadResult`, `ReceivePhotoUpload`, `SubmitTakedown`, `TakedownApprovalResult`, `ApproveTakedown`, `RejectTakedown`, `ChangePhotoVisibility`, `DashboardStats` (+6 more). |
| [`vision_service.go`](./vision_service.go) | Go source (515 lines). Key exported types/functions: `VisionService`, `NewVisionService`, `Start`, `TriggerScanNow`, `SemanticSearchPhotoIDs`, `GetPublicStatus`, `GetAdminOverview`, `ListAdminPhotos`, `UpdateAdminPhotoContext`, `RescanPhotoNow` (+1 more). |
| [`worker_pipeline.go`](./worker_pipeline.go) | Go source (188 lines). Key exported types/functions: `WorkerPipeline`, `NewWorkerPipeline`, `ProcessJob`. |
| [`zip_upload_service.go`](./zip_upload_service.go) | Go source (607 lines). Key exported types/functions: `ZIPUploadService`, `NewZIPUploadService`, `Shutdown`, `InitZIPRequest`, `InitZIPResponse`, `InitSession`, `UploadChunk`, `CompleteSession`, `GetSession`, `ListSessions` (+1 more). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
