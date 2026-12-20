# Security Policy

**SC Gallery — Source-Available / Non-Commercial Edition (`v3.0.1.4-beta`)**  
**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## Security Architecture Principles (`v3.0.1.4-beta`)

1. **Zero-Default Secret & Port Policy**: All secrets, database credentials, hostnames, and internal service ports must be explicitly supplied via `.env` (Compose uses strict `${VAR:?...}` assertions with no unsafe fallback defaults).
2. **Constant-Time & Fail-Closed Internal Auth**: Security-sensitive values (CSRF tokens, session tokens, HMAC signatures, OAuth state/nonce, internal worker/AI tokens, and email domain checks) use constant-time helpers (`backend/internal/security`, Python `hmac.compare_digest`). `face-service` enforces **fail-closed `AI_INTERNAL_TOKEN`** in non-development environments (returning `HTTP 503` if unset, `HTTP 403` on mismatch), and unauthenticated `/health` liveness probes return strictly minimal `{"status", "ready"}` without exposing internal model or GPU details.
3. **SHA-256 Verified Storage Eviction, Worker Lease Fencing, One-Time OAuth & Atomic ZIP Integrity**: `HDDArchiver` verifies exact byte size AND full SHA-256 checksum (plus post-write readback and DB `file_hash` comparison) before ever evicting an SSD copy, auto-repairing corrupted/truncated HDD copies from SSD. Background worker state transitions enforce `(id, status='processing', locked_by, attempts)` lease fencing. OAuth callback states are atomically consumed once in PostgreSQL (`oauth_consumed_states`), admin role/suspension edits immediately invalidate/revoke sessions, chunked ZIP uploads enforce atomic DB assembly locking + per-chunk SHA-256 + full entry CRC-32 checks, and `StreamBulkZIP` pre-validates file readability + embeds `_MISSING_FILES_REPORT.txt` without fake truncation success.
3. **3-Zone Network Segmentation & Least-Privilege Containers**:
   - Docker networks are segmented into `scphoto_edge` (ingress/Nginx), `scphoto_app` (Nginx, Web, API), and `scphoto_data` (API, Worker, PostgreSQL, AI Face/Vision) so edge and frontend containers cannot reach the database, worker, or AI microservice directly.
   - Containers run as non-root UID `10101` with `no-new-privileges:true`, `cap_drop: [ALL]`, and `pids_limit`; Nginx runs with `read_only: true` and a `64m,noexec,nosuid,nodev` tmpfs.
4. **Fail-Closed CSRF, Same-Origin & Signed Cookies**:
   - State-changing endpoints enforce fail-closed `RequireSameOrigin`, `RequireCSRF` / `RequireCSRFIfAuthenticated`, and HMAC-signed visitor cookies (`scphoto_vid`).
   - Admin routes return `404` on the public host, and `/api/v1/admin/`, `/api/v1/uploads/`, and `/api/v1/photographer/` return `403` at Nginx on the public vhost.
5. **Internal-Only File Delivery & Decompression Bomb Protection**:
   - Full-resolution originals are served only via Nginx internal `X-Accel-Redirect` (`/_internal_originals_cache/` with automatic `@fallback_hdd_originals`) with full `security_headers.conf` and path-traversal validation.
   - Image decoding enforces strict pixel limits (`30M` px in Python AI, `20000px / 150MP` in native C++/CUDA `scphoto_gpu_proc` and `libvips`), and Vision AI enforces `use_safetensors=True`.
6. **Multi-Bucket Rate Limiting, Anti-Cheat & Database Hardening**:
   - Separate rate/connection limiters protect gallery browsing, OAuth login, ZIP downloads, takedown/issue reports, uploads (`30r/s`, `burst=200`), AI endpoints, rewards sync (`rewardsSyncRL`: anti-cheat 1 req/4s + strict per-request delta clamps), and static image CDN (with HSTS).
   - PostgreSQL (`max_connections=300`, isolated `logPool`) enforces `statement_timeout`, `idle_in_transaction_session_timeout`, connection/disconnection audit logging, escaped `ILIKE` queries, URL-encoded DSN credentials, and IPv6-safe `net.JoinHostPort` SMTP dialing.
7. **PDPA, 3-Angle Face-Lock & Next.js `15.5.31` Patching**:
   - Frontend runs on **Next.js `15.5.31`** (December 15 security release patching 8 CVEs); standalone production container never runs PostCSS on untrusted user CSS at runtime.
   - GPS and sensitive EXIF metadata are stripped automatically from public gallery renditions.
   - AI Face Search requires authenticated organizational login with explicit Age 13+ / guardian acknowledgment and biometric consent (`2026-12-v2`), enforces per-user Face-Lock (1 account = 1 owner face, 1 change/7d, 2 changes/30d, auto-ban at 4 mismatch strikes), isolates optional Council Developer Mode behind a strict 2-email Super Admin allowlist, processes selfies strictly in RAM, and immediately evicts AI vector caches on photo hide/delete.
8. **Isolated External Submissions & Local AI NSFW Screening**:
   - External contributor uploads (`/api/v1/submit/{slug}/upload`) enforce dedicated Nginx (`sc_api_submit`) and Go rate limits, fail-closed `RequireSameOrigin`, `RequireCSRFIfAuthenticated`, atomic `FOR UPDATE` quota enforcement, magic-byte validation, SHA-256 deduplication, and optional 16-character `crypto/rand` link tokens.
   - Unapproved external files are stored strictly inside `quarantine/submissions/` (unmounted in Nginx), scanned locally by `Falconsai/nsfw_image_detection` + Multilingual SigLIP (`use_safetensors=True`), and previewed exclusively to authenticated `admin` / `super_admin` sessions with `Content-Security-Policy: default-src 'none'; sandbox;` and `X-Content-Type-Options: nosniff`.
   - Public credit attribution strictly honors each external contributor's explicit disclosure consent (`show_credit_public`).

---

## Deployment Checklist Before Going Live

- Generate unique 64-character random hex strings for `SESSION_HMAC_KEY` and `CSRF_HMAC_KEY` (and optionally `AI_INTERNAL_TOKEN`).
- Use a strong unique password (24+ chars) for `SCPHOTO_DB_PASSWORD`.
- Place TLS termination (HTTPS) in front of Nginx using your preferred reverse proxy, load balancer, or tunnel service.
- Run `infra/scripts/check-security-rules.ps1` before deploying changes.
- Never commit `.env`, `client_secret*.json`, database dumps, or private certificates.

---

## Reporting a Security Vulnerability

If you discover a security issue in this codebase, please report it responsibly via email rather than opening a public issue:

- **Security Contact:** `choke16614@gmail.com` / `toolscenter.co@gmail.com`
- **Author:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter
