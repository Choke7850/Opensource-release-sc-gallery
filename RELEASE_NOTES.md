# Release Notes — SC Gallery `v3.0.1` (GPU CUDA C++ Pipeline, 300+ AI Categories, 3-Angle Face Search, Rewards Vault & IG Story, For-You Feed, 3D 7-Platform Guide & Next.js 15.5.31 Security Patch)

**Release Date:** 2026-12-20  
**Tag:** `v3.0.1`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## Highlights in `v3.0.1`

### 1. Native C++17 CUDA GPU Pipeline & Pure-C NVML Telemetry
- Replaced CPU-bound image resizing with native C++17 + CUDA 12.6 + nvJPEG (`scphoto_gpu_proc`) and pure-C NVML probe (`scphoto-nvml-probe`, `<1 ms`), keeping Host CPU flat while displaying true SC-Photo Container cgroup CPU/RAM, live GPU utilization/VRAM/temperature, and RX/TX traffic across `/admin` and `/admin/health` (default `1h`).
- Upgraded PostgreSQL to `max_connections = 300` with an isolated `logPool`, adaptive worker backpressure, silent-timeout detection, SSD 90-day log backups, and a smart 30/90-day SSD Hot Cache (`media_hot_cache`).
- Switched deduplication to **per-album + Single-Copy Reference Counting** so one physical original on disk can safely appear across multiple albums/events.

### 2. 300+ Granular Multilingual Vision AI & 3-Angle Face Search
- Expanded Vision AI taxonomy from 9 to **315 concepts** (185 curated + 120 open-vocabulary AI auto-discovered categories + 10 mood/color tags) with GPU FP16 batch re-indexing across the entire gallery, sharper hybrid search, and an automatic privacy warning banner for classroom/student ID queries.
- Upgraded AI Face Search to **1–3 angle upload** (front, left, right), main-page Face Filter chip + **circular face highlight overlay with match confidence %**, and a strictly isolated 2-email Super Admin Developer Mode toggle.

### 3. My Rewards Vault (`/rewards`), TikTok Animations, Sound Engine & `For You` Feed
- Built **24 tiered achievements** (`Bronze` → `Mythic`) tracking views (`100` → `50,000+` → full gallery), likes, saves, downloads, IG Story shares, and AI searches with sequential `#X` rank, rarity %, 15-day guest cookie persistence (auto-merged on login), **1080×1920 IG Story PNG card export**, celebratory audio fanfare, and `/admin/rewards` uploader awards leaderboard.
- Added TikTok-style shockwave Heart & flowing Bookmark animations, Web Audio sound effects (with Settings volume/mute toggles), personalized **`✨ For You`** feed ranking, searchable multi-select Album & text filters, auto-like on download, and 100% macOS (`⌘`) / Windows (`Ctrl`) shortcut parity.

### 4. Interactive 3D 7-Platform User Guide (`/guide`) & Redesigned `/admin/guide`
- Built rotatable CSS 3D hardware models for every step across **iPhone, Android (One UI), iPad, Android Tablet, Windows, macOS, and LINE/IG/FB In-App Browsers**, plus a modern role-filtered Admin Operations Playbook, split `/admin/ai` & `/admin/ai-stats` pages, live red sidebar badges, and persistent On/Off Monitor Mode (`0 DB`).

### 5. Security Hardening & Bug Fixes
- Upgraded Next.js to **`15.5.31`** (December 15 security release patching 8 CVEs).
- Added dedicated anti-cheat rate limiting & tighter delta clamps on `POST /api/v1/rewards/sync`, fixed IPv6-safe `net.JoinHostPort` in SMTP mailer, fixed duplicate `×` clear button in search inputs, and fixed rapid Thai keystroke loss during search typing.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
