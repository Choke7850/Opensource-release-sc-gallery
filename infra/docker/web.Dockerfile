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

# Multi-stage non-root build for scphoto_web (Next.js Standalone on port 8082)
FROM node:22-alpine AS deps
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8082

RUN apk add --no-cache wget \
    && addgroup -g 10101 -S scphoto \
    && adduser -u 10101 -S -G scphoto -H -s /sbin/nologin scphoto

COPY --from=builder --chown=10101:10101 /app/public ./public
COPY --from=builder --chown=10101:10101 /app/.next/standalone ./
COPY --from=builder --chown=10101:10101 /app/.next/static ./.next/static

USER 10101:10101
EXPOSE 8082

HEALTHCHECK --interval=15s --timeout=4s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8082/api/healthz >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
