# `frontend/src/`

> **Overview:** Frontend application source tree containing Next.js App Router pages, reusable UI components, React hooks, API/storage libraries, styling, and TypeScript API types.

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`app/`](./app/README.md) | Next.js 15 App Router routes, root layout (SEO metadata, JSON-LD, theme/auth/toast providers, floating AI dock, PC right-click menu), `sitemap.ts`, and `robots.ts`. |
| [`components/`](./components/README.md) | Modular React components organized by feature domain (admin, face, filters, gallery, layout, lightbox, takedown, ui). |
| [`hooks/`](./hooks/README.md) | Custom React hooks managing authentication state, photo likes/favorites engagement, event drop alerts, and background upload manager queues. |
| [`lib/`](./lib/README.md) | Pure TypeScript utilities: API client with CSRF handling, URL filter serialization, gallery session scroll cache, user UI preferences store, client telemetry beacon, Thai date formatting, BlurHash decoding, zero-dependency QR code matrix generator, and app metadata. |
| [`styles/`](./styles/README.md) | Global Tailwind CSS stylesheet and design system tokens (light/dark CSS variables, typography, glassmorphism surfaces). |
| [`types/`](./types/README.md) | Shared TypeScript interfaces matching Go backend API responses (`api.ts`). |

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`middleware.ts`](./middleware.ts) | TypeScript/JS Module (49 lines). Exports: `middleware`, `config`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
