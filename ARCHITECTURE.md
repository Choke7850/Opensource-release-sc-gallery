# System Architecture

**SC Gallery — Open-Source / Source-Available Edition**  
**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## 1. High-Level Container Architecture

The platform is composed of 6 decoupled services running over an isolated internal Docker bridge network (`scphoto_internal`). No internal database, API, worker, or AI ports are exposed publicly; all external traffic enters through Nginx (or an external reverse proxy/ingress of your choice).

```mermaid
flowchart TD
    Client["Web / Mobile Client"] --> Proxy["Nginx Reverse Proxy"]
    Proxy -->|"Public & Admin UI"| Web["Next.js 15 Frontend (web)"]
    Proxy -->|"/api/v1/*"| API["Go REST API (api)"]
    Proxy -->|"Static WebP & X-Accel-Redirect"| Media["Media & Archive Volumes"]
    API --> DB[("PostgreSQL 16 (db)")]
    API -->|"Internal Face Extract"| Face["Python InsightFace Service (face)"]
    Worker["Go Media Worker (worker)"] --> DB
    Worker --> Media
    Face -->|"Read-Only Previews"| Media
```

---

## 2. Core Data Flows

### A. Photo Upload & Processing Pipeline
1. **Standard Multi-File or Resumable `.ZIP` Upload**: Photographers or Super Admins upload original JPEG/PNG/HEIC images (or chunked 32 MB `.zip` archives) to `api`, which validates MIME/magic bytes and writes raw files to the staging directory.
2. **Database Job Enqueue**: `api` records a photo row (`processing_status = 'pending'`) and enqueues a job in `image_jobs`.
3. **Async Media Worker**: `worker` claims pending jobs with `FOR UPDATE SKIP LOCKED`, strips GPS/sensitive EXIF metadata, generates WebP thumbnail & preview renditions, computes BlurHash, moves the untouched original into sharded archive storage, and marks the photo `ready`.
4. **Automatic Event Drop Alerts & Notifications**: Upon completion, `api` dispatches batch notifications and emails to any users subscribed to that event's Drop Alert.

### B. AI Face Indexing & PDPA-Safe Search Pipeline
1. **One-Time Background Indexing**: A background goroutine inside `api` polls unindexed `ready` photos and sends their relative preview path to `face` (`POST /extract-path`).
2. **Vector Storage & In-Memory Index**: `face` detects faces using InsightFace (`buffalo_l`) and returns L2-normalized 512-dimensional float vectors. `api` stores these vectors in `photo_faces` (`BYTEA`, 2048 bytes per face) and maintains an in-memory cache for sub-20ms cosine similarity search.
3. **RAM-Only Selfie Search**: When a consented authenticated user submits a selfie (`POST /api/v1/face/search`), the image bytes are streamed to `face` (`POST /extract-upload`) strictly in RAM without ever touching disk, matched against the in-memory vector index, and discarded immediately.

### C. 90-Day Comprehensive Observability & Automated Backup
1. **Zero-Overhead Request & Event Capture**: `ActivityLog` middleware pushes structured events into a non-blocking buffered channel (capacity 4096) flushed in batches via PostgreSQL `COPY` (`pgx.CopyFrom`).
2. **Automated Archival & Retention**: Every 6 hours (or on demand from `/admin/health`), `ActivityLogService` streams logs into gzip-compressed `.jsonl.gz` archives with SHA-256 verification and prunes database rows older than 90 days only after backup confirmation.

---

## 3. Storage Layout Abstraction

Storage paths are completely configurable via `.env`:
- `HOST_SSD_MEDIA_ROOT` -> `/srv/scphoto/media/{staging,thumb,preview,quarantine}` (fast random-read layer for WebP delivery and upload staging)
- `HOST_HDD_ORIGINALS_ROOT` -> `/srv/scphoto/originals/photos` (high-capacity archive layer for full-resolution originals and compressed log backups)

Both variables can point to separate physical drives or subdirectories on a single volume depending on your deployment environment.
