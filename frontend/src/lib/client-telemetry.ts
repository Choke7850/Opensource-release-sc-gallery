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
    const payload = JSON.stringify({
      action,
      path: opts?.path ?? window.location.pathname,
      target_type: opts?.targetType ?? "",
      target_id: opts?.targetId ?? "",
      detail: opts?.detail ?? {},
    });

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/v1/telemetry/event", blob);
      return;
    }

    void fetch("/api/v1/telemetry/event", {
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
