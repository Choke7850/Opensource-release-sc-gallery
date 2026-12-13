# `frontend/src/app/admin/`

> **Overview:** Role-based Admin Suite layout and dashboard pages (`/admin/*`) for photographers, admins, and super admins.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`ai/`](./ai/README.md) | Submodule `ai` |
| [`announcements/`](./announcements/README.md) | Admin page for creating, pinning, scheduling, editing, and retiring site-wide announcements. |
| [`audit/`](./audit/README.md) | Super Admin immutable audit log viewer tracking administrative actions and moderation history. |
| [`events/`](./events/README.md) | Admin CRUD management for Events and nested Albums, including Coming Soon event setup for Event Drop Alerts. |
| [`guide/`](./guide/README.md) | Built-in operational handbook and upload workflow guide for photographers and council admins. |
| [`health/`](./health/README.md) | Super Admin Observability Command Center featuring 8-range interactive SVG charts (`1h` to `30d`), live AI Face Engine indexing card, endpoint metrics, real-time User/Admin Activity Tracker, 90-Day Log Explorer with mobile card views, automated backup manager, and traffic congestion controls. |
| [`jobs/`](./jobs/README.md) | Super Admin background media worker job queue monitor with individual and bulk retry actions. |
| [`opensource/`](./opensource/README.md) | Submodule `opensource` |
| [`photos/`](./photos/README.md) | Admin photo catalog browser supporting search, visibility moderation, metadata edits, and soft/hard deletion. |
| [`reports/`](./reports/README.md) | Submodule `reports` |
| [`takedowns/`](./takedowns/README.md) | Admin moderation queue for reviewing, approving, or rejecting PDPA photo takedown requests. |
| [`upload/`](./upload/README.md) | Photographer & Super Admin uploader supporting multi-file drag-and-drop image batches and unlimited resumable chunked `.ZIP` uploads (PC & mobile compatible). |
| [`users/`](./users/README.md) | Admin directory for managing user accounts, RBAC roles, departments, nicknames, and photographer Instagram credits. |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`layout.tsx`](./layout.tsx) | TypeScript/JS Module (26 lines). Exports: `AdminLayout`. |
| [`page.tsx`](./page.tsx) | Next.js Client Component/Module (317 lines). Exports: `AdminDashboardPage`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
