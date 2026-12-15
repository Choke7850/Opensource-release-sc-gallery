# System Architecture

**SC Gallery — Open-Source / Source-Available Edition (`v2.8.5`)**  
**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## 1. High-Level Container & 3-Zone Network Architecture

The platform is composed of 6 decoupled services segmented across 3 isolated Docker bridge networks (`scphoto_edge`, `scphoto_app`, `scphoto_data`). Edge and frontend containers cannot communicate directly with PostgreSQL, the media worker, or the AI microservice; all external traffic enters through Nginx.

```mermaid
flowchart TD
    Client["Web / Mobile Client"] --> Proxy["Nginx Reverse Proxy (scphoto_edge + scphoto_app)"]
    Proxy -->|"Public & Admin UI"| Web["Next.js 15 Frontend (scphoto_app)"]
    Proxy -->|"/api/v1/*"| API["Go REST API (scphoto_app + scphoto_data)"]
    Proxy -->|"Static WebP & X-Accel-Redirect"| Media["SSD Cache & HDD Archive Volumes"]
    API --> DB[("PostgreSQL 16 (scphoto_data)")]
    API -->|"Face, Vision & NSFW AI"| Face["Python InsightFace + SigLIP + ViT NSFW Service (scphoto_data)"]
    Worker["Go Media Worker + Sequential HDD Archiver (scphoto_data)"] --> DB
    Worker --> Media
    Face -->|"Read-Only Previews & Quarantine"| Media
```

---

## 2. Core Data Flows

### A. High-Throughput Upload, SSD Write-Back Cache & Sequential HDD Archiver
1. **Pre-Upload Review & Upload**: Photographers review staged images in `UploadStagingPreview` (`/admin/upload`) or Super Admins upload resumable 32 MB chunked `.zip` archives. `api` validates MIME/magic bytes and streams raw files into SSD `staging`.
2. **Database Job Enqueue**: `api` inserts a photo row (`processing_status = 'pending'`) and enqueues a job in `image_jobs`.
3. **Parallel SSD Processing (`WorkerPipeline`)**: `worker` claims jobs via `FOR UPDATE SKIP LOCKED`, checks SHA-256 deduplication, strips GPS/sensitive EXIF, generates WebP thumbnail & preview renditions + BlurHash via `libvips`, writes the validated original into SSD `originals_cache` (falling back to HDD only if SSD free space < 10 GiB), commits `ready`, and deletes `staging`.
4. **Single-Threaded Sequential HDD Archiving (`HDDArchiver`)**: A dedicated background goroutine inside `worker` streams cached originals sequentially (1 MiB buffer + `fsync` + size check) from SSD `originals_cache` to the archive HDD before removing the SSD copy — preventing HDD head contention during 10+ concurrent uploads.
5. **Zero-404 Download Delivery**: Single downloads use Nginx `X-Accel-Redirect` to `/_internal_originals_cache/` with automatic `error_page 404 = @fallback_hdd_originals` fallback to `/_internal_originals/`; Bulk ZIP streaming checks SSD cache first with transparent HDD fallback.

### B. AI Face-Lock Search & Multilingual Vision AI Pipeline
1. **InsightFace (`buffalo_l`) + Face-Lock**: Background indexing extracts 512-dimensional face vectors into `photo_faces` for sub-20ms in-memory cosine similarity search. Authenticated users must accept PDPA/Age 13+ consent (`2026-12-v2`) and are protected by 1-account-1-face anchoring, 7d/30d update quotas, and auto-ban at 4 mismatch strikes.
2. **Multilingual Vision AI (`google/siglip-base-patch16-256-multilingual`, `use_safetensors=True`)**: Automatically classifies each photo into a 43-tag / 10-category school-life taxonomy + 768-dim semantic embeddings (`photo_vision_index`) powering Hybrid Thai/English semantic + keyword search.
3. **Local AI NSFW Pre-Screening & External Moderation Queue**: External contributor uploads via `/submit/[slug]` are quarantined in `quarantine/submissions/` (never exposed via Nginx), scanned locally on GPU/CPU by `Falconsai/nsfw_image_detection` + Multilingual SigLIP (`/vision/moderate-submission`), blurred in `/admin/submissions` when flagged, and promoted atomically into `staging` + `photos` + `image_jobs` only upon council approval (with optional AI auto-categorized album creation and contributor credit disclosure controls).
4. **Instant Cache Eviction**: Hiding or deleting photos, events, or albums immediately evicts vectors from in-memory Face and Vision caches.

### C. 90-Day Comprehensive Observability, Issue Reporting & Automated Backup
1. **Clean Telemetry Separation**: Public API P95 latency and active visitor congestion metrics exclude admin traffic and long-running binary uploads/ZIP streams so uploads never trigger false congestion alerts.
2. **Automated Archival & Retention**: Every 6 hours (or on demand), `ActivityLogService` streams logs into gzip-compressed `.jsonl.gz` archives with SHA-256 verification and prunes rows older than 90 days strictly after backup confirmation.
3. **Issue Reporting & Dual-Layer Content Filtering**: Supports manual/urgent reports, 16 MB chunked video uploads (up to 300 MB / 7 min), automatic client error capture (`AutoErrorReporter`), and identical frontend + backend profanity/spam/code filtering.

---

## 3. Storage Layout Abstraction

Storage paths are configurable via `.env`:
- `HOST_SSD_MEDIA_ROOT` -> `/srv/scphoto/media/{staging,originals_cache,thumb,preview,quarantine}` (high-IOPS SSD layer for upload staging, write-back original cache, and WebP delivery)
- `HOST_HDD_ORIGINALS_ROOT` -> `/srv/scphoto/originals/photos` (high-capacity archive layer for sequentially archived full-resolution originals and compressed log backups)
