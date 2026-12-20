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
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { isMonitorAccount, type PublicTrafficStatus } from "@/types/api";

export function TrafficAlertBanner({
  initialStatus,
}: {
  initialStatus?: PublicTrafficStatus | null;
} = {}) {
  const { user } = useAuth();
  const monitorOnly = isMonitorAccount(user);
  const [status, setStatus] = useState<PublicTrafficStatus | null>(initialStatus ?? null);
  const [dismissedAt, setDismissedAt] = useState<string>("");

  useEffect(() => {
    if (monitorOnly) return;
    let active = true;

    const poll = () => {
      if (document.visibilityState === "hidden") return;
      apiFetch<PublicTrafficStatus>("/api/v1/status/traffic")
        .then((res) => {
          if (!active || !res.data) return;
          setStatus(res.data);
          if (!res.data.show_alert) {
            setDismissedAt("");
          }
        })
        .catch(() => {});
    };

    if (initialStatus === undefined) {
      poll();
    }
    const timer = window.setInterval(poll, 25000);
    const onVisible = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [initialStatus, monitorOnly]);

  const showRedAlert = Boolean(status?.show_alert && status.level === "congested");
  const isDismissed = showRedAlert && dismissedAt !== "";

  return (
    <AnimatePresence>
      {showRedAlert && !isDismissed && status && (
        <motion.div
          key="traffic-congested-banner"
          role="alert"
          aria-live="assertive"
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="mx-auto max-w-[1800px] px-3 pt-2 md:px-6"
        >
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-400/50 bg-red-600/95 px-4 py-2.5 text-white shadow-lg backdrop-blur-md md:items-center md:rounded-full md:py-2">
            <div className="flex min-w-0 items-start gap-2.5 md:items-center">
              <span className="relative mt-1 flex h-2.5 w-2.5 shrink-0 md:mt-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
              </span>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-white md:mt-0" />
              <div className="min-w-0 text-xs leading-snug md:flex md:items-center md:gap-2 md:text-sm">
                <span className="font-semibold">{status.title}</span>
                {status.message && (
                  <span className="block text-[11px] text-white/90 md:inline md:text-xs">
                    {status.message}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedAt(status.updated_at || "1")}
              aria-label="ซ่อนแถบแจ้งเตือนความหนาแน่นชั่วคราว"
              className="shrink-0 rounded-full p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
