# `backend/internal/domain/`

> **Overview:** Core domain entities, DTOs, role enums, typed HTTP errors, telemetry structures, activity log models, and AI face search types.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`activity_log.go`](./activity_log.go) | Go source (158 lines). Key exported types/functions: `SystemActivityLog`, `ActivityLogFilter`, `TrackedUserSummary`, `EndpointMetric`, `BreakdownItem`, `StatusCodeBreakdown`, `LogBackupRun`, `LogRetentionSummary`, `RangeAnalytics`. |
| [`errors.go`](./errors.go) | Go source (60 lines). Key exported types/functions: `AppError`, `Error`, `NewError`, `AsAppError`. |
| [`face.go`](./face.go) | Go source (112 lines). Key exported types/functions: `PhotoFaceRecord`, `UserFaceConsent`, `UserFaceSecurity`, `FaceServiceStatus`, `FaceSearchMatch`, `FaceSearchResponse`. |
| [`issue_report.go`](./issue_report.go) | Go source (100 lines). Key exported types/functions: `IssueReportAttachment`, `IssueReport`, `IssueReportSummaryStats`, `IssueReportAdminList`. |
| [`models.go`](./models.go) | Go source (429 lines). Key exported types/functions: `Rank`, `Valid`, `User`, `SchoolStudent`, `Session`, `EventSummary`, `AlbumSummary`, `EventDetail`, `RefBrief`, `PhotographerBrief` (+16 more). |
| [`pagination.go`](./pagination.go) | Go source (59 lines). Key exported types/functions: `Cursor`, `EncodeCursor`, `DecodeCursor`. |
| [`telemetry.go`](./telemetry.go) | Go source (217 lines). Key exported types/functions: `CongestionSettings`, `DefaultCongestionSettings`, `PublicTrafficStatus`, `WorkerTelemetry`, `SystemLiveMetrics`, `TrafficBucket`, `TrafficSummaryTotals`, `HealthSamplePoint`, `TopDownloadedPhoto`, `AdminTelemetryOverview`. |
| [`vision.go`](./vision.go) | Go source (94 lines). Key exported types/functions: `VisionTag`, `VisionCategoryCount`, `PhotoVisionRecord`, `PublicVisionStatus`, `AdminVisionOverview`, `AdminVisionPhotoItem`, `AdminVisionPhotoList`. |
| [`zip_upload.go`](./zip_upload.go) | Go source (58 lines). Key exported types/functions: `ZIPUploadSession`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
