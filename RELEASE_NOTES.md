# Release Notes — SC Gallery `v2.3.3` (Public Source-Available Release)

**Release Date:** 2026-12-13  
**Tag:** `v2.3.3`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)

---

## Highlights of This Release

This release marks the first **clean, sanitized Source-Available publication** of the **SC Gallery** platform — bringing together every feature built from `v1.0.0` through `v2.3.3` into an organization-agnostic package ready for schools, student councils, photography clubs, and educational non-profits.

### Key Capabilities Included
1. **AI Face Search (PDPA Opt-In)** — InsightFace (`buffalo_l`) microservice with optional CUDA acceleration and automatic CPU fallback, background indexing, RAM-only selfie extraction, explicit Age 13+ / Biometric consent gate, and 1-click data deletion.
2. **Freely Draggable Spring-Animated AI Dock & UI Settings** — Drag the AI trigger to any edge of the screen with magnetic spring physics, toggle visibility, adjust button size, or scale website typography from the Profile menu or Settings modal.
3. **Smart PC Right-Click Context Menu** — Right-click photos for instant Original Download, Full View, and Copy Link, or right-click anywhere on desktop for instant navigation and theme switching.
4. **Year-End Wrapped, Shuffle Mode, Trending & 9:16 IG Story Cards** — Complete social engagement suite with zero-dependency QR code story cards and personal 5-slide statistical recaps.
5. **Event Drop Alerts** — Coming Soon event views with automatic bell + email dispatch when photographers publish photos.
6. **Scroll Position Persistence & End-of-Gallery Continuation Picker** — Return to the exact photo and scroll offset after switching pages, and append photos from other events inline at the end of a feed.
7. **Unlimited Resumable `.ZIP` Uploader (PC & Mobile)** — 32 MB chunked resumable uploads with mobile iOS/Android file-picker support and async server-side extraction.
8. **8-Range `/admin/health` Observability & 90-Day Auto-Backed-Up Logs** — Interactive SVG charts (`1h` to `30d`), separated Total Requests vs. Visitors/Views/Errors charts, live AI indexing card, responsive mobile card views for User/Admin Tracking & Log Explorer, and automated `.jsonl.gz` + SHA-256 backups.
9. **Comprehensive PDPA Compliance & SEO** — Automated GPS/EXIF stripping, self-service photo takedown tickets, detailed `/privacy` policy, and full Google SEO + JSON-LD structured data.

---

## Sanitization & Security Guarantees in This Public Export
- **Zero Secrets or Real Credentials**: All real `.env` values, OAuth client secrets, SMTP passwords, and tokens have been removed and replaced by `.env.example`.
- **Zero Origin Server Fingerprints**: All production host specs, real host paths, custom internal port mappings, private tunnel configs, and school-specific identifiers have been scrubbed and replaced with generic configurable templates.
- **Full Codebase Documentation**: Every folder in the repository includes a dedicated `README.md` documenting all files and internal behavior, and every source file embeds the official Copyright & PolyForm Noncommercial License 1.0.0 header.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. For commercial licensing, custom deployment, or freelance inquiries:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
