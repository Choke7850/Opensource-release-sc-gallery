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
import Link from "next/link";
import {
  Images,
  Flag,
  Cpu,
  Download,
  UploadCloud,
  RefreshCw,
  Activity,
  MemoryStick,
  Network,
  Gauge,
  ArrowUpRight,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatBytes, cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { AdminSoftwareCard } from "@/components/layout/software-info";
import { AdminOpenSourceBox } from "@/components/layout/opensource-showcase";
import { LiveVisitorMonitor } from "@/components/admin/live-visitor-monitor";
import { isAdminRole, isMonitorAccount, type AdminTelemetryOverview, type DashboardStats } from "@/types/api";

export default function AdminDashboardPage() {
  const { user, refreshUser } = useAuth();
  const isAdmin = isAdminRole(user?.role);
  const isSuperAdmin = user?.role === "super_admin";
  const monitorModeActive = isMonitorAccount(user);
  const [togglingMonitor, setTogglingMonitor] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [telemetry, setTelemetry] = useState<AdminTelemetryOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const handleDisableMonitor = async () => {
    setTogglingMonitor(true);
    try {
      await apiFetch("/api/v1/admin/telemetry/monitor-mode", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      });
      await refreshUser();
    } finally {
      setTogglingMonitor(false);
    }
  };

  const load = () => {
    setLoading(true);
    const jobs: Promise<unknown>[] = [
      apiFetch<DashboardStats>("/api/v1/admin/dashboard/stats")
        .then((res) => setStats(res.data))
        .catch(() => {}),
    ];
    if (isSuperAdmin) {
      jobs.push(
        apiFetch<AdminTelemetryOverview>("/api/v1/admin/telemetry/overview?range=1h")
          .then((res) => setTelemetry(res.data))
          .catch(() => {})
      );
    }
    void Promise.all(jobs).finally(() => setLoading(false));
  };

  useEffect(() => {
    if (monitorModeActive) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, monitorModeActive]);

  if (monitorModeActive) {
    return (
      <LiveVisitorMonitor
        toggling={togglingMonitor}
        onDisableMonitorMode={handleDisableMonitor}
      />
    );
  }

  const diskPct = (used: number, total: number) =>
    total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            ภาพรวมระบบคลังภาพสภานักเรียน
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {isSuperAdmin
              ? "ตรวจสอบยอดรูป คำร้อง PDPA คิว Worker สุขภาพเซิร์ฟเวอร์ และพื้นที่ดิสก์ SSD / HDD"
              : isAdmin
                ? "ตรวจสอบยอดรูป คำร้อง PDPA ยอดดาวน์โหลด และพื้นที่จัดเก็บภาพ"
                : "ตรวจสอบยอดรูปภาพ ยอดดาวน์โหลด และพื้นที่จัดเก็บภาพสำหรับงานถ่ายภาพ"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </button>
          <Link
            href="/admin/upload"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white"
          >
            <UploadCloud className="h-4 w-4" />
            อัปโหลดรูปชุดใหม่
          </Link>
        </div>
      </div>

      {loading || !stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div
            className={cn(
              "grid grid-cols-1 gap-4 sm:grid-cols-2",
              isSuperAdmin ? "lg:grid-cols-4" : isAdmin ? "lg:grid-cols-3" : "lg:grid-cols-2"
            )}
          >
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>รูปภาพพร้อมเผยแพร่</span>
                <Images className="h-4 w-4 text-[var(--accent-purple)]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-semibold text-[var(--text-primary)]">
                {stats.ready_photos.toLocaleString("th-TH")}
              </p>
              <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
                ทั้งหมด {stats.total_photos} • ซ่อน {stats.hidden_photos}
              </p>
            </div>

            {isAdmin && (
              <Link
                href="/admin/takedowns"
                className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--accent-rose)]"
              >
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>คำร้อง PDPA รอตรวจ</span>
                  <Flag className="h-4 w-4 text-[var(--accent-rose)]" />
                </div>
                <p className="tabular-nums mt-2 text-3xl font-semibold text-[var(--text-primary)]">
                  {stats.open_takedowns.toLocaleString("th-TH")}
                </p>
                <p className="mt-1 text-[11px] text-[var(--accent-rose)]">
                  {stats.open_takedowns > 0 ? "มีรายการรอตรวจสอบ" : "ไม่มีรายการค้าง"}
                </p>
              </Link>
            )}

            {isSuperAdmin && (
              <Link
                href="/admin/jobs"
                className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5"
              >
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>คิว Worker (GPU CUDA)</span>
                  <Cpu className="h-4 w-4 text-[var(--status-info)]" />
                </div>
                <p className="tabular-nums mt-2 text-3xl font-semibold text-[var(--text-primary)]">
                  {stats.jobs.queued + stats.jobs.processing}
                </p>
                <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
                  กำลังทำ {stats.jobs.processing} • รอคิว {stats.jobs.queued} • พัง{" "}
                  <span className={stats.jobs.failed > 0 ? "font-semibold text-[var(--accent-rose)]" : ""}>
                    {stats.jobs.failed}
                  </span>
                </p>
              </Link>
            )}

            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>ยอดดาวน์โหลดสะสม</span>
                <Download className="h-4 w-4 text-[var(--status-ok)]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-semibold text-[var(--text-primary)]">
                {stats.total_downloads.toLocaleString("th-TH")}
              </p>
              <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
                แปลงเสร็จสะสม {stats.jobs.done.toLocaleString("th-TH")} • กำลังทำ {stats.pending_photos}
              </p>
            </div>
          </div>

          {/* Live System Health & Traffic Density Summary (Super Admin Only) */}
          {isSuperAdmin && telemetry?.live && (
            <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Activity className="h-4 w-4 text-[var(--accent-purple-text)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    สุขภาพระบบและความหนาแน่นสด
                  </h2>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                      telemetry.live.congestion_level === "congested"
                        ? "bg-red-500/15 text-red-500"
                        : telemetry.live.congestion_level === "busy"
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-emerald-500/15 text-emerald-500"
                    )}
                  >
                    {telemetry.live.congestion_level === "congested"
                      ? "หนาแน่นสูง (แจ้งเตือนสีแดง)"
                      : telemetry.live.congestion_level === "busy"
                        ? "เริ่มหนาแน่น"
                        : "ปกติ"}
                  </span>
                </div>
                <Link
                  href="/admin/health"
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)] hover:opacity-85"
                >
                  <span>ดูกราฟและตั้งค่าละเอียด</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="tabular-nums mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
                {(() => {
                  const apiCpu = telemetry.live.container_cpu_pct ?? 0;
                  const workerCpu = telemetry.live.worker?.cpu_pct ?? 0;
                  const stackCpu = apiCpu + workerCpu;
                  const apiRam = telemetry.live.container_ram_bytes ?? 0;
                  const workerRam = telemetry.live.worker?.mem_used_bytes ?? 0;
                  const stackRam = apiRam + workerRam;
                  const ramLimit = telemetry.live.container_ram_max_bytes || telemetry.live.host_ram_total_bytes || 0;
                  const stackRamPct = ramLimit > 0 ? (stackRam / ramLimit) * 100 : 0;
                  const gpu = telemetry.live.worker;
                  return (
                    <>
                      <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>CPU คอนเทนเนอร์</span>
                          <Cpu className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
                        </div>
                        <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                          {stackCpu.toFixed(1)}%
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          API {apiCpu.toFixed(1)}% • Worker {workerCpu.toFixed(1)}%
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>RAM คอนเทนเนอร์</span>
                          <MemoryStick className="h-3.5 w-3.5 text-[var(--status-info)]" />
                        </div>
                        <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                          {formatBytes(stackRam)}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          API {formatBytes(apiRam)} • Worker {formatBytes(workerRam)} ({stackRamPct.toFixed(1)}%)
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>GPU {gpu?.gpu_name ? gpu.gpu_name.replace("NVIDIA ", "") : "CUDA"}</span>
                          <Activity className="h-3.5 w-3.5 text-emerald-400" />
                        </div>
                        <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                          {gpu?.gpu_available ? `${gpu.gpu_util_pct.toFixed(0)}%` : "Standby"}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {gpu?.gpu_available
                            ? `VRAM ${gpu.gpu_mem_used_mb.toFixed(0)}/${gpu.gpu_mem_total_mb.toFixed(0)} MiB • ${gpu.gpu_temp_c.toFixed(0)}°C`
                            : "NVML ไม่พร้อมใช้งาน"}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>เน็ตเวิร์ก / ออนไลน์</span>
                          <Network className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                        </div>
                        <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                          {telemetry.live.active_visitors} คน • {telemetry.live.requests_per_min}/น.
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          รับ {formatBytes(telemetry.live.net_rx_bps)}/s • ส่ง {formatBytes(telemetry.live.net_tx_bps)}/s
                        </p>
                      </div>

                      <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>ปิง (P95 / DB / WAN)</span>
                          <Gauge className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                        </div>
                        <p className="mt-1 text-lg font-semibold text-[var(--text-primary)]">
                          {telemetry.live.api_p95_ms.toFixed(0)} ms
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          DB {telemetry.live.db_ping_ms.toFixed(1)} ms • WAN {telemetry.live.wan_ping_ms.toFixed(0)} ms
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>
            </section>
          )}

          {/* Tiered Storage Capacity Bars */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { label: "Tier 1: SSD (WebP / Staging / Quarantine)", data: stats.ssd_media },
              { label: "Tier 2: HDD (Original High-Res 24–45MP)", data: stats.hdd_originals },
            ].map((disk) => {
              const pct = diskPct(disk.data.used_bytes, disk.data.total_bytes);
              return (
                <div
                  key={disk.label}
                  className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                    <span>{disk.label}</span>
                    <span className="tabular-nums text-[var(--text-secondary)]">{pct}%</span>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-[var(--accent-purple)]"
                    />
                  </div>
                  <div className="tabular-nums mt-2 flex justify-between text-[11px] text-[var(--text-muted)]">
                    <span>ใช้ไป {formatBytes(disk.data.used_bytes)}</span>
                    <span>ว่าง {formatBytes(disk.data.free_bytes)} / {formatBytes(disk.data.total_bytes)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {/* Software Version, Developer & Changelog */}
          <AdminSoftwareCard />
          {/* Dedicated Open-Source & License Box */}
          <AdminOpenSourceBox />
        </>
      )}
    </div>
  );
}
