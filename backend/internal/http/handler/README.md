# `backend/internal/http/handler/`

> **Overview:** HTTP controllers mapping REST requests to business services for public gallery browsing, Google OAuth, engagement, AI face search, resumable ZIP uploads, admin operations, and 90-day telemetry/logs.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`admin_upload_handler.go`](./admin_upload_handler.go) | Go source (1324 lines). Key exported types/functions: `AdminUploadHandler`, `NewAdminUploadHandler`, `UploadPhoto`, `UploadStatus`, `ListMyPhotos`, `DashboardStats`, `ListAllEvents`, `CreateEvent`, `UpdateEvent`, `DeleteEvent` (+42 more). |
| [`face_handler.go`](./face_handler.go) | Go source (186 lines). Key exported types/functions: `FaceHandler`, `NewFaceHandler`, `Status`, `AcceptConsent`, `SearchBySelfie`, `MyPhotos`, `DeleteProfile`, `AdminUnban`. |
| [`issue_report_handler.go`](./issue_report_handler.go) | Go source (311 lines). Key exported types/functions: `IssueReportHandler`, `NewIssueReportHandler`, `SubmitManual`, `SubmitAuto`, `ListAdmin`, `UpdateAdmin`, `ServeAttachment`, `InitVideoUpload`, `UploadVideoChunk`, `CompleteVideoUpload`. |
| [`public_auth_handler.go`](./public_auth_handler.go) | Go source (1044 lines). Key exported types/functions: `PublicAuthHandler`, `NewPublicAuthHandler`, `Health`, `PublicConfig`, `PublicTrafficStatus`, `GoogleLogin`, `GoogleCallback`, `Me`, `SessionStatus`, `Logout` (+28 more). |
| [`vision_handler.go`](./vision_handler.go) | Go source (135 lines). Key exported types/functions: `VisionHandler`, `NewVisionHandler`, `PublicStatus`, `AdminOverview`, `AdminListPhotos`, `AdminUpdatePhotoContext`, `AdminRescanPhoto`, `AdminRescanMissing`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
