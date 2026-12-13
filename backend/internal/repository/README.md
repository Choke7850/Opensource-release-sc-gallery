# `backend/internal/repository/`

> **Overview:** PostgreSQL data access layer (`pgx`) implementing SQL queries, transactions, batch `COPY` inserts for 90-day logs, face vector storage, and gallery faceted search.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`activity_log_repo.go`](./activity_log_repo.go) | Go source (517 lines). Key exported types/functions: `ActivityLogRepo`, `NewActivityLogRepo`, `BatchInsert`, `QueryLogs`, `ListTrackedUsers`, `ComputeRangeAnalytics`, `ComputeRetentionSummary`, `InsertBackupRun`, `ListBackupRuns`, `FindBackupRunByID` (+3 more). |
| [`engagement_repo.go`](./engagement_repo.go) | Go source (825 lines). Key exported types/functions: `EngagementRepo`, `NewEngagementRepo`, `ToggleLikeResult`, `ToggleFavoriteResult`, `EngagementMine`, `PhotoEngagementCounts`, `UserActivitySummary`, `UserActivityItem`, `UserActivityFeed`, `ClientErrorReportInput` (+15 more). |
| [`event_album_repo.go`](./event_album_repo.go) | Go source (510 lines). Key exported types/functions: `EventAlbumRepo`, `NewEventAlbumRepo`, `PhotoCleanupRef`, `ListEvents`, `FindEventBySlug`, `ListAlbumsByEvent`, `CreateEvent`, `UpdateEvent`, `ListPhotoRefsByEvent`, `ListPhotoRefsByAlbum` (+12 more). |
| [`face_repo.go`](./face_repo.go) | Go source (518 lines). Key exported types/functions: `FaceRepo`, `NewFaceRepo`, `EncodeEmbedding`, `DecodeEmbedding`, `UnindexedPhoto`, `ListUnindexedPhotos`, `SavePhotoFaces`, `LoadAllActiveFaces`, `GetIndexingStats`, `GetActiveConsent` (+11 more). |
| [`issue_report_repo.go`](./issue_report_repo.go) | Go source (351 lines). Key exported types/functions: `IssueReportRepo`, `NewIssueReportRepo`, `CreateIssueReportInput`, `CreateAttachmentInput`, `Create`, `IncrementRecentAutoByFingerprint`, `GetStats`, `ListAdmin`, `UpdateAdminStatus`, `FindAttachment`. |
| [`job_repo.go`](./job_repo.go) | Go source (258 lines). Key exported types/functions: `JobRepo`, `NewJobRepo`, `ClaimNext`, `Heartbeat`, `MarkRetryOrFailed`, `RecoverStuckJobs`, `Counts`, `List`, `RetryJob`, `RetryAllFailed`. |
| [`notification_repo.go`](./notification_repo.go) | Go source (153 lines). Key exported types/functions: `NotificationRepo`, `NewNotificationRepo`, `CreateNotificationInput`, `Create`, `ListForFeed`, `MarkRead`, `MarkAllRead`. |
| [`photo_repo.go`](./photo_repo.go) | Go source (897 lines). Key exported types/functions: `PhotoRepo`, `NewPhotoRepo`, `PendingUploadInput`, `CreatePendingWithJob`, `ProcessedPhotoUpdate`, `ExistsByFileHash`, `MarkReadyWithJobDone`, `MarkDuplicateDeleted`, `ListByFilter`, `ListTrending` (+14 more). |
| [`session_repo.go`](./session_repo.go) | Go source (98 lines). Key exported types/functions: `SessionRepo`, `NewSessionRepo`, `Create`, `FindActiveWithUser`, `Revoke`, `PurgeExpired`. |
| [`takedown_announcement_audit_repo.go`](./takedown_announcement_audit_repo.go) | Go source (352 lines). Key exported types/functions: `TakedownRepo`, `NewTakedownRepo`, `Create`, `FindByID`, `ListByReporter`, `ListAdmin`, `ApproveAndHidePhoto`, `Reject`, `CountOpen`, `AnnouncementRepo` (+9 more). |
| [`telemetry_repo.go`](./telemetry_repo.go) | Go source (494 lines). Key exported types/functions: `TelemetryRepo`, `NewTelemetryRepo`, `HourlyStatDelta`, `UpsertHourlyDelta`, `InsertHealthSample`, `PruneOldHealthSamples`, `ListHourlyStats`, `ListDailyStats`, `ListRecentHealthSamples`, `ListBucketedHealthSamples` (+5 more). |
| [`user_repo.go`](./user_repo.go) | Go source (446 lines). Key exported types/functions: `UserRepo`, `NewUserRepo`, `FindByEmail`, `FindByID`, `FindHighestRoleByStudentID`, `FindSchoolStudent`, `UserProfileInput`, `UpsertGoogleUser`, `CreateInvited`, `UserAdminPatch` (+7 more). |
| [`vision_repo.go`](./vision_repo.go) | Go source (376 lines). Key exported types/functions: `VisionRepo`, `NewVisionRepo`, `UnindexedVisionPhoto`, `CachedVisionVector`, `FindUnindexedPhotos`, `FindPreviewPathByPhotoID`, `UpsertIndexed`, `MarkFailed`, `UpdateManualContext`, `DeleteIndexForPhoto` (+4 more). |
| [`zip_upload_repo.go`](./zip_upload_repo.go) | Go source (253 lines). Key exported types/functions: `ZIPUploadRepo`, `NewZIPUploadRepo`, `Create`, `FindByID`, `FindActiveByFingerprint`, `ListByUser`, `RecordChunkUploaded`, `UpdateProgress`, `ListStaleUploading`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
