# SC Gallery — Complete System Architecture & Engineering Principles (`v3.0.1.4-beta`)

> **Release Status:** `v3.0.1.4-beta` (**Public Beta**)  
> **Edition:** **Source-Available / Non-Commercial Edition** *(Not OSI-approved Open Source — see Section 13)*  
> **Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
> **License:** [PolyForm Noncommercial License 1.0.0](./LICENSE)

> **Beta & Multi-Environment Warning:** This public release is currently in **Beta**. While it mirrors a production-hardened codebase, unexpected bugs, runtime edge cases, or deployment issues may still occur across different operating systems (Linux / Windows / macOS), Docker Engine versions, NVIDIA CUDA driver stacks, filesystem permissions (`UID/GID 10101`), storage mount layouts, or reverse-proxy / Cloudflare Tunnel configurations. Always validate in a staging environment and maintain independent backups before deploying to production.

---

## Table of Contents

1. [Architectural Philosophy & Design Goals](#1-architectural-philosophy--design-goals)
2. [Container Topology & 3-Zone Network Segmentation](#2-container-topology--3-zone-network-segmentation)
3. [End-to-End Request Lifecycle & Zero-Origin-Impact Read Path](#3-end-to-end-request-lifecycle--zero-origin-impact-read-path)
4. [Tiered Storage, Single-Copy Deduplication & SHA-256 Verified HDD Archiver](#4-tiered-storage-single-copy-deduplication--sha-256-verified-hdd-archiver)
5. [GPU-Accelerated Media Pipeline (C++17 CUDA + Go Worker + Pure-C NVML)](#5-gpu-accelerated-media-pipeline-c17-cuda--go-worker--pure-c-nvml)
6. [Database Architecture, Dual Connection Pools & Job Queue Lease Fencing](#6-database-architecture-dual-connection-pools--job-queue-lease-fencing)
7. [Bulk ZIP Streaming (`StreamBulkZIP`) & Resumable Chunked ZIP Ingestion](#7-bulk-zip-streaming-streambulkzip--resumable-chunked-zip-ingestion)
8. [AI Engine: 3-Angle Face-Lock, 300+ Multilingual Vision AI & NSFW Moderation](#8-ai-engine-3-angle-face-lock-300-multilingual-vision-ai--nsfw-moderation)
9. [Search Engine: Hybrid Semantic + Exact `pg_trgm` GIN Indexes & Cached Facets](#9-search-engine-hybrid-semantic--exact-pg_trgm-gin-indexes--cached-facets)
10. [Authentication, RBAC, Session Invalidation & Defense-in-Depth Security](#10-authentication-rbac-session-invalidation--defense-in-depth-security)
11. [Issue Reporting, Guest Ticket Tracking & Auto Error Monitor](#11-issue-reporting-guest-ticket-tracking--auto-error-monitor)
12. [Engagement, Rewards Vault, `For You` Feed & 90-Day SSD Observability](#12-engagement-rewards-vault-for-you-feed--90-day-ssd-observability)
13. [Database Schema Evolution (`000001`–`000031`)](#13-database-schema-evolution-000001000031)
14. [Source-Available Licensing Clarification (Why This Is Not OSI Open Source)](#14-source-available-licensing-clarification-why-this-is-not-osi-open-source)

---

## 1. Architectural Philosophy & Design Goals

**SC Gallery** is designed around five strict engineering invariants tailored for large-scale school and event photo archives (tens of thousands of full-resolution DSLR/mirrorless originals served simultaneously to hundreds of mobile browsers on modest self-hosted hardware):

1. **Decouple Heavy Writes from Hot Reads**: Gallery browsing (`Read Path`) must remain fast (`< 50 ms` API, `< 5%` CPU) even during burst uploads of hundreds of 15–40 MB camera originals. All binary image decoding/resizing is offloaded asynchronously to an isolated worker container using **native C++17 CUDA (`scphoto_gpu_proc`)**, while static WebP renditions and original downloads bypass Go memory completely via Nginx `X-Accel-Redirect`.
2. **Polyglot Execution by Workload Profile**:
   - **C / C++17 + CUDA 12.6 (`native/`)**: Hardware-bound, latency-critical work — GPU JPEG decoding/downscaling/WebP encoding (`scphoto_gpu_proc`) and `< 1 ms` NVML GPU telemetry probing (`scphoto-nvml-probe`).
   - **Go 1.23 (`backend/`)**: Core REST API, transactional PostgreSQL orchestration, streaming ZIP archives, RBAC, OAuth, worker queue scheduling, and verified SSD→HDD archiving.
   - **Python 3.12 + FastAPI (`face-service/`)**: Deep-learning inference (InsightFace `buffalo_l`, Multilingual SigLIP ViT, and `Falconsai/nsfw_image_detection`) isolated on an internal-only data network.
   - **Next.js 15.5.31 + React 19 (`frontend/`)**: Mobile-first virtualized Masonry UI, 3-slide swipe Lightbox, TikTok-style animations, Web Audio sound engine, 3D device guides, and Admin operations suite.
3. **Never Trust Unverified Disk Copies (Data Integrity Invariant)**: An original photo on high-speed SSD is **never** evicted until its archived copy on cold HDD is verified against **exact byte size, full SHA-256 checksum, post-write disk readback, and PostgreSQL `file_hash` metadata**.
4. **Fail-Closed Security by Default**: Missing secrets (`AI_INTERNAL_TOKEN`, `SESSION_HMAC_KEY`, `CSRF_HMAC_KEY`), invalid cross-origin requests, unauthenticated internal AI probes, or insufficient SSD headroom fail closed (`403`/`503`/`507`) rather than silently degrading to insecure behavior.
5. **Single-Copy Storage with Multi-Album Reuse**: The same physical photo can appear across multiple albums/events without duplicating bytes on disk, governed by per-album SHA-256 deduplication and reference-counted deletion.

---

## 2. Container Topology & 3-Zone Network Segmentation

All services run inside non-root Docker containers (`UID/GID 10101`, `no-new-privileges:true`, `cap_drop: [ALL]`, bounded `pids_limit`) segmented across **3 isolated Docker bridge networks** (`scphoto_edge`, `scphoto_app`, `scphoto_data`):

- **`scphoto_edge`**: External ingress only (TLS terminator / Cloudflare Tunnel ↔ Nginx).
- **`scphoto_app`**: Application routing tier (Nginx ↔ Next.js `web` & Go `api`). `web` cannot directly touch PostgreSQL, Worker, or AI containers.
- **`scphoto_data`**: Internal data & compute tier (Go `api`, Go+CUDA `worker`, PostgreSQL 16 `db`, Python GPU `face`). No ports are published to the host by default.

```mermaid
flowchart TD
    User["Web / Mobile / Tablet Clients"] --> Edge["TLS / Cloudflare Tunnel (scphoto_edge)"]
    Edge --> Nginx["Nginx Reverse Proxy (read_only, scphoto_edge + scphoto_app)"]

    Nginx -->|"Public & Admin SSR/SPA"| Web["Next.js 15.5.31 Standalone (scphoto_app)"]
    Nginx -->|"/api/v1/* (Rate-Limited)"| API["Go 1.23 REST API (scphoto_app + scphoto_data)"]
    Nginx -->|"Static WebP & X-Accel-Redirect"| SSD["SSD NVMe Layer (thumb / preview / originals_cache / logs)"]
    Nginx -->|"@fallback_hdd_originals"| HDD["HDD Cold Archive Layer (originals/photos)"]

    API -->|"mainPool (80) + logPool (12)"| DB[("PostgreSQL 16 (max_connections=300, scphoto_data)")]
    API -->|"X-Internal-AI-Token (Fail-Closed)"| Face["Python FastAPI AI Service: InsightFace + SigLIP + NSFW (scphoto_data)"]
    API -->|"Staging / ZIP / Quarantine"| SSD

    Worker["Go Worker + C++17 CUDA scphoto_gpu_proc + C scphoto-nvml-probe (scphoto_data)"] --> DB
    Worker -->|"GPU WebP + Write-Back Cache"| SSD
    Worker -->|"Sequential SHA-256 Verified Archiver"| HDD
    Face -->|"Read-Only Previews & Quarantine"| SSD
```

### Virtual Host Isolation at Nginx
- **Public Gallery Host (`gallery.example.org`)**: Serves gallery UI, `/api/v1/*` public endpoints, and blocks `/admin` with `404` and `/api/v1/admin/`, `/api/v1/uploads/`, `/api/v1/photographer/` with `403`.
- **Admin Portal Host (`admin.example.org`)**: Serves `/admin/*` and staff/upload APIs with mirrored rate limits and `proxy_request_buffering off` for streaming uploads.
- **Image CDN Host (`img.example.org`)**: Serves immutable hashed WebP thumbnails/previews (`Cache-Control: public, max-age=31536000, immutable`), strict security headers, HSTS, and AI scraper bot blocking.

---

## 3. End-to-End Request Lifecycle & Zero-Origin-Impact Read Path

### Gallery Browse & Search Flow
1. Browser requests `GET /api/v1/photos?...` → Nginx applies edge rate limiting and forwards to `scphoto_api`.
2. Go middleware stack runs in strict order: `RequestID` → `RealIP` (trusted proxy validation) → `Recover` → `CORS` → `Authenticate` (5s in-memory session cache; 60s for Monitor Accounts) → `Telemetry` → `AccessLog` → `ActivityLog` (async buffered).
3. `GalleryDownloadService` queries PostgreSQL using composite B-tree and `pg_trgm` GIN indexes (`000030`) + cached parallel `ComputeFacets` (`30s` TTL), returning lightweight JSON cards with BlurHash strings and CDN URLs.
4. Browser renders 3-stage progressive images directly from the Image CDN (Cloudflare edge / Nginx static SSD) — **Go API CPU stays around 1–3% even at hundreds of concurrent viewers**.

### Single Photo Original Download (`X-Accel-Redirect`)
1. Client requests `GET /api/v1/photos/{idOrCode}/download`.
2. `api` verifies publication flags (`event.is_published AND album.is_published AND visibility='public'`), increments download count, triggers automatic photo like, records SSD Hot Cache access (`media_hot_cache`), and returns empty body with:
   - `X-Accel-Redirect: /_internal_originals_cache/<sharded_rel_path>` (if currently hot on SSD) or `/_internal_originals/<sharded_rel_path>` (if on HDD).
   - `Content-Disposition: attachment; filename="..."` and full `security_headers.conf`.
3. Nginx intercepts the internal redirect and uses zero-copy `sendfile()` straight from kernel page cache to the client socket. If an SSD cached file was just evicted milliseconds earlier, Nginx transparently falls back to `@fallback_hdd_originals` — **zero 404s, zero Go RAM usage**.

---

## 4. Tiered Storage, Single-Copy Deduplication & SHA-256 Verified HDD Archiver

### Storage Layout Abstraction
| Layer | Host Env Variable | Container Mount | Contents & Workload |
| :--- | :--- | :--- | :--- |
| **Hot Tier (NVMe SSD)** | `HOST_SSD_MEDIA_ROOT` | `/srv/scphoto/media/` | `staging/`, `originals_cache/`, `thumb/`, `preview/`, `quarantine/submissions/`, `logs/`, `_system_log_backups/` |
| **Cold Tier (Enterprise HDD)** | `HOST_HDD_ORIGINALS_ROOT` | `/srv/scphoto/originals/photos/` | Sharded immutable originals (`aa/bb/<uuid>.<ext>`), `_issue_reports/` |

All relative paths follow a strict validated sharded format (`^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]+\\.[a-z0-9]+$`) enforced by `SafeJoin` to eliminate path traversal.

### Single-Copy Per-Album Deduplication (`000024`–`000025`)
- SHA-256 uniqueness is scoped **per album** (`idx_photos_album_file_hash`), not globally.
- If the exact same image bytes are uploaded into a second album/event, the worker detects an existing canonical photo with the same `file_hash` and reuses its `original_path`, `preview_path`, and `thumb_path` rather than duplicating disk files.
- When any photo is deleted or hidden, `PhotoRepo` checks reference counts (`COUNT(*) WHERE original_path = $1 AND id <> $2`) and only unlinks physical files from SSD/HDD when the last remaining database reference is removed.

### SHA-256 Verified Sequential HDD Archiver & Auto-Repair (`hdd_archiver.go`)
Because HDDs suffer severe throughput collapse under random parallel writes, uploads land on SSD (`originals_cache`) first and are migrated to HDD by a **single-threaded sequential `HDDArchiver`**.

```mermaid
flowchart LR
    SSD["SSD originals_cache"] --> Check{"HDD copy exists?"}
    Check -->|No| Copy["Sequential Copy -> .archtmp + fsync()"]
    Copy --> Readback["Readback .archtmp SHA-256 & exact Size == SSD"]
    Readback -->|Match| Rename["Atomic os.Rename -> HDD final"]
    Check -->|Yes| Verify["Verify HDD Size + Full SHA-256 == SSD == DB file_hash"]
    Verify -->|Match| Evict["Safe Unlink SSD copy"]
    Verify -->|"Corrupted / Truncated / Bit-Flipped"| Repair["Auto-Repair HDD from SSD via Copy + Readback"]
    Repair --> Evict
    Rename --> Verify
```

**Safety Invariants Enforced by Code & Unit Tests (`hdd_archiver_test.go`):**
- Never trusts `hddSize > 0` alone — always computes full streaming SHA-256 + exact byte size on both SSD and HDD.
- If DB `file_hash` is known and the SSD copy itself disagrees with DB metadata, the archiver **refuses** to overwrite HDD or delete SSD, raising an error for inspection.
- If an existing HDD file is truncated or bit-flipped (even with identical byte size), the archiver automatically repairs HDD from the verified SSD copy before freeing SSD space.

### Smart 30/90-Day SSD Hot Cache (`media_hot_cache`, `000026`)
- Tracks weighted access scores (`view = 1.0`, `download = 2.0`) per original path.
- Frequently downloaded originals are promoted from HDD onto SSD `originals_cache` so viral event photos serve at NVMe speed without waking HDD heads.
- Background sweep automatically evicts SSD cache copies untouched for 30/90 days (or under SSD space pressure) — strictly after `HDDArchiver` verifies the canonical HDD copy.

---

## 5. GPU-Accelerated Media Pipeline (C++17 CUDA + Go Worker + Pure-C NVML)

### Native Binaries (`native/gpu-worker/`)
1. **`scphoto_gpu_proc` (C++17 + CUDA 12.6 + nvJPEG + `libwebp`)**:
   - Decodes camera JPEGs directly into GPU VRAM via `nvJPEG`, applies EXIF orientation rotation, runs high-quality area-averaging downscaling CUDA kernels to generate both **Preview** (e.g., `2048px`) and **Thumbnail** (e.g., `480px`) renditions in parallel, encodes WebP via `libwebp`, and writes outputs directly to SSD.
   - Enforces strict decompression bomb caps (`20,000px` dimension / `150 MP` pixel cap) before allocation.
   - Automatically falls back to Go + `libvips` (`VIPS_DISC_THRESHOLD=100m`) for non-JPEG formats (PNG, HEIC) or environments without an NVIDIA GPU.
2. **`scphoto-nvml-probe` (Pure C + `libnvidia-ml`)**:
   - Dynamically loads `libnvidia-ml.so.1` via `dlopen` (`< 1 ms` execution, zero Python/shell overhead) to sample live GPU utilization %, VRAM used/total MiB, and temperature °C for container telemetry.

### Worker Processing Pipeline (`worker_pipeline.go`)
1. Reads staged original, computes SHA-256, checks per-album & global canonical deduplication.
2. Parses EXIF metadata (camera model, lens, ISO, shutter, aperture, focal length, `taken_at`) while **stripping GPS coordinates and sensitive device serials** from public renditions.
3. Generates BlurHash placeholder string + WebP Thumbnail & Preview on GPU.
4. Writes original to SSD `originals_cache` (or directly to HDD if SSD free space `< 10 GiB`).
5. Commits photo status `'ready'` and job status `'done'` atomically inside a **lease-fenced PostgreSQL transaction**.

---

## 6. Database Architecture, Dual Connection Pools & Job Queue Lease Fencing

### Dual Pool Isolation (`cmd/api/main.go`)
- PostgreSQL runs tuned with `max_connections = 300`, `statement_timeout`, and `idle_in_transaction_session_timeout`.
- **`mainPool` (80 connections)**: Dedicated to live user reads, auth, downloads, uploads, and admin mutations.
- **`logPool` (12 connections)**: Strictly isolated for async `ActivityLogService`, `TelemetryService` hourly flushes, and `media_hot_cache` updates — ensuring analytics traffic spikes **never starve** live gallery reads.

### Worker Queue Lease Fencing (`pg_queue.go`, `job_repo.go`, `photo_repo.go`)
A subtle distributed-systems race occurs when a worker stalls long enough for `RecoverStuckJobs` to re-queue a job, another worker claims and processes it, and the old stalled worker wakes up and tries to overwrite the row.

SC Gallery prevents this with strict **Fencing Tokens `(locked_by, attempts)`**:
1. `ClaimNextJob` uses `SELECT ... FOR UPDATE SKIP LOCKED`, increments `attempts = attempts + 1`, and writes `locked_by = workerID`.
2. Periodic `Heartbeat(ctx, jobID, workerID, attempts)` updates `locked_at = NOW()` **only** `WHERE id = $1 AND status = 'processing' AND locked_by = $2 AND attempts = $3`. If `RowsAffected() == 0`, the runner immediately cancels `jobCtx` with `domain.ErrJobLeaseLost`.
3. `MarkReadyWithJobDone`, `MarkDuplicateDeleted`, and `MarkRetryOrFailed` all verify the `image_jobs` lease **first** inside the PostgreSQL transaction; if lost, the transaction rolls back cleanly with `ErrJobLeaseLost`, and the stale worker leaves the staging file untouched for the legitimate owner.
4. `RecoverStuckJobs` uses a CTE (`SELECT COUNT(*) FROM updated_jobs`) to report exact recovery counts across both retried and permanently failed jobs.

---

## 7. Bulk ZIP Streaming (`StreamBulkZIP`) & Resumable Chunked ZIP Ingestion

### A. Zero-RAM Bulk ZIP Download (`gallery_download_service.go`)
1. Protected by a dedicated **HDD Concurrency Semaphore (`zipSem`)** with 15-second acquisition timeout and per-file `45s` write deadlines against Slowloris attacks.
2. **Pre-Flight File Verification**: Before sending `HTTP 200`, resolves and stats every requested photo across SSD cache and HDD. If **zero** files are readable, returns a clean JSON error `503 ZIP_FILES_UNAVAILABLE` instead of a broken empty ZIP.
3. **Transparent Partial Headers & In-ZIP Manifest**: Emits `X-ZIP-Total-Requested`, `X-ZIP-Included-Count`, and (if any file is unavailable) `X-ZIP-Skipped-Count` + `X-ZIP-Partial: 1`, and embeds `_MISSING_FILES_REPORT.txt` inside the archive listing every skipped photo's `ShortCode`.
4. **No Fake Success on Mid-Stream Failure**: Streams originals in ZIP Store Mode (Level 0, zero CPU recompression). If a read/write error or client disconnect interrupts mid-entry, it returns `ErrZIPStreamAborted` **without** writing a misleading valid ZIP central directory footer (`zw.Close()` is skipped) and **without** appending JSON onto the binary stream.
5. **Post-Stream Accurate Accounting**: `IncrementDownloadCount`, auto-like (`EnsureLikedBatch`), hot-cache promotion, and telemetry run **only after streaming** and **only for `succeededIDs`** that were written completely.

### B. Super Admin Resumable Chunked ZIP Upload (`zip_upload_service.go`)
- Supports up to **20 GiB** archives, **10,000 entries**, and **30 GiB** extracted payload cap with fail-closed SSD free-space verification (`>= 2× archive size + 512 MiB`).
- **Per-Chunk Integrity**: `UploadChunk` computes streaming SHA-256 on every chunk, validates optional `X-Chunk-SHA256` request headers, and writes a `.sha256` sidecar file per chunk. Before assembly, every chunk is re-hashed and verified against its sidecar.
- **Multi-Instance Atomic State Transition**: `CompleteSession()` executes an atomic DB claim (`UPDATE zip_upload_sessions SET status = 'assembling' WHERE id = $1 AND status = 'uploading'`) so two API instances behind a load balancer can **never** double-extract the same session.
- **ZIP-Slip & Full CRC-32 Verification**: Never trusts internal ZIP paths as filesystem targets, and reads every extracted entry to full EOF into a temp file before ingestion so Go's `archive/zip` verifies the full **CRC-32 checksum (`zip.ErrChecksum`)** on every single image.

---

## 8. AI Engine: 3-Angle Face-Lock, 300+ Multilingual Vision AI & NSFW Moderation

Runs inside `face-service` (Python 3.12 + FastAPI + CUDA / automatic CPU fallback) on `scphoto_data` only.

### Internal Security (`_verify_internal_token`)
- **Fail-Closed Token Enforcement**: In non-development environments, if `AI_INTERNAL_TOKEN` is unset, all protected endpoints return `HTTP 503`. Missing/mismatched `X-Internal-AI-Token` headers return `HTTP 403` via constant-time `hmac.compare_digest`.
- **Minimal Unauthenticated `/health`**: Unauthenticated liveness probes (used by Docker `HEALTHCHECK`) receive **only** `{"status": "ok"|"loading", "ready": true|false}`. Internal model names, GPU devices, and provider inventory are returned **only** when a valid `X-Internal-AI-Token` is presented.

### Subsystem 1 — 3-Angle AI Face Search & PDPA Face-Lock
- **Model**: InsightFace `buffalo_l` (SCRFD detector + 512-dim L2-normalized ArcFace embeddings).
- **3-Angle Fusion**: Accepts 1–3 angles (`front`, `left`, `right`) strictly in RAM (`POST /extract-upload-multi`, max `15 MiB`, max `30 MP`), verifies cross-angle consistency (`>= 0.28`), and fuses them into a weighted L2-normalized centroid (`front` weighted highest) for superior side-profile recall.
- **In-Memory Cosine Index**: Go `FaceService` keeps all indexed face vectors in RAM for `< 20 ms` vectorized cosine search across `200,000+` faces, returning bounding boxes for circular face highlighting + confidence %.
- **Anti-Stalking Face-Lock**: 1 account = 1 owner face anchor (`>= 0.35` similarity required to update), strict change quotas (`1/7d`, `2/30d`, including `pdpa_delete` accounting), auto-ban at 4 mismatch strikes, and an isolated Super Admin Developer Mode toggle for council testing.

### Subsystem 2 — 300+ Multilingual Vision AI (`vision_taxonomy.py`)
- **Model**: `google/siglip-base-patch16-256-multilingual` (`use_safetensors=True`, GPU FP16 batching).
- **315-Concept Hierarchical Taxonomy**: 185 curated school/event categories across 15 macro-groups + 120 open-vocabulary AI auto-discovered concepts + 10 mood/lighting/color tags.
- **Immediate Cache Eviction**: Hiding/deleting photos, albums, or events immediately evicts vectors from both Face and Vision in-memory caches.

### Subsystem 3 — Local Two-Layer NSFW Pre-Screening
- External contributor uploads (`/submit/[slug]`) are quarantined in `quarantine/submissions/` (unmounted in Nginx) and screened locally via `Falconsai/nsfw_image_detection` (ViT) + Multilingual SigLIP safety prompts. Flagged images are blurred in `/admin/submissions` until reviewed by admins.

---

## 9. Search Engine: Hybrid Semantic + Exact `pg_trgm` GIN Indexes & Cached Facets

1. **Multilingual Hybrid Scoring**: Combines SigLIP 768-dim text-to-image cosine similarity (z-score normalized + relative peak filtering) with exact PostgreSQL lexical matching across AI tags, summary captions, album titles, event titles, camera models, and short codes.
2. **Exact `pg_trgm` GIN Indexes (`000030_trgm_search_indexes.up.sql`)**:
   - Enables PostgreSQL `pg_trgm`, adds a generated stored `photo_vision_index.search_blob` column, and builds 5 GIN trigram indexes (`idx_pvi_search_blob_trgm`, `idx_photos_short_code_trgm`, `idx_photos_camera_model_trgm`, `idx_albums_title_trgm`, `idx_events_title_trgm`).
   - Eliminates full sequential table scans on `%keyword%` `ILIKE` searches — cutting P95 search latency from `~1,225 ms` down to `~45 ms` cold (`< 1 ms` cached) with **100% identical exact match accuracy**.
3. **Parallel Cached Facets (`ComputeFacets`)**: Executes event, album, date, hour-histogram, photographer, orientation, and AI category aggregations concurrently with a `30s` TTL cache.
4. **Classroom / Student-ID Privacy Guard**: Automatically detects queries resembling classroom numbers or student IDs and informs users that no personal student roster data is stored in the gallery.

---

## 10. Authentication, RBAC, Session Invalidation & Defense-in-Depth Security

- **Google OAuth 2.0 Hardening (`auth_service.go`, `000031`)**:
  - Random `state`, `nonce`, and **PKCE S256** (`verifier` + `challenge`) wrapped in an HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Lax` cookie with a strict 10-minute lifetime.
  - Callback clears the state cookie immediately **and** atomically consumes `SHA-256(state)` in PostgreSQL (`oauth_consumed_states` with `ON CONFLICT DO NOTHING`) to guarantee **server-side one-time use** even across multiple API instances (`403 OAUTH_STATE_REPLAYED`).
- **Sessions, CSRF & Instant Revocation**:
  - Session tokens and CSRF secrets are stored solely as keyed HMAC-SHA256 digests and verified in constant time (`security.SecureEqualBytes`).
  - Short `5s` session cache TTL for standard accounts (`60s` for zero-DB wall Monitor Accounts).
  - Updating a user's role calls `InvalidateUserSessions(userID)` immediately; deactivating an account (`is_active=false`) calls `RevokeUserSessions(ctx, userID)` to revoke all DB sessions **and** evict cache entries instantly.
- **4-Tier RBAC**: `student` < `photographer` < `admin` < `super_admin`, with immutable root super-admin lock and strict peer/higher-rank protection.
- **Rate Limiting**: Distinct token-bucket limiters per risk profile (`gallery`, `auth`, `zip`, `takedown`, `faceSearch`, `errorReport`, `trackReport`, `videoChunk`, `me`, `rewardsSync`, `upload`, `extSubmit`) paired with Nginx edge rate/connection limits. *(Note: Go limiters are fast per-instance in-memory buckets; multi-node horizontal deployments can back them with Redis or enforce shared limits at the edge load balancer.)*
- **Frontend Security**: Running **Next.js `15.5.31`** (December 15 security patch addressing 8 CVEs), fail-closed `RequireSameOrigin`, strict CSP sandboxing on user-uploaded report/submission attachments, and HMAC-signed guest visitor cookies (`scphoto_vid`).

---

## 11. Issue Reporting, Guest Ticket Tracking & Auto Error Monitor

- **48-Bit Collision-Resistant Ticket Codes**: Generated from 6 cryptographically random bytes (`12` uppercase hex chars, e.g. `REP-A1B2C3D4E5F6`) with up to 5 automatic retries on PostgreSQL unique constraint violation (`23505`).
- **Guest-Safe Ticket Tracking (`POST /api/v1/reports/track`)**:
  - Every manual submission generates a 12-character unambiguous secret `tracking_token` (~60 bits entropy, e.g. `ABCD-EFGH-2345`), displays it **once** to the reporter, and stores only `SHA-256` in `issue_reports.tracking_token_hash`.
  - Guests (and logged-in users) can track ticket status and admin replies on `/report?tab=track` via constant-time hash verification. Returns a PII-free status view and a **uniform `404`** on both missing tickets and invalid tokens to prevent ticket enumeration.
- **DB-Backed Chunked Video Uploads (`report_video_sessions`, `000031`)**:
  - Supports up to 300 MB / 7-minute screen recordings in 16 MB chunks, persisted in PostgreSQL (`report_video_sessions`) with atomic `DELETE ... WHERE completed = TRUE RETURNING ...` consumption so uploads survive API restarts and multi-instance load balancing.
- **Separated `technical_details` Diagnostics Field**:
  - Standard `title` and `description` pass through the strict Dual-Layer profanity/spam/code-injection filter, while the optional `technical_details` field allows pasting error logs, SQL/JS messages, or stack traces (control-char stripped, capped at 4,000 chars, admin-only visibility).
- **Resilient `AutoErrorReporter` (`auto-error-reporter.tsx`)**:
  - Captures uncaught runtime errors, unhandled rejections, and API `5xx` failures.
  - Marks fingerprints in `sessionStorage` **only after `res.ok`**, retries transient network/5xx/429 failures up to 2× with backoff (`1.5s`, `3.5s`), aggregates overflow errors beyond the 4/session cap into a compact digest, and redacts **emails, JWTs, `Authorization`/`Bearer`/`Cookie`/`X-CSRF-Token`/`X-Internal-AI-Token` headers, secret query params, internal Docker hostnames (`scphoto_*`), and private IPv4 ranges** before transmission.

---

## 12. Engagement, Rewards Vault, `For You` Feed & 90-Day SSD Observability

- **Auto-Like on Download & Rewards Engine (`000029`)**:
  - Every successful single or bulk ZIP download automatically likes the photo(s).
  - 24 tiered achievements (`Bronze` → `Mythic`) tracking views (`100` → `50,000+` → full gallery), likes, saves, downloads, IG Story shares, and AI searches with sequential `#X` unlock rank, live rarity %, 15-day guest cookies (auto-merged on login), anti-cheat rate-limited sync (`rewardsSyncRL`), 1080×1920 IG Story PNG export, and unified photographer/uploader awards (`/admin/rewards`).
- **Personalized `For You` Feed (`sort=for_you`)**: Scores photos using per-user event/album/category/photographer affinity tables (`user_feed_affinity`) blended with freshness and diversity jitter so scrolling stays engaging.
- **Zero-Loss Telemetry & 90-Day SSD Activity Logs**:
  - Client-side beacon batching (`/api/v1/telemetry/events`) reduces Origin write pressure by ~10×.
  - If a transient DB error occurs during periodic flushing, `TelemetryService.MergeHourlyDelta` and `ActivityLogService.RetainFailedLogBatch` (capped at `2,000` entries) retain unsaved deltas/logs for the next flush cycle instead of dropping metrics.
  - Every 6 hours (or on demand), logs are exported to SSD as SHA-256 verified `.jsonl.gz` archives before pruning rows older than 90 days.
  - **Container-Accurate Metrics**: `/admin` and `/admin/health` (default `1h`) read actual Docker cgroup v2/v1 CPU & RAM limits for `scphoto_api` and `scphoto_worker`, live NVIDIA GPU stats via `scphoto-nvml-probe`, and full network RX/TX throughput.
  - **Zero-DB Monitor Mode**: Persistent toggleable wall-monitor mode serves live visitor counts strictly from in-memory counters with **0 PostgreSQL queries**.

---

## 13. Database Schema Evolution (`000001`–`000031`)

All migrations are embedded inside `scphoto-api` and automatically executed in order on startup:

| Range | Key Tables & Capabilities |
| :--- | :--- |
| `000001`–`000009` | Core schema (`users`, `sessions`, `events`, `albums`, `photos`, `image_jobs`, `takedown_requests`, `announcements`, `audit_logs`, `notifications`, `site_settings`, user profiles & photographer credits) |
| `000010`–`000016` | Hourly telemetry stats, 90-day `activity_logs` & `activity_log_backups`, `zip_upload_sessions`, `photo_likes`, `photo_favorites`, `user_activity_history`, `event_drop_alerts` |
| `000017`–`000021` | `photo_faces`, `user_face_profiles`, `face_search_audit` (Face-Lock), `issue_reports` & `issue_report_attachments`, `photo_vision_index` (Multilingual SigLIP) |
| `000022`–`000023` | `user_notification_preferences`, `external_upload_links` & `external_submissions` (quarantined moderation queue + AI NSFW screening) |
| `000024`–`000026` | Per-album SHA-256 dedup & single-copy canonical storage, `media_hot_cache` (30/90-day SSD hot cache), worker queue tuning |
| `000027`–`000029` | Vision AI 300+ taxonomy versioning, 3-angle `user_named_face_profiles` + Dev Mode, `user_activity_counters`, `user_reward_unlocks`, `user_feed_affinity` (`For You`) |
| `000030` | `pg_trgm` extension, stored `photo_vision_index.search_blob`, and 5 exact GIN trigram search indexes |
| `000031` | `oauth_consumed_states` (one-time OAuth replay defense), `issue_reports.tracking_token_hash` & `technical_details`, and persistent DB-backed `report_video_sessions` |

See [`backend/migrations/README.md`](./backend/migrations/README.md) for the exact per-file migration table.

---

## 14. Source-Available Licensing Clarification (Why This Is Not OSI Open Source)

This repository is publicly published under the **[PolyForm Noncommercial License 1.0.0](./LICENSE)** (**Source-Available**).

- **Why it is NOT OSI-Approved "Open Source":** Under Section 6 of the [Open Source Definition](https://opensource.org/osd) (*No Discrimination Against Fields of Endeavor*), an OSI-approved Open Source license cannot forbid commercial use. Because SC Gallery restricts commercial exploitation to protect the author's independent engineering work while keeping it 100% free for education and non-profits, it is legally classified as **Source-Available (Non-Commercial)** rather than OSI Open Source.
- **Permitted Free Uses (No Written Permission Needed):**
  - Personal learning, academic research, code auditing, and bug-fix contributions.
  - Self-hosted production deployment by **schools, student councils, universities, student clubs, foundations, and non-profit organizations**.
- **Prohibited Without a Separate Written Commercial License:**
  - Any for-profit or commercial use, including SaaS hosting, paid event/studio photo delivery for paying clients, reselling or bundling into commercial products, or internal deployment by for-profit companies.
  - Removing or altering copyright headers, attribution notices, or the `LICENSE` file.
- **Warranty Disclaimer ("AS IS"):** This Beta release is provided strictly **"AS IS"** without warranty of any kind, express or implied. The author is not liable for data loss, downtime, or deployment issues across third-party environments.
- **Commercial Licensing Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site) | [github.com/Choke7850](https://github.com/Choke7850)
