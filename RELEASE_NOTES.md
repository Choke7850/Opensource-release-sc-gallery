# Release Notes — SC Gallery `v2.7.4.67` (Security Hardening & Storage Performance Release)

**Release Date:** 2026-12-15  
**Tag:** `v2.7.4.67`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.7.4.67`

### 1. Comprehensive 4-Phase Security Hardening (43 Findings Remediated)
- **Auth, RBAC & PDPA Face-Lock**: Per-user Face-Lock mutex and fail-closed DB error handling, `pdpa_delete` quota accounting, Super Admin-only student ID edits, peer-admin edit protection, published-only enforcement across all public/AI/download queries, photographer ownership enforcement, OAuth query redaction in activity logs, and hardened redirect/OAuth state checks.
- **DoS & Resource Protection**: Decompression bomb pixel caps in `face-service` (`30M` px) and `libvips` (`20000px / 150MP`, `VIPS_DISC_THRESHOLD=100m`), bounded selfie/video/ZIP upload limits with fail-closed SSD checks, mirrored admin Nginx rate limits with buffering disabled, proxy IP trust hardening, worker secret isolation with HMAC internal metrics auth, and strict SMTP address validation.
- **Privacy, CSRF & Infrastructure Hardening**: Split admin changelog out of public JS bundles, `404` on public `/admin` routes, fail-closed `RequireSameOrigin` + `RequireCSRFIfAuthenticated`, HMAC-signed visitor cookies, atomic SQL engagement toggles, instant AI vector cache eviction on photo hide/delete, 3-zone Docker network segmentation (`scphoto_edge`, `scphoto_app`, `scphoto_data`), `cap_drop: [ALL]`, `pids_limit`, `use_safetensors=True` + optional `X-Internal-AI-Token`, PostgreSQL query/idle-transaction timeouts + connection logging, and security headers on `X-Accel-Redirect` originals.
- **Defense-in-Depth & Hygiene**: Escaped `ILIKE` wildcards, PK UUIDv4 pivot range scan for random photos, sanitized error responses, production `localhost` gate, `/api/v1/photographer/` blocked on public host, HSTS + rate/connection limits on static image CDN, strict `X-Request-ID`/Webhook/Cloudflare/path validation, hardened backup/restore scripts, and updated Next.js (`^15.5.29`) / React (`^19.3.1`) version floors.

### 2. SSD Write-Back Cache + Sequential HDD Archiver
- **Zero-Stall Parallel Uploads**: Validated originals are written into the fast SSD `originals_cache` during concurrent upload bursts (with automatic HDD fallback if SSD free space drops below 10 GiB), eliminating mechanical HDD seek contention when multiple photographers upload simultaneously.
- **Single-Threaded Sequential Archiver (`HDDArchiver`)**: A background goroutine in `worker` drains cached originals sequentially onto the archive HDD with `fsync` and size verification before removing the SSD copy.
- **Transparent Zero-404 Downloads**: Single downloads (`/_internal_originals_cache/` with `@fallback_hdd_originals`) and Bulk ZIP streaming read hot originals from SSD first and seamlessly fall back to HDD if archived mid-request.

### 3. Telemetry P95 Fix & Upload Throughput Tuning
- Fixed false congestion alerts and inflated API P95 latency during uploads by excluding long-running binary uploads/ZIP streams and admin traffic from public API latency sampling.
- Tuned Nginx upload rate limits (`30r/s`, `burst=200`) and adjusted standard photographer upload batch limits to **25 photos per 30 seconds**.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
