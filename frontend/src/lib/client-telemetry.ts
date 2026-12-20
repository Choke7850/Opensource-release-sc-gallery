/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */
interface QueuedTelemetryEvent {
  action: string;
  path: string;
  target_type: string;
  target_id: string;
  detail: Record<string, unknown>;
}

const FLUSH_INTERVAL_MS = 4000;
const MAX_BATCH_SIZE = 15;

let queue: QueuedTelemetryEvent[] = [];
let flushTimer: number | null = null;
let listenersBound = false;

function flushTelemetryBatch(): void {
  if (typeof window === "undefined" || queue.length === 0) return;
  const batch = queue.splice(0, 40);
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }

  try {
    const payload = JSON.stringify({ events: batch });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/v1/telemetry/events", blob);
      return;
    }
    void fetch("/api/v1/telemetry/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      credentials: "include",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never disrupt user experience
  }
}

function ensureLifecycleFlushHooks(): void {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushTelemetryBatch();
    }
  });
  window.addEventListener("pagehide", () => {
    flushTelemetryBatch();
  });
}

/**
 * Batches client UI events in memory and flushes every 4 seconds (or on 15 events / tab hide)
 * via /api/v1/telemetry/events to reduce origin write pressure by ~80% during traffic peaks.
 */
export function trackClientEvent(
  action: string,
  opts?: {
    path?: string;
    targetType?: string;
    targetId?: string;
    detail?: Record<string, unknown>;
  }
): void {
  if (typeof window === "undefined") return;
  try {
    ensureLifecycleFlushHooks();
    queue.push({
      action,
      path: opts?.path ?? window.location.pathname,
      target_type: opts?.targetType ?? "",
      target_id: opts?.targetId ?? "",
      detail: opts?.detail ?? {},
    });

    if (queue.length >= MAX_BATCH_SIZE) {
      flushTelemetryBatch();
      return;
    }

    if (flushTimer === null) {
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        flushTelemetryBatch();
      }, FLUSH_INTERVAL_MS);
    }
  } catch {
    // never disrupt user experience
  }
}
