# `backend/cmd/worker/`

> **Overview:** Asynchronous image processing worker (`scphoto-worker`). Polls `image_jobs` using `FOR UPDATE SKIP LOCKED`, converts originals to WebP thumbnails/previews, computes BlurHash, strips EXIF/GPS metadata, and exposes an internal health endpoint.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`main.go`](./main.go) | Go source (213 lines). Key exported types/functions: `Snapshot`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
