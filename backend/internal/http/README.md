# `backend/internal/http/`

> **Overview:** HTTP response helpers, JSON envelope encoders, and subpackages for handlers, middleware, and Chi routing.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`handler/`](./handler/README.md) | HTTP controllers mapping REST requests to business services for public gallery browsing, Google OAuth, engagement, AI face search, resumable ZIP uploads, admin operations, and 90-day telemetry/logs. |
| [`middleware/`](./middleware/README.md) | Chi HTTP middleware stack: Request ID, Real IP extraction, panic recovery, telemetry counters, access logging, CORS, session authentication, RBAC role enforcement, CSRF/Same-Origin checks, rate limiters, and async 90-day activity logging. |
| [`router/`](./router/README.md) | Central Chi router wiring all `/api/v1/*` routes, middleware groups, and distinct per-risk-profile rate limit buckets. |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`response.go`](./response.go) | Go source (91 lines). Key exported types/functions: `PaginationMeta`, `WriteJSON`, `WritePaginatedJSON`, `WriteError`, `DecodeJSON`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
