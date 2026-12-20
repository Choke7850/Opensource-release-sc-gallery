# Release Notes — SC Gallery `v3.0.1.4-beta` (Public Beta — Data Integrity, Security Hardening, Guest Ticket Tracking, Bulk ZIP Integrity & Complete Architecture Handbook)

**Release Date:** 2026-12-20  
**Tag:** `v3.0.1.4-beta` (**Public Beta**)  
**Edition:** **Source-Available / Non-Commercial** *(Not OSI-approved Open Source — see Licensing section below)*  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

> **Beta & Multi-Environment Notice:** This public release is in **Beta**. Edge-case bugs or installation differences may occur across operating systems (Linux/Windows/macOS), Docker Engine versions, NVIDIA CUDA driver versions, filesystem permissions (`UID/GID 10101`), storage layouts, or reverse-proxy/tunnel setups. Always validate in staging and back up data before upgrading production.

---

## What's New in `v3.0.1.4-beta`

### 1. Storage Integrity, Worker Fencing & Zero-Loss Telemetry
- **SHA-256 Verified HDD Archiver & Auto-Repair (`hdd_archiver.go`)**: Replaced `size > 0` checks with exact byte size + full streaming SHA-256 + DB `file_hash` + post-write disk readback verification before ever unlinking SSD originals. Corrupted or truncated HDD copies are automatically repaired from SSD.
- **Worker Job Lease Fencing (`pg_queue.go`, `job_repo.go`, `photo_repo.go`)**: Enforced `(id, status='processing', locked_by, attempts)` fencing on heartbeats, retries, and ready/duplicate completions with immediate `ErrJobLeaseLost` cancellation and accurate `RecoverStuckJobs` reporting.
- **Zero-Loss Telemetry & Activity Logs**: Added `MergeHourlyDelta` and `RetainFailedLogBatch` (bounded cap) so transient DB hiccups retain unsaved deltas/logs for the next flush instead of dropping data.

### 2. Multi-Instance Security, OAuth, ZIP Integrity & AI Hardening (Migrations `000030`–`000031`)
- **Fail-Closed `AI_INTERNAL_TOKEN` & Minimal `/health` (`face-service/app.py`)**: Unconfigured tokens now fail closed (`HTTP 503` in production, `403` on mismatch), and unauthenticated `/health` probes return strictly `{"status", "ready"}` without disclosing model names or GPU devices.
- **One-Time OAuth State & Instant Session Invalidation (`auth_service.go`, `000031`)**: Server-side atomic state consumption (`oauth_consumed_states`) prevents OAuth callback replay across instances, while admin role/ban edits immediately evict session caches (`InvalidateUserSessions`) and revoke DB sessions (`RevokeUserSessions`).
- **Atomic Chunked ZIP Upload & `StreamBulkZIP` Integrity**: Multi-instance atomic DB assembly lock (`WHERE status='uploading'`), streaming chunk SHA-256 + `.sha256` sidecars, and full-EOF entry CRC-32 checks (`zip.ErrChecksum`). On downloads, `StreamBulkZIP` now pre-validates file readability before HTTP `200`, embeds `_MISSING_FILES_REPORT.txt` + `X-ZIP-Partial` headers if any file is skipped, avoids closing a truncated ZIP on mid-stream disconnect, and increments download counts strictly for photos that completed streaming.
- **20× Faster Exact Search (`000030`)**: Enabled PostgreSQL `pg_trgm` + 5 GIN trigram indexes + parallel cached `ComputeFacets`, cutting search latency from ~1,225 ms to ~45 ms cold (< 1 ms cached) with 100% identical accuracy.

### 3. Issue Reporting, Guest Ticket Tracking & Auto Error Reporter
- **48-Bit Ticket Codes + Retry** (`6 bytes` = 12 uppercase hex chars, 5× retry on `23505`).
- **Guest Ticket Tracking (`POST /api/v1/reports/track` & `/report?tab=track`)**: One-time 12-char secret `tracking_token` (SHA-256 stored) with PII-free status view and uniform `404` anti-enumeration.
- **DB-Backed Video Upload Sessions (`report_video_sessions`) & Code-Safe `technical_details`**: Video chunk uploads survive restarts and multi-instance scaling; users can paste stack traces/error logs without triggering the code-injection filter.
- **Resilient `AutoErrorReporter`**: Records fingerprint only after `res.ok`, adds bounded 2× retry, summarizes overflow errors, and redacts JWTs, auth/cookie headers, internal `scphoto_*` hosts, and private IPs.

### 4. Complete Engineering Handbook, Windows Build Parity & 19 Go Unit Tests
- Rewrote [`ARCHITECTURE.md`](./ARCHITECTURE.md) with an exhaustive end-to-end breakdown of every subsystem, invariant, schema range (`000001`–`000031`), and Mermaid diagram.
- Split platform disk-usage calls into `disk_usage_unix.go` (`!windows`) and `disk_usage_windows.go` (`windows`) so `go vet ./...` and all **19 Go unit tests** pass natively on both Linux and Windows.

---

## Source-Available Licensing (Not OSI Open Source) & Commercial Contact
This software is licensed under the **[PolyForm Noncommercial License 1.0.0](./LICENSE)** (**Source-Available**, not OSI-approved Open Source due to commercial-use restrictions). Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
