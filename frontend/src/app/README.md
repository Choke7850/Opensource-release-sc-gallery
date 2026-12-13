# `frontend/src/app/`

> **Overview:** Next.js 15 App Router routes, root layout (SEO metadata, JSON-LD, theme/auth/toast providers, floating AI dock, PC right-click menu), `sitemap.ts`, and `robots.ts`.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`admin/`](./admin/README.md) | Role-based Admin Suite layout and dashboard pages (`/admin/*`) for photographers, admins, and super admins. |
| [`api/`](./api/README.md) | Next.js internal route handlers (such as frontend container liveness health check). |
| [`events/`](./events/README.md) | Public Events directory (`/events`) showing active events, photo counts, and Coming Soon events with 1-click Event Drop Alert subscriptions. |
| [`favorites/`](./favorites/README.md) | Authenticated member personal collection (`/favorites`) displaying saved favorites, liked photos, and personal activity history. |
| [`guide/`](./guide/README.md) | Submodule `guide` |
| [`license/`](./license/README.md) | Submodule `license` |
| [`my-reports/`](./my-reports/README.md) | Authenticated member portal (`/my-reports`) for tracking submitted PDPA photo takedown requests and resolution status. |
| [`p/`](./p/README.md) | Dynamic photo detail route namespace (`/p/[shortCode]`). |
| [`privacy/`](./privacy/README.md) | Comprehensive Thai PDPA Privacy Policy page (`/privacy`) detailing event photography, EXIF stripping, AI biometric consent (Section 26), minor protection (Section 20), 90-day security logs, cookies, and takedown procedures. |
| [`report/`](./report/README.md) | Submodule `report` |
| [`wrapped/`](./wrapped/README.md) | Interactive 5-slide personal Year-End Wrapped experience (`/wrapped`) with downloadable 9:16 IG Story summary card. |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`layout.tsx`](./layout.tsx) | TypeScript/JS Module (254 lines). Exports: `metadata`, `viewport`, `RootLayout`. |
| [`page.tsx`](./page.tsx) | TypeScript/JS Module (143 lines). Exports: `dynamic`, `HomePage`. |
| [`robots.ts`](./robots.ts) | TypeScript/JS Module (80 lines). Exports: `robots`. |
| [`sitemap.ts`](./sitemap.ts) | TypeScript/JS Module (59 lines). Exports: `sitemap`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
