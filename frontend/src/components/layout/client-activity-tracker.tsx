"use client";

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
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { trackClientEvent } from "@/lib/client-telemetry";
import { isMonitorAccount } from "@/types/api";

/**
 * Records every route navigation (public + admin) into the 90-day system_activity_logs store
 * via a non-blocking sendBeacon call so Super Admin can trace real user & admin journeys.
 * Disabled completely for dedicated silent monitor accounts.
 */
export function ClientActivityTracker() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const lastTrackedRef = useRef<string>("");

  useEffect(() => {
    if (!pathname || loading) return;
    if (isMonitorAccount(user)) return;
    if (pathname === lastTrackedRef.current) return;
    lastTrackedRef.current = pathname;

    trackClientEvent("page_view", {
      path: pathname,
      detail: {
        search: typeof window !== "undefined" ? window.location.search : "",
        viewport:
          typeof window !== "undefined"
            ? `${window.innerWidth}x${window.innerHeight}`
            : "",
      },
    });
  }, [pathname, user, loading]);

  return null;
}
