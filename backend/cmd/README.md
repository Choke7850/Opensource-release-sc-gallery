# `backend/cmd/`

> **Overview:** Executable entry points (main packages) for the backend binaries: REST API server, database migration runner, and media processing worker.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`api/`](./api/README.md) | Main entry point for the HTTP REST API server (`scphoto-api`). Initializes configuration, PostgreSQL pool, auto-migrations, repositories, services, background AI face indexer, periodic cleanup tasks, and graceful shutdown. |
| [`migrate/`](./migrate/README.md) | Standalone database migration CLI runner (`scphoto-migrate`) for applying embedded SQL migrations cleanly. |
| [`worker/`](./worker/README.md) | Asynchronous image processing worker (`scphoto-worker`). Polls `image_jobs` using `FOR UPDATE SKIP LOCKED`, converts originals to WebP thumbnails/previews, computes BlurHash, strips EXIF/GPS metadata, and exposes an internal health endpoint. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
