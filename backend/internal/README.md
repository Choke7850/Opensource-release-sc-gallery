# `backend/internal/`

> **Overview:** Private internal Go packages encapsulating domain logic, database access, HTTP layer, integrations, security primitives, and storage management.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`config/`](./config/README.md) | Strict zero-default environment variable parser and validator. Fails fast at startup if any required secret, port, or hostname is missing. |
| [`database/`](./database/README.md) | PostgreSQL connection pool (`pgxpool`) initialization, health checks, and embedded SQL migration runner. |
| [`domain/`](./domain/README.md) | Core domain entities, DTOs, role enums, typed HTTP errors, telemetry structures, activity log models, and AI face search types. |
| [`http/`](./http/README.md) | HTTP response helpers, JSON envelope encoders, and subpackages for handlers, middleware, and Chi routing. |
| [`imaging/`](./imaging/README.md) | Submodule `imaging` |
| [`integrations/`](./integrations/README.md) | External integration adapters: Google OAuth 2.0 client, optional SMTP email mailer, optional webhook notifier, and optional CDN cache purger. |
| [`logger/`](./logger/README.md) | Submodule `logger` |
| [`queue/`](./queue/README.md) | Submodule `queue` |
| [`repository/`](./repository/README.md) | PostgreSQL data access layer (`pgx`) implementing SQL queries, transactions, batch `COPY` inserts for 90-day logs, face vector storage, and gallery faceted search. |
| [`security/`](./security/README.md) | Cryptographic and constant-time security utilities (`SecureEqual`, signed tokens, CSRF validation, sharded relative path traversal protection). |
| [`service/`](./service/README.md) | Core business logic orchestration: authentication, gallery & streaming ZIP downloads, uploads & takedowns, resumable ZIP assembly, notifications & Event Drop Alerts, AI face search & background indexing, telemetry, and 90-day log backups. |
| [`storage/`](./storage/README.md) | Tiered filesystem abstraction managing staging, thumbnails, previews, quarantine, and full-resolution sharded original photo paths safely. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
