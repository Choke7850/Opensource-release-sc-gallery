# `backend/internal/storage/`

> **Overview:** Tiered filesystem abstraction managing staging, thumbnails, previews, quarantine, and full-resolution sharded original photo paths safely.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`magic_bytes.go`](./magic_bytes.go) | Go source (76 lines). Key exported types/functions: `DetectedImage`, `DetectImageMagic`, `DetectReader`. |
| [`magic_bytes_test.go`](./magic_bytes_test.go) | Go source (34 lines). Key exported types/functions: `TestDetectImageMagic`. |
| [`tiered_fs.go`](./tiered_fs.go) | Go source (324 lines). Key exported types/functions: `TieredFS`, `NewTieredFS`, `StagingDir`, `ThumbDir`, `PreviewDir`, `QuarantineDir`, `OriginalsDir`, `ShardedRelPath`, `WriteStaging`, `ResolveStaging` (+10 more). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
