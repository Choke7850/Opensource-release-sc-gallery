# System Architecture

**SC Gallery — Open-Source / Source-Available Edition (`v3.0.1`)**  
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
    Worker["Go Media Worker + C++/CUDA GPU Proc + NVML Probe (scphoto_data)"] --> DB
    Worker --> Media
    Face -->|"Read-Only Previews & Quarantine"| Media
```

---

## 2. Core Data Flows

### A. High-Throughput Upload, SSD Write-Back Cache & Sequential HDD Archiver
1. **Pre-Upload Review & Upload**: Photographers review staged images in `UploadStagingPreview` (`/admin/upload`) or Super Admins upload resumable 32 MB chunked `.zip` archives. `api` validates MIME/magic bytes and streams raw files into SSD `staging`.
2. **Database Job Enqueue**: `api` inserts a photo row (`processing_status = 'pending'`) and enqueues a job in `image_jobs`.
3. **Parallel GPU CUDA Processing (`WorkerPipeline` + `scphoto_gpu_proc`)**: `worker` claims jobs via `FOR UPDATE SKIP LOCKED` with adaptive backpressure, enforces per-album SHA-256 deduplication with single-copy canonical file sharing (reference-counted deletion), decodes & downscales images directly on NVIDIA CUDA/nvJPEG (`scphoto_gpu_proc`) with automatic `libvips` fallback, strips GPS/EXIF, writes WebP preview/thumb + original cache on SSD, and reports live NVML GPU + cgroup telemetry via `scphoto-nvml-probe`.
4. **Sequential HDD Archiving & Smart 30/90-Day SSD Hot Cache**: A single-threaded `HDDArchiver` streams originals sequentially to HDD, while `media_hot_cache` automatically promotes frequently viewed/downloaded originals back onto SSD and evicts cold files untouched for 30/90 days.
5. **High-Concurrency DB & Zero-404 Delivery**: PostgreSQL runs with `max_connections = 300` and an isolated `logPool` for buffered activity/telemetry writes so reads and uploads never contend. Single downloads use Nginx `X-Accel-Redirect` to `/_internal_originals_cache/` with automatic `@fallback_hdd_originals` fallback.

### B. 3-Angle AI Face-Lock, 300+ Vision AI & Personalized `For You` / Rewards Engine
1. **InsightFace (`buffalo_l`) + 3-Angle Face-Lock**: Supports 1–3 angle enrollment (`POST /extract-upload-multi`) fused into a weighted 512-dim centroid, sub-20ms cosine search with circular face overlay & confidence %, strict PDPA Face-Lock, and a strictly 2-email Super Admin Dev Mode toggle.
2. **300+ Multilingual Vision AI (`google/siglip-base-patch16-256-multilingual`, `use_safetensors=True`)**: Classifies photos across 315 concepts (185 curated categories + 120 open-vocabulary AI auto-discovered categories + 10 mood/color tags) via GPU FP16 batching (`POST /vision/analyze-batch`) powering hybrid z-score semantic search and classroom-query privacy warnings.
3. **My Rewards Vault & `For You` Feed (`000029`)**: Tracks 24 achievements (100–50,000+ & full-gallery views, likes, saves, downloads, IG Story shares, AI searches) with sequential `#X` rank, rarity %, 15-day guest cookies, anti-cheat rate-limited sync, unified photographer/uploader awards, and personalized `sort=for_you` feed scoring.
4. **Local AI NSFW Pre-Screening & External Moderation Queue**: External contributor uploads via `/submit/[slug]` are quarantined in `quarantine/submissions/`, scanned locally by `Falconsai/nsfw_image_detection` + Multilingual SigLIP (`/vision/moderate-submission`), blurred when flagged, and promoted atomically upon council approval.
5. **Instant Cache Eviction**: Hiding or deleting photos, events, or albums immediately evicts vectors from in-memory Face and Vision caches.

### C. 90-Day SSD Observability, Monitor Mode & Issue Reporting
1. **True Container & GPU Observability**: `/admin` and `/admin/health` (default `1h`) display exact SC-Photo Container cgroup CPU/RAM, live NVIDIA GPU NVML metrics, RX/TX traffic, and split `/admin/ai` & `/admin/ai-stats` analytics.
2. **Zero-DB Monitor Mode**: Privileged council accounts can toggle persistent Monitor Mode On/Off to observe live visitors all day with `0 DB` queries.
3. **Automated SSD Archival & Retention**: Every 6 hours (or on demand), `ActivityLogService` streams logs into SSD-backed `.jsonl.gz` archives with SHA-256 verification and prunes rows older than 90 days strictly after backup confirmation.

---

## 3. Storage Layout Abstraction

Storage paths are configurable via `.env`:
- `HOST_SSD_MEDIA_ROOT` -> `/srv/scphoto/media/{staging,originals_cache,thumb,preview,quarantine}` (high-IOPS SSD layer for upload staging, write-back original cache, and WebP delivery)
- `HOST_HDD_ORIGINALS_ROOT` -> `/srv/scphoto/originals/photos` (high-capacity archive layer for sequentially archived full-resolution originals and compressed log backups)
