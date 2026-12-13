# Security Policy

**SC Gallery — Open-Source / Source-Available Edition**  
**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](./LICENSE))

---

## Security Architecture Principles

1. **Zero-Default Secret & Port Policy**: All secrets, database credentials, hostnames, and internal service ports must be explicitly supplied via `.env` (Compose uses strict `${VAR:?...}` assertions with no unsafe fallback defaults).
2. **Constant-Time Sensitive Comparisons**: Security-sensitive values (CSRF tokens, session tokens, HMAC signatures, OAuth state/nonce, and email domain checks) use constant-time helpers (`backend/internal/security`) to mitigate timing side-channels.
3. **Least-Privilege Container Hardening**: Services run as non-root UID `10101` with `no-new-privileges:true`, isolated inside `scphoto_internal`, with Nginx running on a `read_only` root filesystem.
4. **Internal-Only File Delivery**: Full-resolution originals are never directly exposed under a public web root; downloads are authorized by the Go API and served via Nginx internal `X-Accel-Redirect` with path-traversal validation.
5. **Multi-Bucket Rate Limiting**: Separate token-bucket rate limiters protect gallery browsing, OAuth login, ZIP downloads, takedown submissions, error diagnostics, uploads, and AI face search.
6. **PDPA & Biometric Safeguards**:
   - GPS and sensitive EXIF metadata are stripped automatically from public gallery renditions.
   - AI Face Search is strictly opt-in for authenticated organizational accounts with logged Age 13+ / guardian acknowledgment and biometric consent (PDPA Sections 20 & 26).
   - Uploaded selfies are processed strictly in RAM and never written to disk; saved face profiles store only irreversible 512-dimensional embeddings and can be permanently deleted in 1 click.

---

## Deployment Checklist Before Going Live

- Generate unique 64-character random hex strings for `SESSION_SIGNING_SECRET`, `CSRF_SIGNING_SECRET`, and `DOWNLOAD_SIGNING_SECRET`.
- Use a strong unique password for `SCPHOTO_DB_PASSWORD`.
- Place TLS termination (HTTPS) in front of Nginx using your preferred reverse proxy, load balancer, or ingress controller.
- Run `infra/scripts/check-security-rules.ps1` before deploying changes.
- Never commit `.env`, `client_secret*.json`, database dumps, or private certificates.

---

## Reporting a Security Vulnerability

If you discover a security issue in this codebase, please report it responsibly via email rather than opening a public issue:

- **Security Contact:** `choke16614@gmail.com` / `toolscenter.co@gmail.com`
- **Author:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter
