# Release Notes — SC Gallery `v2.7.0` (Public Source-Available Release)

**Release Date:** 2026-12-13  
**Tag:** `v2.7.0`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.7.0`

### 1. Local Multilingual Semantic Vision AI (Auto-Tagging & Natural-Language Search)
- **100% On-Premise Multilingual SigLIP (`google/siglip-base-patch16-256-multilingual`)**: Runs locally with GPU acceleration (and CPU fallback) alongside InsightFace, natively understanding **Thai & English** queries.
- **Automatic Context Analysis & Categorization (`000021_create_photo_vision_ai.up.sql`)**: Automatically classifies newly uploaded photos and incrementally backfills unindexed gallery photos with a Primary Category, top Thai context tags + confidence scores, scene summary, dominant lighting tone, and 768-dim semantic embeddings.
- **Hybrid AI + Keyword Search**: Searching natural phrases in the gallery search bar combines SQL keyword matching with ultra-fast in-memory semantic cosine similarity + tag boosting, plus a new **AI Context Category** filter inside the Filter Panel.
- **Admin Vision AI Portal (`/admin/ai`) & `/admin/health` Status Card**: Admins can monitor indexing progress, filter photos by AI category/status, inspect context tags, manually edit/curate tags, and trigger single-photo or backlog rescans.

### 2. Chunked Video Uploads for Issue Reports (Up to 300 MB & 7 Minutes)
- Upgraded `/report` video attachments to **16 MB chunked uploads** (`init` / `chunks` / `complete`) supporting clips up to **300 MB** and **7 minutes (420 seconds)** smoothly through Cloudflare's 100 MB per-request cap, with live progress feedback and magic-byte verification.

### 3. Separated Public vs. Admin Online Visitor Metrics
- `TelemetryService` and `/admin/health` now track `active_public_visitors` and `active_admin_visitors` independently so staff activity in the Admin Portal never inflates public online counts or public congestion thresholds.

### 4. Bug Fix
- Fixed duplicate sidebar rendering on `/admin/reports` caused by a redundant `<AdminShell>` wrapper.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
