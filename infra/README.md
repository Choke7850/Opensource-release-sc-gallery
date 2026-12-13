# `infra/`

> **Overview:** Infrastructure-as-code templates for container builds, Nginx reverse proxy routing, PostgreSQL tuning, and operational maintenance scripts.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`docker/`](./docker/README.md) | Multi-stage, non-root Dockerfiles for `api`, `worker`, `face`, `web`, and `nginx` services. |
| [`nginx/`](./nginx/README.md) | Sanitized Nginx reverse proxy master config (`nginx.conf`), virtual hosts (`conf.d/`), and security/proxy snippets (`snippets/`). |
| [`postgres/`](./postgres/README.md) | PostgreSQL 16 server configuration template (`postgresql.conf`) and database initialization scripts (`init/`). |
| [`scripts/`](./scripts/README.md) | Sanitized operational PowerShell scripts for database backup/restore, storage directory initialization, and automated security rule verification (`check-security-rules.ps1`). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
