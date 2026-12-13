# `infra/nginx/`

> **Overview:** Sanitized Nginx reverse proxy master config (`nginx.conf`), virtual hosts (`conf.d/`), and security/proxy snippets (`snippets/`).

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`conf.d/`](./conf.d/README.md) | Virtual host routing templates separating public gallery traffic, admin panel traffic, internal media CDN delivery, and default-deny fallback for unknown hosts. |
| [`snippets/`](./snippets/README.md) | Reusable Nginx configuration snippets: strict security headers, AI scraper bot blocking, reverse proxy headers, and optional CDN Real-IP trust rules. |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`nginx.conf`](./nginx.conf) | Configuration file (106 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
