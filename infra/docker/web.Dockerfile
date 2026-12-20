# Multi-stage non-root build for scphoto_web (Next.js Standalone on port 16102)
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
    PORT=16102

RUN apk add --no-cache wget \
    && addgroup -g 10101 -S scphoto \
    && adduser -u 10101 -S -G scphoto -H -s /sbin/nologin scphoto

COPY --from=builder --chown=10101:10101 /app/public ./public
COPY --from=builder --chown=10101:10101 /app/.next/standalone ./
COPY --from=builder --chown=10101:10101 /app/.next/static ./.next/static

USER 10101:10101
EXPOSE 16102

HEALTHCHECK --interval=15s --timeout=4s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:16102/api/healthz >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
