# `backend/internal/config/`

> **Overview:** Strict zero-default environment variable parser and validator. Fails fast at startup if any required secret, port, or hostname is missing.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`config.go`](./config.go) | Go source (278 lines). Key exported types/functions: `Config`, `Load`, `DatabaseURL`, `ImgBaseURL`. |
| [`config_test.go`](./config_test.go) | Go source (32 lines). Key exported types/functions: `TestForbiddenPortsRejected`. |
| [`validator.go`](./validator.go) | Go source (87 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
