# ==============================================================================
# SC Gallery Open-Source / Source-Available Edition
# Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
# License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
# Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
# Commercial Licensing & Inquiries:
#   Email: choke16614@gmail.com | toolscenter.co@gmail.com
#   Web: https://www.toolscenter.co | https://www.toolscenter.site
#   Fastwork: https://fastwork.com/user/tool
#   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
#   GitHub: https://github.com/Choke7850
# ==============================================================================

# Multi-stage non-root build for scphoto_api & scphoto_migrate
FROM golang:1.23-alpine AS builder

RUN apk add --no-cache ca-certificates tzdata

ENV GOPROXY=https://proxy.golang.org,direct

WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY backend/ ./
RUN --mount=type=cache,target=/go/pkg/mod \
    CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/scphoto-api ./cmd/api \
    && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/scphoto-migrate ./cmd/migrate

FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata wget \
    && addgroup -g 10101 -S scphoto \
    && adduser -u 10101 -S -G scphoto -H -s /sbin/nologin scphoto \
    && mkdir -p /srv/scphoto/media/staging /srv/scphoto/media/thumb \
                /srv/scphoto/media/preview /srv/scphoto/media/quarantine \
                /srv/scphoto/originals/photos \
    && chown -R 10101:10101 /srv/scphoto

COPY --from=builder /out/scphoto-api /usr/local/bin/scphoto-api
COPY --from=builder /out/scphoto-migrate /usr/local/bin/scphoto-migrate

USER 10101:10101
EXPOSE 8083

HEALTHCHECK --interval=15s --timeout=4s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8083/api/v1/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/scphoto-api"]
