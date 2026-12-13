# `backend/internal/database/`

> **Overview:** PostgreSQL connection pool (`pgxpool`) initialization, health checks, and embedded SQL migration runner.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`migrator.go`](./migrator.go) | Go source (102 lines). Key exported types/functions: `RunMigrations`. |
| [`postgres.go`](./postgres.go) | Go source (53 lines). Key exported types/functions: `NewPool`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
