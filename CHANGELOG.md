# Changelog

All notable versions, features, UX improvements, security updates, and fixes for **SC Gallery** are documented in this file.

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## [v2.7.1] — 2026-12-14
### Added & Improved
- **Pre-Upload Photo Staging Preview & Review Studio (`/admin/upload`)**:
  - Added `UploadStagingPreview` (`frontend/src/components/admin/upload-staging-preview.tsx`) so photographers and admins can visually inspect selected photos in a responsive thumbnail grid before confirming upload instead of sending immediately on selection.
  - Supports full-size pre-upload lightbox inspection (`ArrowLeft`/`ArrowRight`, `Delete` to remove, `Esc` to close), 1-click single removal, multi-select bulk removal, 1-click Undo restoration, adding extra files via button or drag-and-drop with duplicate skipping, client-side size (`95 MB`) & format (`JPEG/PNG/HEIC`) pre-validation, quota feedback, pagination for large batches, and a sticky confirmation summary bar.
### Fixed
- **Back-to-Gallery Button Stuck on `/favorites` (and `/events`, `/wrapped`, `/p/[shortCode]`)**:
  - Fixed a Next.js App Router unmount timing bug in `GalleryClient` where the cleanup effect persisted the newly navigated pathname (e.g., `/favorites`) into `sessionStorage` (`scphoto_gallery_last_url_v1`), causing `BackToGalleryLink` to link back to `/favorites` itself.
  - Added strict `isValidGalleryURL` (`/` or `/?...`) validation across `gallery-client.tsx`, `gallery-session-cache.ts` (auto-clearing corrupted cached values), and `back-to-gallery-link.tsx`.

---

## [v2.7.0] — 2026-12-13
### Added & Improved
- **Local Multilingual Vision AI (`google/siglip-base-patch16-256-multilingual`) — Auto-Categorization & Hybrid Thai/English Search (`000021_create_photo_vision_ai.up.sql`)**:
  - Extended the local GPU AI microservice (`face-service/app.py`) with Multilingual SigLIP Vision AI (`fp16` CUDA with CPU fallback), a curated 43-tag / 10-category school-life zero-shot taxonomy, and automatic visual lighting/tone detection (`/vision/health`, `/vision/analyze-path`, `/vision/embed-text`, `/vision/taxonomy`).
  - Added `VisionService` background auto-indexer that analyzes newly uploaded photos automatically and incrementally backfills existing photos into `photo_vision_index` (768-dim L2-normalized embeddings + Thai context tags + scene summary).
  - Upgraded public gallery search (`GalleryDownloadService.ListPhotos`) into **Hybrid AI Semantic + Keyword Search** supporting natural Thai and English queries (e.g., running race, stage singing, red shirts, group friends) plus an **AI Context Category** filter inside `FilterPanel`.
  - Added Admin Vision AI Portal (`/admin/ai`) and a live Vision AI status card on `/admin/health` so admins can track indexing progress, browse auto-tagged photos, manually refine tags/categories, and trigger immediate rescans.
- **Chunked Video Uploads for Issue Reports (Max 300 MB / 7 Minutes)**:
  - Added authenticated 16 MB chunked video upload endpoints (`POST /api/v1/reports/video/init`, `PUT /api/v1/reports/video/{sessionId}/chunks/{index}`, `POST /api/v1/reports/video/{sessionId}/complete`) with client-side duration verification (`<= 420s`), server-side magic-byte verification, and live upload progress bar in `/report`.
- **Separated Public vs. Admin Online Visitor Counts**:
  - Split `active_public_visitors` and `active_admin_visitors` in `TelemetryService` and `/admin/health` so admin portal traffic never inflates public active visitor counts or triggers public congestion alerts.
### Fixed
- **Duplicate Sidebar on `/admin/reports`**: Removed redundant `<AdminShell>` wrapper in `frontend/src/app/admin/reports/page.tsx` since `frontend/src/app/admin/layout.tsx` already provides it.

---

## [v2.6.0] — 2026-12-13
### Added & Improved
- **Public Issue Reporting Center (`/report`) & Urgent Reports (`000020_create_issue_reports.up.sql`)**:
  - Dedicated public reporting portal supporting **Normal** and **Urgent (รายงานด่วน)** modes (urgent reports trigger instant admin bell + email alerts).
  - Flexible authentication policy: **text-only general/urgent reports require NO login**, while **image (up to 5 photos, max 10 MB each) and video (up to 1 clip, max 50 MB) attachments require login + CSRF verification** plus magic-byte validation.
  - Added dedicated attachment explanation input (`attachment_note`) and navigation touchpoints in the Header Profile menu, Desktop & Mobile Footer, PC Right-Click Context Menu, and `sitemap.xml`.
- **Admin Issue Reports Portal (`/admin/reports`)**:
  - Added Admin sidebar navigation item (`รายงานปัญหา`) and full management dashboard with summary counters, status/source/urgency/search filters, inline image viewer, HTML5 `<video controls>` player backed by private authenticated Range-supporting streams (`GET /api/v1/admin/reports/{id}/attachments/{attId}`), expandable stack traces, and status/admin-note updates that notify logged-in reporters.
- **Continuous Automatic Error Detection & Auto-Report (`AutoErrorReporter`)**:
  - Monitors uncaught `error`, `unhandledrejection`, and backend `5xx` API responses globally, deduplicates identical error fingerprints (client session throttle + 60-minute server occurrence counter), automatically files `AUTO-XXXXXX` reports to `POST /api/v1/reports/auto`, notifies admins, and informs the user via a non-intrusive toast.
- **Dual-Layer Profanity, Spam, Gibberish & Code/Script Filter**:
  - Enforced identical 7-rule filtering across **Layer 1 Frontend (`frontend/src/lib/content-filter.ts`)** and **Layer 2 Backend Go (`backend/internal/security/content_filter.go`)** covering minimum length, pure/dominant numbers, repeated symbols, consecutive repeated characters, multi-language code/script syntax (HTML, PHP, ASP/JSP, JS/TS, Python, C/C++, C#, Java, SQL, CSS, Shell), English/Thai keyboard mashing, and Thai/English profanity + obfuscated regex patterns on both `/report` and PDPA takedown requests.

---

## [v2.5.0] — 2026-12-13
### Added & Improved
- **AI Face-Lock Security, Update Quotas & Auto-Ban (`000019_face_security_and_limits.up.sql`)**:
  - Enforced strict **1 Account = 1 Owner Face (Face-Lock)** using an account anchor embedding (`user_face_security`).
  - Added strict face-update quotas: maximum **1 face change per 7 days** and **2 face changes per 30 days** (`user_face_change_logs`), preserved even across PDPA biometric deletion to prevent cooldown bypass.
  - Added anti-stalking identity verification comparing uploaded face updates against the account's anchor face: mismatches increment a strike counter and **permanently ban AI access at 4 strikes** (with Super Admin unban API `POST /api/v1/admin/face/{userId}/unban`).
  - Bumped consent policy to **`2026-12-v2`**, forcing existing consented users to review and accept the updated security & PDPA terms (`/privacy`).
- **Interactive Animated User Manual (`/guide`)**:
  - Added a comprehensive user manual page with live Framer Motion demonstrations for **Mobile Touch Gestures** and **PC Keyboard/Mouse Shortcuts**, plus step-by-step instructions for every feature.
  - Added direct `/guide` links in the footer, profile dropdown, PC right-click context menu, and `sitemap.xml`.
- **IG Story Card Studio (v2.4.0–v2.4.1)**:
  - Expanded story templates from 3 to **10 curated styles** (Liquid Glass, Minimal Light, Editorial Dark, Polaroid, 35mm Film Strip, Pastel Pink, Pastel Sky, Golden Sunset, Cyber Neon, and Custom Color Mode).
  - Added **20 draggable, resizable, rotatable stickers & emoji stamps**, custom caption input, corner radius / white border toggles, and `z-[90]` overlay stacking above `LightboxViewer`.

---

## [v2.3.5] — 2026-12-13
### Fixed
- **Duplicate Toast Notification Bug**: Fixed an issue where new announcement/upload toast notifications appeared twice simultaneously when both Desktop and Mobile `NotificationBell` components were mounted in the responsive DOM. Added module-level `GLOBAL_TOASTED_NOTIF_IDS` deduplication in `notification-bell.tsx` and 4-second content deduplication in `toast-provider.tsx`.
### Added
- **Dedicated Public `/license` & Admin `/admin/opensource` Pages**: Added full Open-Source & PolyForm Noncommercial License 1.0.0 pages, GitHub touchpoints in footer/profile/right-click menus, and an Admin Overview Open-Source card pointing directly to the repository's `LICENSE` file.

---

## [v2.3.3] — 2026-12-13 (Public Source-Available Release)
### Added
- **Comprehensive SEO & Structured Data**: Added rich multilingual metadata, OpenGraph/Twitter Card definitions, canonical URL configuration, and `JSON-LD` (`WebSite`, `Organization`, `SearchAction`) schema in `frontend/src/app/layout.tsx`.
- **Sanitized Source-Available Release Package**: Complete sanitization of all environment/host identifiers, embedded PolyForm Noncommercial 1.0.0 license headers in every source file, folder-level `README.md` documentation across the entire codebase, plus `ARCHITECTURE.md`, `SECURITY.md`, `CHANGELOG.md`, and `RELEASE_NOTES.md`.

---

## [v2.3.2] — 2026-12-13
### Fixed & Improved
- **Dedicated Total Requests Chart on `/admin/health`**: Split `Total Requests` into its own standalone SVG area chart so high-volume request counts no longer flatten lower-scale series (`Gallery Views`, `Peak Concurrent Visitors`, and `HTTP 4xx/5xx Errors`).

---

## [v2.3.1] — 2026-12-13
### Added & Improved
- **Freely Draggable Spring-Animated AI Dock**: Removed side mini-buttons from the floating AI pill and upgraded it with Pointer Events free-dragging across both PC and mobile, bouncy spring edge-snap to the nearest left/right screen edge, and persistent position storage.
- **Decluttered Top Gallery Filter Strip**: Limited the top album strip to 3 primary albums plus a collapsible **"More Albums (+N)"** toggle and consolidated multiple raw date pills into a single compact date dropdown selector.

---

## [v2.3.0] — 2026-12-13
### Added
- **User UI Preferences & Settings Modal**: Added `ui-preferences.ts` and `ui-settings-modal.tsx` allowing users to show/hide the floating AI button, select corner anchor presets, adjust button size (`sm / md / lg`), and scale the entire website's font size (`92% / 100% / 110%`).
- **Profile Menu AI & Settings Entry Points**: Added direct **"AI Face Search"** and **"Display & Floating Controls Settings"** buttons inside the account dropdown menu.
- **Smart PC Right-Click Context Menu**: Added `pc-context-menu.tsx` providing context-aware actions when right-clicking photo cards (Original Download, Open Full Photo, Copy Link) and global quick navigation anywhere on desktop screens.
- **Live AI Face Engine Status Card on `/admin/health`**: Added real-time monitoring of AI model readiness, execution provider (CUDA/CPU), indexed vs. total photos, total detected faces, average faces per photo, remaining queue, and progress bar.

---

## [v2.2.1] — 2026-12-13
### Fixed & Improved
- **Mobile Card Views for `/admin/health`**: Added native responsive mobile cards for the **User & Admin Activity Tracker** and **90-Day Log Explorer** so mobile administrators can trace logs and inspect JSON payloads without horizontal table clipping.
- **Elevated Floating AI Dock Positioning**: Adjusted default vertical clearance so the floating AI button never overlaps the mobile floating gallery toolbar or desktop footer controls.

---

## [v2.2.0] — 2026-12-13
### Added
- **AI Face Search Microservice (`face-service`)**: Built internal Python FastAPI service powered by InsightFace (`buffalo_l`: SCRFD + ArcFace) with optional CUDA GPU acceleration and automatic CPU fallback.
- **Database Schema & Background Face Indexer (`000018_create_ai_face_search.up.sql`)**: Added `photo_faces`, `user_face_consents`, and `user_face_profiles` tables plus an asynchronous Go indexer and in-memory L2-normalized cosine similarity search engine.
- **Strict PDPA Biometric & Age 13+ Consent Flow**: Implemented explicit 2-checkbox consent verification (Age 13+ & guardian acknowledgment + Biometric Section 26 consent), RAM-only selfie processing, One-Time vs. Saved Profile modes, and 1-click consent revocation and profile deletion.
- **Upgraded PDPA Privacy Policy (`/privacy`)**: Comprehensive privacy policy covering photography, organizational login, AI biometric data, minor protection, 90-day security logs, cookies, and takedown rights.
- **Mobile `.ZIP` Uploader Compatibility**: Improved `<input type="file">` with `sr-only`, native `<label htmlFor>` trigger button, and mobile-compatible MIME types so `.zip` archives can be selected cleanly on iOS and Android devices.

---

## [v2.1.0] — 2026-12-13
### Added
- **Gallery Scroll & State Persistence**: Session/memory caching (`gallery-session-cache.ts`) preserving loaded photos, active filters, and exact scroll position across navigation and tab switches.
- **End-of-Gallery Continuation Picker**: Interactive panel at the end of a gallery feed allowing users to append photos from another event inline or jump directly to another event / Shuffle mode.
- **90-Day Comprehensive Activity Logging & Automated Backups (`000017_comprehensive_90day_logs.up.sql`)**: Async 4096-buffered `pgx.CopyFrom` batch logger recording every HTTP request, user/admin action, error, and client movement beacon (`page_view`, `photo_view`, `story_card_export`) with automated 6-hour `.jsonl.gz` + SHA-256 backups and strict 90-day post-backup pruning.
- **8-Range `/admin/health` Observability Command Center**: Interactive multi-series SVG charts across `1h`, `4h`, `12h`, `24h`, `3d`, `7d`, `14d`, and `30d`, endpoint latency/error tables, device/browser/OS analytics, real-time User/Admin Activity Tracker, and searchable 90-Day Log Explorer.

---

## [v2.0.0] — 2026-12-13
### Added
- **Year-End Wrapped (`/wrapped`)**: Personal 5-slide interactive recap for authenticated organizational accounts with 9:16 downloadable summary card.
- **Throwback / Shuffle Mode (`GET /api/v1/photos/random`)**: Endless random photo browsing across all events.
- **Event Drop Alerts (`000016`)**: Coming Soon event cards with **"Notify Me When Photos Drop"** subscriptions and automatic bell + email dispatch when photographers publish photos.
### Fixed
- **Desktop Notification Bell Header**: Adjusted header alignment so badges and actions sit cleanly on a single row on PC screens.

---

## [v1.9.0] — 2026-12-13
### Added
- **Trending & Most Liked Modes**: Trending strip and popularity sorting across gallery feeds.
- **9:16 IG Story Share Card**: Client-side canvas generator with zero-dependency QR code and Instagram icon trigger.
- **Native-Feel Mobile Lightbox**: Continuous 3-slide swipe carousel with pinch-to-zoom and double-tap focal zoom (blocking browser viewport zoom).
- **Exact Upload-Batch Notification Deep-Links**: Clicking an upload notification opens the exact newly uploaded batch directly.

---

## [v1.5.0 – v1.8.x] — Core Engagement, Notifications & Resumable ZIP Uploads
### Added
- **Photo Likes & Favorites (`000015`)**: Public likes and authenticated personal favorites (`/favorites`) with live count polling.
- **Resumable Chunked `.ZIP` Uploader**: 32 MB chunked upload sessions with automatic resume on disconnect and server-side asynchronous extraction into the media worker queue.
- **Notification Center & SMTP Mailer**: Bell notifications for uploads, announcements, and takedown updates plus optional SMTP email alerts.
- **Initial System Health & Congestion Banner**: Live hardware telemetry polling and configurable traffic congestion warning banner.

---

## [v1.0.0 – v1.4.x] — Foundation Release
### Added
- **Core Gallery Engine**: Go + Chi REST API, PostgreSQL 16 schema, Next.js 15 App Router frontend, virtualized justified masonry layout, and BlurHash 3-stage image loading.
- **Async Media Processing Worker**: Dedicated worker service generating WebP thumbnails/previews, computing BlurHash, and stripping EXIF GPS metadata automatically.
- **Streaming Multi-Select ZIP Download**: Zero-RAM buffered streaming ZIP downloads of original full-resolution photos.
- **Security & RBAC Foundation**: Google OAuth 2.0 domain allowlist, signed cookies, CSRF protection, constant-time security helpers, per-endpoint rate limiting, Nginx reverse proxy with `X-Accel-Redirect`, PDPA takedown workflow (`/my-reports`, `/admin/takedowns`), and full admin CRUD suite.
