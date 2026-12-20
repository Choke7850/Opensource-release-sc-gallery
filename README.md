# SC Gallery — High-Performance School & Event Photo Gallery Platform

> **Source-Available / Non-Commercial Edition (`v3.0.1.4-beta` — Public Beta)**  
> **Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
> **License:** [PolyForm Noncommercial License 1.0.0](./LICENSE) — **Source-Available** *(not OSI-approved Open Source due to commercial-use restrictions)*. Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the author.

> **Beta Release & Multi-Environment Warning (`v3.0.1.4-beta`):**  
> This public Source-Available edition is currently in **Beta**. Unexpected bugs, runtime edge cases, or installation/configuration issues may occur across differing operating systems (Linux / Windows / macOS), Docker versions, NVIDIA CUDA driver stacks, filesystem permissions (`UID/GID 10101`), storage topologies, or reverse-proxy setups. Always test in a staging environment and maintain independent backups before deploying to production. Provided strictly **"AS IS"** without warranty.

---

## Overview

**SC Gallery** is a production-grade, self-hosted event photography and digital archive platform built for schools, student councils, photography clubs, and non-profit organizations. It is engineered for high concurrency, zero-lag mobile & desktop browsing, strict PDPA privacy compliance, AI-powered face discovery, resumable bulk uploads, and full 90-day system observability.

> **Sanitized Public Release Notice:** All real organizational identities, domains, credentials, host hardware details, and deployment-specific secrets have been removed and replaced with configurable environment templates. Every directory in this repository includes its own `README.md` explaining its exact architecture and file-by-file behavior.

---

## Complete Feature Inventory (Every Capability in the Application)

### 1. Public Gallery & Mobile-First Browsing Experience
- **Virtualized Justified Masonry Grid**: Renders thousands of event photos smoothly with dynamic row height fitting, responsive scaling (`Grid Scale` controls), and zero layout shift.
- **3-Stage Progressive Image Loading**: Instant BlurHash placeholder -> fast WebP thumbnail -> crisp WebP preview -> full-resolution original file download.
- **Native-Feel Lightbox Viewer**:
  - 3-slide continuous swipe carousel on mobile with velocity physics and endless pagination.
  - Pinch-to-zoom, double-tap focal zoom, and smooth pan inside the viewer while preventing accidental browser page zoom.
  - Keyboard navigation (`ArrowLeft`, `ArrowRight`, `Escape`), full EXIF camera/lens metadata display (with GPS stripped), and photographer credit link (`@IG`).
- **Multi-Facet Filtering, Album Filter & Personalized `For You` Feed**: Filter by Event, multi-select Sub-Albums, text/topic query, Capture Date, 24-hour density histogram, Photographer, Orientation, and **300+ Multilingual AI Vision categories** (with automatic open-vocabulary discovery), plus a personalized **`For You`** ranking mode and macOS (`⌘`) / Windows (`Ctrl`) parity keyboard shortcuts.
- **TikTok-Style Animations & Web Audio Sound Engine**: Tactile shockwave + 8-particle TikTok-style heart burst, flowing bookmark ribbon bounce, customizable Web Audio click/pop/fanfare sound effects in Settings, and automatic like-on-download.
- **Interactive 3D 7-Platform User Guide (`/guide`)**: Interactive rotatable 3D hardware models for every step across **iPhone, Android (One UI), iPad, Android Tablet, Windows, macOS, and In-App Browsers (LINE/IG/FB)**.
- **Gallery Scroll & Position Persistence**: Automatically preserves loaded pages, filters, and exact `scrollY` position when switching tabs or navigating to `/favorites`, `/events`, `/wrapped`, or `/p/[shortCode]` and returning.
- **End-of-Gallery Continuation Picker**: When reaching the bottom of an event feed, lets users either append photos from another event directly below or jump into another event / Shuffle mode seamlessly.
- **Multi-Select & Streaming Zero-RAM ZIP Download**: Select multiple photos across the grid and download them as a live-streamed `.zip` archive with zero full-archive RAM buffering.
- **Smart PC Right-Click Context Menu**: Context-aware desktop menu anywhere on the site — right-clicking a photo offers instant Original Download, Full Page View, and Copy Link; right-clicking anywhere provides 1-click access to AI Face Search, Shuffle, Favorites, Wrapped, Events, Display Settings, Theme Toggle, and Privacy Policy.
- **Categorized Settings & Notification Preferences**: User-controlled `"Settings"` modal split into **Display & Floating Controls** and **Notifications** tabs — supporting opt-in browser notifications (with explicit `Notification.requestPermission()` prompt and test alert) and opt-in email delivery preferences for logged-in members.
- **Light / Dark Theme & In-App Browser Guard**: Smooth theme switching and helpful guidance when opened inside restricted social media in-app browsers.

### 2. Engagement, Discovery & Social Sharing
- **3-Angle AI Face Search + Circular Face Highlighting (PDPA Opt-In)**:
  - Dedicated internal InsightFace (`buffalo_l`: SCRFD + ArcFace) microservice supporting CUDA GPU acceleration with automatic CPU fallback and **1–3 angle upload** (front, left, right) fused into a weighted centroid.
  - Main-page Face Filter chip & **geometric circular face overlay with match confidence %** on gallery cards and Lightbox, plus strict Face-Lock (with an isolated 2-email Super Admin Developer Mode toggle for council testing).
- **My Rewards Vault (`/rewards`) & Admin Uploader Awards (`/admin/rewards`)**:
  - **24 tiered achievements** (Bronze/Silver/Gold/Diamond/Mythic) tracking views (`100` to `50,000+` & full-gallery completion), likes, saves, downloads, IG Story shares, and AI searches with sequential `#X` unlock rank and live rarity %.
  - Supports both authenticated accounts and anonymous guests (15-day cookie persistence with automatic merge upon login), plus 1080×1920 IG Story PNG badge card export with celebratory audio fanfare and an Admin/Photographer uploader awards leaderboard.
- **Trending & Most Liked Discovery**: Dedicated Trending Strip and sort modes (`Trending`, `Most Liked`, `Newest`) powered by real-time download and engagement counters.
- **9:16 IG Story Share Card Generator**: Client-side HTML5 Canvas generator creating publication-grade 9:16 vertical story cards with photo framing, event title, photographer credit, and a zero-dependency generated QR code linking directly to the photo.
- **Year-End Wrapped (`/wrapped`)**: Interactive 5-slide personal memory summary for logged-in members (total downloads, likes, favorites, top event, peak browsing hour, favorite photographer) with downloadable 9:16 summary card.
- **Throwback / Shuffle Mode**: One-click endless random photo discovery across all past events with instant reshuffle.
- **Event Drop Alerts (`/events` & Coming Soon State)**: Upcoming events without photos display a Coming Soon card with a **"Notify Me When Photos Drop"** toggle; when photographers publish photos into that event, the backend automatically dispatches bell notifications and email alerts to all waiting subscribers.
- **Real-Time Bell Notifications & Exact Upload Batch Deep-Links**: Public and personal notification center where upload notifications link straight to the exact uploaded batch of photos.
- **Personal Collection (`/favorites`)**: Saved favorites, liked photo history, download history, and personal account overview.

### 3. Privacy, PDPA Compliance & Security
- **Automated EXIF/GPS Stripping**: Background media worker strips GPS coordinates and sensitive camera serial metadata from public WebP previews and thumbnails.
- **Self-Service PDPA Photo Takedown (`/my-reports`)**: Authenticated members can request removal/hiding of any photo they appear in, track ticket status in real time, and receive email/bell updates upon resolution.
- **Comprehensive PDPA Privacy Policy (`/privacy`)**: Structured legal policy covering event photography, organizational accounts, AI biometric processing (Section 26), minor protection (Section 20), 90-day security logs, cookies, and data subject rights.
- **Security Hardening**:
  - Google OAuth 2.0 with configurable organizational email domain enforcement.
  - Constant-time cryptographic comparisons for all tokens, CSRF values, HMAC signatures, and sensitive identifiers.
  - Distinct per-risk-profile IP/User rate limiters (gallery, auth, downloads, ZIP streaming, takedowns, AI face search, uploads).
  - Nginx reverse proxy with strict security headers, AI scraper bot blocking, internal-only original file serving (`X-Accel-Redirect`), and zero default exposed ports.

### 4. Admin, Photographer & Super Admin Operations Suite (`/admin`)
- **Role-Based Access Control (RBAC)**: Granular roles (`student`, `photographer`, `admin`, `super_admin`).
- **Batch Photo Uploader & Unlimited Resumable `.ZIP` Uploader (`/admin/upload`)**:
  - Multi-file drag-and-drop uploader (JPEG, PNG, HEIC) with photographer credit assignment and instant event/album creation.
  - Super Admin Resumable Chunked `.ZIP` Uploader (32 MB auto-chunking, automatic network-drop resume, server-side async extraction into the worker pipeline, fully compatible with both **Mobile iOS/Android** and Desktop).
- **External Contributor Upload Links, Printable QR Codes & Council Moderation Queue (`/admin/submissions`, `/submit/[slug]`)**:
  - Council Admins and Super Admins can create shareable external upload links with custom English slugs (assisted by Multilingual SigLIP AI slug suggestions) or automatic 16-character cryptographically random tokens (`crypto/rand`), optional total/per-uploader quotas, active time windows, public vs. organizational login gates, and printable PNG QR Codes.
  - External uploads are quarantined in isolated storage (never exposed via the image CDN), automatically screened on the local GPU by `Falconsai/nsfw_image_detection` + Multilingual SigLIP for NSFW/inappropriate content (blurred by default in the moderation UI), and support contributor Name + Instagram credit with explicit public-disclosure consent (or anonymous attribution).
  - Admins can bulk-approve photos into a chosen Event/Album or let Vision AI auto-categorize and sort them into categorized albums automatically, or reject them with instant file deletion.
- **AI Vision Analytics & English-Only Slug Helper (`/admin/ai`, `/admin/events`)**:
  - Detailed AI usage analytics dashboard with multi-series timeline SVG charts, 24-hour frequency distributions, grade-level & classroom breakdowns, top queries/categories, and device share.
  - AI-assisted English-only slug generator (`POST /vision/suggest-slug`), 1-click album naming presets, and legacy slug warnings.
- **Photo, Event, Album & User Management (`/admin/photos`, `/admin/events`, `/admin/users`)**: Full CRUD, visibility toggling, cover selection, photographer Instagram handles, and department/role management.
- **Takedown Moderation & Announcements (`/admin/takedowns`, `/admin/announcements`)**: Review/approve/reject PDPA removal requests with audit trails and manage pinned site-wide announcements.
- **Worker Queue Monitor (`/admin/jobs`)**: Live visibility into background WebP/thumbnail conversion jobs with single and bulk retry controls.
- **Ultra-Detailed System Health & 90-Day Observability Command Center (`/admin/health`, Super Admin Only)**:
  - Live CPU, RAM, Load Average, Worker/GPU, Network RX/TX, DB/Worker/WAN latency, storage usage, and **live AI Face Indexing progress** card.
  - Interactive multi-series SVG charts across **8 granular time ranges** (`1h`, `4h`, `12h`, `24h`, `3d`, `7d`, `14d`, `30d`) with dedicated Total Requests chart separated from Visitors/Page Views/Errors.
  - Endpoint performance breakdown, HTTP status distribution, and Device/Browser/OS analytics.
  - **Real-Time User & Admin Activity Tracker**: Track every visitor, member, and admin with 1-click log tracing (responsive desktop table + native mobile card views).
  - **90-Day Comprehensive Activity Log Explorer & Automated Backups**: Async buffered batch logging of every HTTP request, user/admin action, and client movement beacon, retained for strictly 90 days with automated compressed `.jsonl.gz` + SHA-256 backups and on-demand download.
  - **Congestion Auto-Alert Controls**: Automatic or manual traffic congestion banner management.

### 5. Search Engine Optimization (SEO)
- Rich multilingual OpenGraph, Twitter Card, canonical URL, dynamic `sitemap.xml`, `robots.txt`, and `JSON-LD` (`WebSite` + `Organization` + `SearchAction`) structured data.

---

## Repository Directory Map

Every folder below contains its own detailed `README.md` documenting every file inside it:

| Directory | Purpose |
| :--- | :--- |
| [`backend/`](./backend/README.md) | Go 1.23 REST API, GPU-accelerated Worker binary + SHA-256 Verified Sequential HDD Archiver, SSD 30/90-day Hot Cache, PostgreSQL migrations (`000001`–`000031`), RBAC + Instant Session Cache Invalidation, One-time OAuth State, Atomic ZIP Chunk SHA-256/CRC-32, Guest-Trackable Issue Reports, Rewards & For-You Engine, External Submissions Moderation, AI indexers, and 90-day SSD telemetry engine |
| [`native/`](./native/README.md) | C++17 + CUDA 12.6 + nvJPEG GPU image processor (`scphoto_gpu_proc`) and zero-overhead pure-C NVML GPU telemetry probe (`scphoto-nvml-probe`) |
| [`frontend/`](./frontend/README.md) | Next.js `15.5.31` App Router UI, Virtualized Gallery, TikTok Animations & Sound Engine, Mobile Lightbox, Rewards Vault (`/rewards`), 3D 7-Platform Guide (`/guide`), AI Face/Vision Search, Admin Suite (`/admin/rewards`, `/admin/ai-stats`, `/admin/health`) |
| [`face-service/`](./face-service/README.md) | Internal Python FastAPI microservice running InsightFace (`buffalo_l`), Multilingual SigLIP Vision AI, and local ViT NSFW moderation (`Falconsai/nsfw_image_detection`) with optional CUDA acceleration |
| [`infra/`](./infra/README.md) | Container Dockerfiles, Nginx reverse-proxy templates, PostgreSQL tuning template, and sanitized operational scripts |

See also:
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Complete system architecture, algorithms, security invariants, storage/AI/queue design & diagrams
- [`CHANGELOG.md`](./CHANGELOG.md) — Full version history (`v1.0.0` through `v3.0.1.4-beta`)
- [`RELEASE_NOTES.md`](./RELEASE_NOTES.md) — Public Beta release highlights for `v3.0.1.4-beta`
- [`SECURITY.md`](./SECURITY.md) — Security design, PDPA safeguards, and reporting policy

---

## Quick Start (Self-Hosting for Schools & Non-Profits)

### Prerequisites
- Docker Engine 24+ and Docker Compose v2
- Google Cloud Console OAuth 2.0 Credentials (for organizational sign-in)
- Optional: NVIDIA Container Toolkit (for GPU-accelerated AI Face Search; runs on CPU automatically if unavailable)

### Installation Steps
1. **Clone this repository**:
   ```bash
   git clone https://github.com/Choke7850/Opensource-release-sc-gallery.git
   cd Opensource-release-sc-gallery
   ```
2. **Create and configure your environment file**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in your own domain names, strong random passwords/secrets (`SESSION_HMAC_KEY`, `CSRF_HMAC_KEY`, `SCPHOTO_DB_PASSWORD`), Google OAuth credentials, allowed email domain, and storage directory paths.
3. **Customize your organization branding**:
   - Replace `frontend/public/logo.svg` with your own school/organization logo.
   - Update organization name, contact links, and release metadata in `frontend/src/lib/app-meta.ts` and `frontend/src/app/layout.tsx`.
4. **Build and launch the stack**:
   ```bash
   docker compose up -d --build
   ```
   Database migrations (`000001` through `000031`) run automatically on `api` startup.

---

## License Clarification — Source-Available (Not OSI Open Source) & Commercial Licensing

This software is published under the **[PolyForm Noncommercial License 1.0.0](./LICENSE)**.

> **Important Legal Distinction:** Although the source code is publicly available on GitHub, this project is **Source-Available** — **NOT** OSI-approved "Open Source" (as defined by Open Source Definition §6, which prohibits commercial-use restrictions). Unlike MIT, Apache 2.0, or GPL, commercial use is strictly prohibited without a separate written commercial license from the sole copyright holder.

- **Permitted (Free — Non-Commercial Only):** Personal study, research, code auditing, contributing fixes, and self-hosted deployment for **schools, student councils, universities, student clubs, foundations, and non-profit organizations**.
- **Prohibited without Written Commercial License:** Any for-profit or commercial use, including SaaS hosting, paid photography/event studio delivery for paying clients, resale, bundling into commercial products, or internal deployment by for-profit businesses.
- **Required Conditions:** All copyright notices, license headers, and the `LICENSE` file must remain intact. Violating the non-commercial terms terminates your license immediately. Provided strictly **"AS IS"** with no warranty.

---

## Author, Copyright Holder & Contact

**Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
Sole Author & Copyright Holder

- **Personal / Business Inquiries Email:** `choke16614@gmail.com`
- **ToolsCenter Official Email:** `toolscenter.co@gmail.com`
- **Websites:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Hire / Freelance (Fastwork):** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram (Personal / Work):** [@choke7850](https://www.instagram.com/choke7850)
- **Instagram (ToolsCenter):** [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
