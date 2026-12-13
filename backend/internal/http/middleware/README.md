# `backend/internal/http/middleware/`

> **Overview:** Chi HTTP middleware stack: Request ID, Real IP extraction, panic recovery, telemetry counters, access logging, CORS, session authentication, RBAC role enforcement, CSRF/Same-Origin checks, rate limiters, and async 90-day activity logging.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`middleware.go`](./middleware.go) | Go source (407 lines). Key exported types/functions: `GetRequestID`, `GetClientIP`, `GetSession`, `GetUser`, `RequestID`, `RealIP`, `WriteHeader`, `Write`, `AccessLog`, `Telemetry` (+11 more). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
