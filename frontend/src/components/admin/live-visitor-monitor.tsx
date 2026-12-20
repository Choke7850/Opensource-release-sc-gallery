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
import { useCallback, useEffect, useState } from "react";
import { Users, ShieldCheck, Pause, Play, Power, Activity } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import type { LiveVisitorMonitorSnapshot } from "@/types/api";
import { cn } from "@/lib/utils";

interface LiveVisitorMonitorProps {
  onDisableMonitorMode?: () => Promise<void> | void;
  toggling?: boolean;
}

/**
 * Dedicated Zero-Database Live Visitor Monitor for the central council monitor account
 * (council@example.org) when Monitor Mode is switched ON.
 *
 * Reads strictly from in-memory RAM state via /api/v1/admin/telemetry/live-visitors:
 * - 0 PostgreSQL SELECT queries for telemetry/logs/notifications/submissions
 * - 0 PostgreSQL INSERT/UPDATE writes
 * - Live ticking clock every 2s so the monitor visibly confirms fresh updates
 */
export function LiveVisitorMonitor({
  onDisableMonitorMode,
  toggling = false,
}: LiveVisitorMonitorProps) {
  const [snapshot, setSnapshot] = useState<LiveVisitorMonitorSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [tickCount, setTickCount] = useState(0);
  const [lastLocalUpdate, setLastLocalUpdate] = useState<string>("");

  const pollVisitors = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    try {
      const res = await apiFetch<LiveVisitorMonitorSnapshot>(
        `/api/v1/admin/telemetry/live-visitors?_t=${Date.now()}`,
        { cache: "no-store" }
      );
      if (res.data) {
        setSnapshot(res.data);
        setTickCount((c) => c + 1);
        setLastLocalUpdate(res.data.server_time || new Date().toISOString());
      }
    } catch {
      // silent retry on next tick
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    void pollVisitors();
    const timer = window.setInterval(() => {
      void pollVisitors();
    }, 2000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void pollVisitors();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [paused, pollVisitors]);

  const publicCount = snapshot?.active_public_visitors ?? 0;
  const adminCount = snapshot?.active_admin_visitors ?? 0;
  const totalCount = snapshot?.total_online ?? publicCount + adminCount;
  const rpm = snapshot?.requests_per_min ?? 0;

  return (
    <div className="mx-auto flex min-h-[72dvh] max-w-3xl flex-col items-center justify-center px-4 py-8">
      <div className="w-full rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-7 text-center shadow-xl md:p-12">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-emerald-500/12 px-3.5 py-1.5 text-xs font-semibold text-emerald-500">
          <span className="relative flex h-2.5 w-2.5">
            {!paused && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={cn(
                "relative inline-flex h-2.5 w-2.5 rounded-full",
                paused ? "bg-amber-400" : "bg-emerald-500"
              )}
            />
          </span>
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>โหมดมอนิเตอร์ประหยัดฐานข้อมูล 100% (RAM-Only • 0 DB Write)</span>
        </div>

        <div className="mt-8 flex flex-col items-center">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
            <Users className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>จำนวนผู้ใช้งานออนไลน์บนหน้าคลังภาพขณะนี้</span>
          </div>

          <p className="tabular-nums mt-3 text-7xl font-bold tracking-tight text-[var(--text-primary)] sm:text-8xl md:text-9xl">
            {publicCount.toLocaleString("th-TH")}
          </p>
          <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">คน</p>
        </div>

        <div className="mx-auto mt-8 grid max-w-lg grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[var(--surface-subtle)]/80 px-4 py-3">
            <p className="text-[11px] text-[var(--text-muted)]">ทีมงานหลังบ้าน</p>
            <p className="tabular-nums mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              {adminCount.toLocaleString("th-TH")}{" "}
              <span className="text-xs font-normal text-[var(--text-secondary)]">คน</span>
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-subtle)]/80 px-4 py-3">
            <p className="text-[11px] text-[var(--text-muted)]">รวมออนไลน์ทั้งหมด</p>
            <p className="tabular-nums mt-1 text-2xl font-semibold text-[var(--accent-purple-text)]">
              {totalCount.toLocaleString("th-TH")}{" "}
              <span className="text-xs font-normal text-[var(--text-secondary)]">คน</span>
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-subtle)]/80 px-4 py-3">
            <p className="text-[11px] text-[var(--text-muted)]">คำขอสด/นาที</p>
            <p className="tabular-nums mt-1 inline-flex items-baseline gap-1 text-2xl font-semibold text-emerald-500">
              <Activity className="h-3.5 w-3.5 shrink-0" />
              <span>{rpm.toLocaleString("th-TH")}</span>
            </p>
          </div>
        </div>

        <p className="tabular-nums mt-6 text-xs leading-relaxed text-[var(--text-muted)]">
          เปิดทิ้งไว้เป็นจอมอนิเตอร์ทั้งวันได้โดยไม่เพิ่มข้อมูลในฐานข้อมูล • อัปเดตทุก 2 วินาที (ครั้งที่{" "}
          {tickCount.toLocaleString("th-TH")})
          {lastLocalUpdate ? ` • ล่าสุด ${formatThaiDateTime(lastLocalUpdate)}` : ""}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] transition-opacity hover:opacity-85"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{paused ? "กลับมาอัปเดตสด" : "พักการอัปเดตชั่วคราว"}</span>
          </button>

          {onDisableMonitorMode && (
            <button
              type="button"
              disabled={toggling}
              onClick={() => void onDisableMonitorMode()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Power className="h-3.5 w-3.5" />
              <span>{toggling ? "กำลังปิดโหมดมอนิเตอร์..." : "ปิดโหมดมอนิเตอร์ (กลับสู่หน้าแอดมินปกติ)"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
