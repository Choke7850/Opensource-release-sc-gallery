# Changelog

All notable versions, features, UX improvements, security updates, and fixes for **SC Gallery** are documented in this file.

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## [v3.0.1.4-beta] — 2026-12-20 (Public Beta — Data Integrity, Security Hardening, Guest Ticket Tracking, Bulk ZIP Integrity, `pg_trgm` Indexes & Complete Architecture Handbook)
### Added & Hardened
- **SHA-256 Verified Sequential HDD Archiver & Auto-Repair (`hdd_archiver.go`)**: Replaced `size > 0` eviction checks with exact byte size + full SHA-256 + DB `file_hash` + post-write readback verification; automatically repairs truncated/bit-flipped HDD copies from SSD before unlinking SSD.
- **Worker Job Lease Fencing & Zero-Loss Telemetry (`pg_queue.go`, `job_repo.go`, `photo_repo.go`, `telemetry_service.go`, `activity_log_service.go`)**: Enforced `(id, status='processing', locked_by, attempts)` lease fencing with immediate `ErrJobLeaseLost` cancellation, accurate `RecoverStuckJobs` CTE counts, and transient-DB-error batch retention (`MergeHourlyDelta`, `RetainFailedLogBatch`).
- **Fail-Closed `AI_INTERNAL_TOKEN` & Minimal Unauthenticated `/health` (`face-service/app.py`, `face_service.go`)**: Missing tokens fail closed (`HTTP 503` in production, `403` on mismatch); unauthenticated `/health` probes return strictly `{"status", "ready"}` without leaking model/GPU internals.
- **One-Time OAuth State, Instant Session Invalidation & Atomic ZIP Integrity (`000031`)**: Added `oauth_consumed_states` for server-side one-time OAuth replay defense, instant session cache eviction (`InvalidateUserSessions`) & DB session revocation (`RevokeUserSessions`) on admin user edits, atomic multi-instance ZIP `ClaimForAssembly` (`WHERE status='uploading'`), per-chunk SHA-256 + `.sha256` sidecars, and full-EOF entry CRC-32 checks (`zip.ErrChecksum`).
- **Bulk ZIP Download Integrity (`StreamBulkZIP` in `gallery_download_service.go`)**: Pre-validates readable originals before HTTP `200`, emits `X-ZIP-Partial` / `X-ZIP-Skipped-Count` headers and embeds `_MISSING_FILES_REPORT.txt` if any file is unavailable, avoids closing truncated archives on mid-stream disconnect (`ErrZIPStreamAborted`), and increments download counts strictly after successful streaming.
- **Issue Reporting, Guest Tracking & Auto Error Reporter (`issue_report_service.go`, `/report`, `auto-error-reporter.tsx`)**: Upgraded to 48-bit ticket codes with `23505` retry, added one-time SHA-256-hashed Guest Tracking Token + `POST /api/v1/reports/track` UI, migrated video chunk sessions from RAM to PostgreSQL (`report_video_sessions`), added code-safe `technical_details`, and upgraded `AutoErrorReporter` with post-`res.ok` persistence, 2× retry, overflow summary, and JWT/Header/Private-IP redaction.
- **Exact `pg_trgm` GIN Search Indexes (`000030`), Windows Native Builds & 19 Go Unit Tests**: Added 5 exact trigram GIN indexes + parallel cached `ComputeFacets` (20× faster cold search), split `StatDiskUsage` into `disk_usage_unix.go` / `disk_usage_windows.go`, added 19 Go unit tests covering high-risk paths, updated `/license` & `/admin/opensource` with explicit **Beta** & **Source-Available ≠ OSI Open Source** notices, and rewrote `ARCHITECTURE.md` completely.

## [v3.0.1] — 2026-12-20 (GPU CUDA C++ Pipeline, 300+ AI Categories, 3-Angle Face Search, Rewards Vault & IG Story, For-You Feed, 3D 7-Platform Guide & Next.js 15.5.31 Security Patch)
### Added & Upgraded
- **Native C++17 CUDA GPU Image Pipeline & Pure-C NVML Probe (`native/gpu-worker/`)**:
  - Built `scphoto_gpu_proc` (CUDA 12.6 + nvJPEG + GPU orientation-aware area downscaler + `libwebp`) to run thumbnail/preview encoding directly on NVIDIA GPU hardware with strict decompression bomb limits (`20000px / 150MP`), eliminating CPU bottlenecks during burst uploads.
  - Built `scphoto-nvml-probe` (pure C, `<1 ms`) reporting live GPU utilization, VRAM MiB, and temperature directly into container telemetry.
- **High-Concurrency Database, Adaptive Queue & Smart SSD 30/90-Day Hot Cache (`000026_phase2_hot_cache_and_queue.up.sql`)**:
  - Increased PostgreSQL `max_connections = 300`, isolated write-heavy telemetry/activity logging onto a dedicated `logPool`, added adaptive worker backpressure & silent-timeout stall detection, moved 90-day compressed log backups to SSD, and added `media_hot_cache` + client-side telemetry batching (`/api/v1/telemetry/events`) to promote popular HDD originals onto SSD and auto-evict cold files after 30/90 days.
- **Per-Album Deduplication & Single-Copy Reference-Counted Storage (`000024`–`000025`)**:
  - Shifted SHA-256 deduplication from global to per-album (`idx_photos_album_file_hash`), allowing the same photo to appear across multiple albums/events while storing only a single canonical copy on SSD/HDD with reference-counted safe deletion/quarantine.
- **300+ Granular Multilingual Vision AI Taxonomy & Full-Gallery GPU FP16 Batch Re-Indexing (`000027`)**:
  - Expanded Vision AI (`face-service/vision_taxonomy.py`) to **315 concepts** (185 curated categories across 15 macro-groups + 120 open-vocabulary auto-discovered categories + 10 color/mood tags) with vectorized GPU FP16 batching (`POST /vision/analyze-batch`, `POST /vision/classify-batch`).
  - Upgraded hybrid semantic search (z-score + relative peak + lexical boost), added dynamic grouped/searchable AI category selectors, and added an automatic privacy warning banner when users search classroom/student ID queries.
- **3-Angle AI Face Search, Circular Face Overlay & 2-Email Super Admin Dev Mode (`000028`)**:
  - Added multi-angle face enrollment (`POST /extract-upload-multi` for front/left/right angles fused into a weighted centroid), main-page Face Filter bar, circular face highlight overlay with `confidence_pct`, and an isolated Council Developer Mode toggle strictly restricted to 2 Super Admin accounts (`GET/PATCH /api/v1/admin/face/dev-mode`).
- **My Rewards Vault (`/rewards`), IG Story 9:16 Export & Admin Uploader Awards (`/admin/rewards`) (`000029`)**:
  - Launched 24 tiered achievements (`Bronze` → `Mythic`) across views (`100` to `50,000+` & full-gallery completion), likes, saves, downloads, IG Story shares, and AI searches with sequential `#X` unlock rank, live rarity %, 15-day anonymous guest cookie persistence with automatic merge on login, and 1080×1920 IG Story PNG badge card generator with Web Audio celebratory fanfare.
  - Added `/admin/rewards` dashboard with Photographer/Admin Uploader Awards (counting both `photographer_id` and `uploaded_by` without double-counting and linking paired school/admin accounts automatically), per-badge rarity breakdown, and Top 30 earners.
- **TikTok-Style Action Buttons, Web Audio Sound Engine, `For You` Feed & Mac/Windows Shortcuts**:
  - Added shockwave + 8-particle TikTok-style Heart button, flowing ribbon Bookmark button, zero-latency Web Audio sound synthesizer (`sound-engine.ts`) with volume/mute controls in Settings, personalized `For You` (`sort=for_you`) feed ranking, searchable multi-select Album & text/topic filters, and 100% macOS (`⌘`) / Windows (`Ctrl`) keyboard shortcut parity.
- **Interactive 3D 7-Platform User Guide (`/guide`) & Redesigned Admin Guide (`/admin/guide`)**:
  - Added rotatable CSS 3D device models (`Device3DShowcase`) for every step across **iPhone, Android (One UI), iPad, Android Tablet, Windows, macOS, and LINE/IG/FB In-App Browsers**, plus a role-filtered modern Admin Operations Playbook.
- **Split Admin AI Menus, Live Sidebar Badges, Container Telemetry & Persistent Monitor Mode**:
  - Split `/admin/ai` (context & taxonomy) and `/admin/ai-stats` (Top 20 + expandable queries), added live red/amber sidebar count badges (`/api/v1/admin/sidebar/badges`), updated `/admin` and `/admin/health` (default `1h`) to report true SC-Photo Container cgroup CPU/RAM + NVIDIA GPU NVML + RX/TX traffic, added persistent On/Off Monitor Mode (`0 DB` when active), fixed auto-like on download, set logged-in notifications to default ON, and added cumulative likes/downloads/views to `/events`.
### Fixed & Security Hardened
- **Next.js Security Update (`15.5.31`)**: Upgraded Next.js and `eslint-config-next` from `15.5.29` to **`15.5.31`** (December 15 security release addressing 8 CVEs).
- **Phase 7 Security Audit Hardening**: Added dedicated anti-cheat rate limiting (`rewardsSyncRL`: 1 req/4s, burst 4) and tightened per-sync bounds on `POST /api/v1/rewards/sync`; fixed IPv6-safe `net.JoinHostPort` in SMTP `mailer.go` (passing `go vet ./...` with zero warnings); verified constant-time `X-Internal-AI-Token` across all internal FastAPI AI endpoints and strict 2-email RBAC on Dev Face Mode.
- **Search UX Bug Fixes**: Removed duplicate native browser `×` icon in `<input type="search">` with a crisp bold custom clear button, and fixed rapid Thai typing character loss (`lastCommittedQueryRef`) in `GalleryClient`.

---

## [v2.8.5] — 2026-12-15 (External Upload Links, Council Moderation Queue, Local AI NSFW Screening, AI Analytics & Notification Preferences)
### Added
- **External Contributor Upload Links, Printable QR Codes & Council Moderation Queue (`000023_create_external_submissions.up.sql`)**:
  - Added Admin & Super Admin portal (`/admin/submissions`) with sidebar pending-review badge, link lifecycle management, and bulk moderation queue.
  - Supports custom English-only link slugs (with Multilingual SigLIP AI slug suggestions) or automatic **16-character cryptographically random tokens** (`crypto/rand`) when left blank, optional total & per-uploader quotas, active time windows (`starts_at`/`expires_at`), public vs. organizational login gates, and printable high-resolution **PNG QR Code** cards (`UploadLinkQrModal`).
  - Added public external contributor upload page (`/submit/[slug]`) with pre-upload staging thumbnails, contributor Name + Instagram inputs, and an explicit **public credit disclosure consent toggle** (public external credit with clickable `@IG` vs. anonymous external attribution).
  - External uploads are stored in isolated `quarantine/submissions/` storage (never exposed via Nginx / static image CDN) and served only to authenticated admins via `GET /api/v1/admin/submissions/{id}/media` with `Content-Security-Policy: default-src 'none'; sandbox;` and `X-Content-Type-Options: nosniff`.
  - Admins can approve photos into a chosen Event/Album OR enable **AI Auto-Categorize** to automatically create/match categorized albums under the target Event, or reject them with instant file removal and full audit logging.
- **Local GPU AI NSFW Pre-Screening (`face-service/app.py`)**:
  - Added local two-layer moderation (`POST /vision/moderate-submission`) combining a dedicated ViT NSFW classifier (`Falconsai/nsfw_image_detection`, `use_safetensors=True`) with Multilingual SigLIP safety prompts & school-life taxonomy categorization.
  - Defaults to **Quarantine & Blur** mode so council admins can inspect flagged/blurred uploads safely before deciding (with optional per-link `auto_reject` mode).
- **AI English-Only Slug Helper & Quick Album Naming (`/admin/events`)**:
  - Added `POST /vision/suggest-slug` (55 pre-encoded school/event concepts on Multilingual SigLIP) and `POST /api/v1/admin/ai/suggest-slug`, strict `^[a-z0-9]+(?:-[a-z0-9]+)*$` enforcement, 1-click date album presets, and legacy non-English slug warning badges.
- **Categorized Settings & Browser/Email Notification Preferences (`000022_add_user_notification_preferences.up.sql`)**:
  - Refactored UI settings into a categorized `"Settings"` modal (`Display & Floating Controls` + `Notifications`), added browser notification toggle with explicit `Notification.requestPermission()` flow + test notification, and persisted per-user `email_notifications_enabled` preferences (`GET/PATCH /api/v1/me/notification-preferences`) respected by `NotificationService` `Bcc` dispatches.
- **AI Usage Analytics Dashboard (`/admin/ai`)**:
  - Added `GET /api/v1/admin/ai/analytics?range=24h|7d|30d|90d` and interactive SVG charts covering total usage timeline, 24-hour frequency breakdown, grade-level & top-15 classroom adoption, top queries/categories, and device share.
### Fixed & Hardened
- **NotificationBell 401 Loop & Stale Chunk Recovery**: Stopped background admin notification polling after `401/403` responses (`authBlockedRef`) and added 1-time automatic reload recovery on Next.js `ChunkLoadError` in `AutoErrorReporter`.
- **External Upload Abuse & Telemetry Hardening**: Added dedicated Nginx (`sc_api_submit`, `95m`, `proxy_request_buffering off`) and Go rate limiters, Same-Origin + CSRFIfAuthenticated checks, atomic `FOR UPDATE` quota enforcement, SHA-256 deduplication, and excluded `/api/v1/submit/` from public API P95 congestion calculations.

---

## [v2.7.4.67] — 2026-12-15 (Security Hardening & Storage Performance Release)
### Security Hardening (4-Phase Audit Remediation — 43 Findings Closed)
- **Phase 1 — Auth, RBAC, PDPA Face-Lock & Draft Isolation**:
  - Added per-user mutex locking (`lockUser`), fail-closed DB error handling, and `pdpa_delete` quota accounting in `FaceService` / `FaceRepo` so 7-day / 30-day Face-Lock limits cannot be bypassed.
  - Restricted `student_id` edits to `super_admin` and blocked peer/higher-rank admin modifications.
  - Enforced `e.is_published = TRUE AND a.is_published = TRUE` across all public gallery, download, AI Face/Vision, and engagement queries.
  - Added photographer ownership & event-album membership checks in `PatchPhoto`, moved event/album PATCH endpoints to `admin`, stripped OAuth query strings from activity logs, and hardened redirect/OAuth state validation.
- **Phase 2 — DoS, Resource Limits, Proxy IP Trust & Secret Isolation**:
  - Enforced strict pixel decompression bomb caps (`MAX_IMAGE_PIXELS = 30M` in `face-service`, `20000px / 150MP` + `VIPS_DISC_THRESHOLD=100m` in `libvips`), `run_in_threadpool`, and panic recovery in EXIF/queue workers.
  - Added bounded limits across selfie uploads (`16 MB`), chunked video report sessions (max 2/user, 20 global, MP4 `ftyp` whitelist, 30m cleanup loop), and ZIP uploads (`20 GiB` archive / `30 GiB` extracted cap + fail-closed SSD headroom checks).
  - Mirrored strict rate/connection limits and disabled proxy buffering on the admin vhost; capped Nginx tmpfs to `64m,noexec,nosuid,nodev`; hardened `RealIP` and `RateLimiter` map caps; isolated secrets out of `worker` with HMAC-authenticated internal metrics; and enforced RFC SMTP address validation.
- **Phase 3 — Privacy, CSRF, AI Cache, Network Segmentation & Container/DB Hardening**:
  - Split admin release history (`admin-changelog.ts`) out of public JS bundles via dynamic import and stripped hardware/model/inventory fields from public `/api/v1/face/status`.
  - Blocked `/admin` routes on the public host with `404`, hardened `RequireSameOrigin` to fail-closed + added `RequireCSRFIfAuthenticated`, HMAC-signed visitor cookies (`scphoto_vid`), and converted like/favorite toggles to atomic SQL.
  - Added immediate AI vector cache eviction (`EvictPhotos`) on photo hide/delete/event/album deletion, incremental Vision AI cache updates, and `Bcc` + bounded `WaitGroup` worker pool in `NotificationService`.
  - Segmented Docker networks into 3 zones (`scphoto_edge`, `scphoto_app`, `scphoto_data`), added `cap_drop: [ALL]` and `pids_limit`, enforced `use_safetensors=True` + optional constant-time `X-Internal-AI-Token` in `face-service`, added PostgreSQL query/idle-transaction timeouts + connection logging, URL-encoded DB DSNs, added CSP sandbox on report attachments, and included `security_headers.conf` on `/_internal_originals/`.
- **Phase 4 — Defense-in-Depth & Hygiene**:
  - Escaped `%`, `_`, `\` wildcards in `ILIKE ... ESCAPE '\'` queries and replaced `ORDER BY RANDOM()` with PK UUIDv4 pivot range scanning.
  - Sanitized internal OS/stderr/Python error messages, gated `localhost` insecure cookie/OAuth mode behind non-production environments, blocked `/api/v1/photographer/` on the public host, added HSTS + rate/conn limits on the static image CDN, always emitted `Vary: Origin`, validated `X-Request-ID`/Webhook/Cloudflare Zone ID/`SafeJoin`, hardened backup/restore scripts, fixed `/my-reports` in `robots.ts`, and aligned `package.json` floors (`next@^15.5.29`, `react@^19.3.1`).
### Performance & Operations
- **SSD Write-Back Cache + Sequential HDD Archiver (`HDDArchiver`)**:
  - Worker pipeline now stores validated full-resolution originals in `originals_cache` on SSD for zero-stall parallel ingestion during concurrent upload bursts (with automatic HDD fallback if SSD free space drops below 10 GiB), while a dedicated single-threaded sequential archiver (`backend/internal/service/hdd_archiver.go`) streams originals to HDD with `fsync` + size verification.
  - Single downloads (`/_internal_originals_cache/` with `@fallback_hdd_originals`) and Bulk ZIP streaming read hot originals from SSD first with transparent zero-404 HDD fallback.
- **Telemetry P95 Bug Fix & Upload Throughput Tuning**:
  - Excluded long-running binary uploads/ZIP streams and admin traffic from public API P95 latency and `inFlight` congestion alerts.
  - Tuned Nginx upload rate limits (`30r/s`, `burst=200`) and adjusted standard photographer batch limits to **25 photos per 30 seconds**.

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
