# Release Notes — SC Gallery `v2.8.5` (External Upload Links, Council Moderation Queue, Local AI NSFW Screening, AI Analytics & Notification Settings)

**Release Date:** 2026-12-15  
**Tag:** `v2.8.5`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.8.5`

### 1. External Contributor Upload Links, Printable QR Codes & Council Moderation Queue
- **Admin Link Manager & Moderation Queue (`/admin/submissions`, `admin` & `super_admin` only)**:
  - Create shareable external upload links with either a **custom English slug** (with AI slug suggestions) or an automatic **16-character cryptographically random token** (`crypto/rand`) when left blank.
  - Configure optional total photo quotas, per-uploader limits, active time windows (`starts_at`/`expires_at`), public vs. organizational login requirements, default target Event/Album, and AI NSFW handling mode.
  - Built-in zero-dependency **QR Code Generator** with instant modal preview and high-resolution downloadable **PNG QR Code** cards.
- **Public External Upload Page (`/submit/[slug]`)**:
  - Pre-upload photo staging grid so external contributors can preview and remove files before submitting.
  - Supports **External Contributor Name + Instagram (`@handle`)** with an explicit **public disclosure consent toggle** (display Name + clickable IG badge publicly, or display anonymously as an unnamed external contributor while keeping records visible only to admins).
- **Isolated Staging & One-Click Promotion (`000023_create_external_submissions`)**:
  - External files stay quarantined inside `quarantine/submissions/` (never mounted in Nginx or exposed via `img.example.org`) and are previewed only via authenticated admin streams with `CSP: default-src 'none'; sandbox;`.
  - Bulk approve into a chosen Event/Album, or enable **AI Auto-Categorize** to automatically sort approved photos into categorized albums under the target Event, or reject with instant physical file deletion.

### 2. Local GPU AI NSFW Pre-Screening (`Falconsai/nsfw_image_detection` + Multilingual SigLIP)
- Runs 100% locally inside `face-service` (`POST /vision/moderate-submission`) using `use_safetensors=True` — zero external cloud uploads.
- Combines a dedicated ViT NSFW image detector with Multilingual SigLIP safety prompts and school-life taxonomy tagging.
- Defaults to **Quarantine & Blur** mode: high-risk or warning images are automatically blurred behind a click-to-reveal shield in `/admin/submissions` so council admins can safely verify before rejecting or approving.

### 3. AI English-Only Slug Helper & Quick Album Naming (`/admin/events`)
- Added Multilingual SigLIP semantic slug suggestions (`POST /vision/suggest-slug` & `/api/v1/admin/ai/suggest-slug`), strict English slug enforcement (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), 1-click album naming presets, and legacy slug warning badges.

### 4. Categorized Settings & Browser/Email Notification Preferences (`000022`)
- Split user settings into **Display & Floating Controls** and **Notifications** tabs inside `"Settings"`.
- Added browser notification opt-in with explicit `Notification.requestPermission()` consent + test alert, plus per-user `email_notifications_enabled` persistence (`GET/PATCH /api/v1/me/notification-preferences`) honored by `NotificationService`.

### 5. AI Usage Analytics Dashboard (`/admin/ai`) & Stability Fixes
- Added `/api/v1/admin/ai/analytics` and interactive SVG charts showing AI adoption timeline, 24-hour frequency, grade-level & top-15 classroom breakdowns, top search queries/categories, and device share.
- Fixed `NotificationBell` repeated `401` polling after session expiry and added 1-time automatic reload recovery on Next.js `ChunkLoadError`.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
