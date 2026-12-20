# `backend/`

> **Overview:** Go 1.23 backend workspace containing the REST API server, asynchronous media worker, database migrations, domain models, repositories, services, HTTP middleware/handlers, and security utilities.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`cmd/`](./cmd/README.md) | Executable entry points (main packages) for the backend binaries: REST API server, database migration runner, and media processing worker. |
| [`internal/`](./internal/README.md) | Private internal Go packages encapsulating domain logic, database access, HTTP layer, integrations, security primitives, and storage management. |
| [`migrations/`](./migrations/README.md) | Ordered, embedded SQL schema migrations (`000001` through `000031`) automatically applied on startup, covering users, sessions, one-time OAuth states, events, albums, photos, single-copy per-album dedup, SSD hot cache, jobs, takedowns, guest-trackable issue reports & persistent video sessions, announcements, notifications, likes/favorites, event drop alerts, 90-day activity logs, external submissions, 300+ Vision AI taxonomy, 3-angle AI face profiles, Rewards / For-You affinity tables, and exact `pg_trgm` GIN search indexes. |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`go.mod`](./go.mod) | Project dependency/build manifest (22 lines). |
| [`go.sum`](./go.sum) | Project dependency/build manifest (41 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
