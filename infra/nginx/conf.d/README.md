# `infra/nginx/conf.d/`

> **Overview:** Virtual host routing templates separating public gallery traffic, admin panel traffic, internal media CDN delivery, and default-deny fallback for unknown hosts.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`00-default-deny.conf`](./00-default-deny.conf) | Configuration file (32 lines). Key directives/routes: `_`, `= /_nginx_healthz`, `/`. |
| [`10-gallery.conf`](./10-gallery.conf) | Configuration file (174 lines). Key directives/routes: `gallery.example.org localhost`, `^~ /_internal_originals/`, `^~ /api/v1/auth/`, `= /api/v1/downloads/zip`, `^~ /api/v1/reports/video/`, `= /api/v1/reports`, `^~ /api/v1/admin/`, `^~ /api/v1/uploads/`. |
| [`20-gallery-admin.conf`](./20-gallery-admin.conf) | Configuration file (113 lines). Key directives/routes: `admin.example.org`, `= /robots.txt`, `^~ /_internal_originals/`, `^~ /api/v1/uploads/`, `^~ /api/v1/auth/`, `^~ /api/v1/`, `^~ /_next/static/`, `/`. |
| [`30-img-cdn.conf`](./30-img-cdn.conf) | Configuration file (77 lines). Key directives/routes: `img.example.org`, `= /robots.txt`, `~ "^/thumb/([a-f0-9]`, `~ "^/preview/([a-f0-9]`, `/`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
