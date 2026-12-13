# `frontend/src/components/`

> **Overview:** Modular React components organized by feature domain (admin, face, filters, gallery, layout, lightbox, takedown, ui).

## Subdirectories

| Directory | Role |
| :--- | :--- |
| [`admin/`](./admin/README.md) | Admin-specific components: interactive multi-series SVG telemetry charts (`telemetry-charts.tsx`) and the mobile/desktop resumable 32 MB chunked `.ZIP` uploader (`zip-resumable-uploader.tsx`). |
| [`face/`](./face/README.md) | AI Face Search UI components: the freely draggable spring-animated floating AI trigger (`ai-face-dock.tsx`) and the PDPA-gated selfie upload / saved-profile search modal (`face-search-modal.tsx`). |
| [`filters/`](./filters/README.md) | Gallery filter UI: decluttered album/sort/date pill bar (`album-pill-bar.tsx`), active filter chips, and the secondary filter drawer (`filter-panel.tsx`). |
| [`gallery/`](./gallery/README.md) | Core public gallery views: main controller (`gallery-client.tsx`), virtualized justified masonry grid, photo cards with `data-photo-*` hooks, trending strip, multi-select ZIP dock, display settings sheet, and end-of-gallery continuation picker. |
| [`layout/`](./layout/README.md) | Application shell & chrome components: public header with Profile AI/Settings menu, announcement banner, traffic alert banner, footer/software info modal, back-to-gallery state-restoring link, client movement beacon tracker, in-app browser guard, and smart PC right-click context menu. |
| [`lightbox/`](./lightbox/README.md) | Full-screen image viewer (`lightbox-viewer.tsx`) with 3-slide mobile swipe carousel, pinch/double-tap focal zoom, keyboard navigation, and client-side 9:16 IG Story card + QR code generator (`story-share-sheet.tsx`). |
| [`takedown/`](./takedown/README.md) | PDPA photo takedown submission modal (`takedown-modal.tsx`) for reporting photos requiring removal. |
| [`ui/`](./ui/README.md) | Shared UI primitives: toast notifications, theme toggle, notification bell drawer, motion provider, and user display preferences modal (`ui-settings-modal.tsx`). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
