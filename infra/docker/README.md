# `infra/docker/`

> **Overview:** Multi-stage, non-root Dockerfiles for `api`, `worker`, `face`, `web`, and `nginx` services.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`api.Dockerfile`](./api.Dockerfile) | Docker build definition (50 lines). Base images: `golang:1.23-alpine` (stage `builder`), `alpine:3.21`. |
| [`face.Dockerfile`](./face.Dockerfile) | Docker build definition (48 lines). Base images: `python:3.12-slim`. |
| [`nginx.Dockerfile`](./nginx.Dockerfile) | Docker build definition (36 lines). Base images: `nginx:alpine`. |
| [`web.Dockerfile`](./web.Dockerfile) | Docker build definition (50 lines). Base images: `node:22-alpine` (stage `deps`), `node:22-alpine` (stage `builder`), `node:22-alpine` (stage `runner`). |
| [`worker.Dockerfile`](./worker.Dockerfile) | Docker build definition (55 lines). Base images: `golang:1.23-alpine` (stage `builder`), `alpine:3.21`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
