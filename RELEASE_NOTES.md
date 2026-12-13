# Release Notes — SC Gallery `v2.6.0` (Public Source-Available Release)

**Release Date:** 2026-12-13  
**Tag:** `v2.6.0`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.6.0`

### 1. Public Issue Reporting Portal (`/report`) & Urgent Alerts
- **Normal & Urgent ("รายงานด่วน") Reporting**: Users can report bugs, loading issues, download issues, AI Face Search issues, or UI/UX problems directly from `/report`. Urgent reports immediately alert admins via both the in-app notification center and email.
- **Flexible Authentication Policy**:
  - **Text-only reports (general or urgent)**: **No login required** (Same-Origin + rate-limit protected).
  - **Media attachments (up to 5 images + 1 video)**: **Login + CSRF required**, with strict server-side magic-byte MIME validation (JPEG/PNG/WebP/GIF up to 10 MB each; MP4/WebM/MOV up to 50 MB) and a dedicated explanation box (`attachment_note`) to clarify screenshots/clips.
- **Private Media Storage**: Uploaded screenshots and videos are stored strictly outside public webroots and served only through authenticated admin streaming endpoints with HTTP Range seeking support.

### 2. Admin Issue Reports Dashboard (`/admin/reports`)
- Added **รายงานปัญหา** to the Admin Portal navigation (`admin` and `super_admin`).
- Displays live summary counters (Total, Open/Investigating, Urgent Open, Auto-Detected), multi-criteria filters, fullscreen image preview modal, inline `<video controls>` playback, expandable JS stack traces, and status/admin-note updates that send in-app notifications back to logged-in reporters.

### 3. Continuous Automatic Error Detection & Auto-Report
- Global client monitor (`AutoErrorReporter`) continuously watches uncaught runtime errors, unhandled promise rejections, and backend `5xx` API responses.
- Automatically deduplicates identical fingerprints (client session throttle + 60-minute server occurrence counter), creates `AUTO-XXXXXX` reports in `/admin/reports`, alerts admins, and shows a clear notification toast to the user.

### 4. Dual-Layer Profanity, Spam, Gibberish & Code/Script Filter
- Enforced on **both Layer 1 (Frontend TypeScript)** and **Layer 2 (Backend Go)** so bypassing the UI is impossible:
  - Blocks pure numbers / >50% digits, symbol-only & repeated punctuation, 5+ repeated consecutive characters, multi-language code/script snippets (HTML, PHP, JS/TS, Python, C/C++, C#, Java, SQL, CSS, Shell), English/Thai keyboard mashing, and Thai/English profanity + obfuscated leetspeak/spaced regexes.
  - Active across both Issue Reports (`/report` / `POST /api/v1/reports`) and PDPA Takedown Requests.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
