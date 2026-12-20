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
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Download,
  FileSearch,
  Gauge,
  HardDrive,
  Loader2,
  MemoryStick,
  Network,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  Users,
  Wifi,
  X,
  ScanFace,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { FaceServiceStatus } from "@/components/face/face-search-modal";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { formatBytes, cn } from "@/lib/utils";
import { formatThaiDateTime } from "@/lib/date-bkk";
import {
  HorizontalBreakdownList,
  MultiSeriesAreaChart,
} from "@/components/admin/telemetry-charts";
import { LiveVisitorMonitor } from "@/components/admin/live-visitor-monitor";
import {
  ROLE_LABELS_TH,
  isMonitorAccount,
  type AdminTelemetryOverview,
  type AdminVisionOverview,
  type CongestionAlertMode,
  type CongestionSettings,
  type LogBackupRun,
  type LogRetentionSummary,
  type SystemActivityLog,
  type TelemetryRange,
  type TrackedUserSummary,
  type UserRole,
} from "@/types/api";

const RANGE_OPTIONS: { value: TelemetryRange; label: string; hint: string }[] = [
  { value: "1m", label: "1 นาที (1วิ)", hint: "ความละเอียด 1 วินาที" },
  { value: "5m", label: "5 นาที (2วิ)", hint: "ความละเอียด 2 วินาที" },
  { value: "15m", label: "15 นาที (5วิ)", hint: "ความละเอียด 5 วินาที" },
  { value: "1h", label: "1 ชม.", hint: "ความละเอียด 20 วินาที" },
  { value: "4h", label: "4 ชม.", hint: "ความละเอียด 2 นาที" },
  { value: "12h", label: "12 ชม.", hint: "ความละเอียด 5 นาที" },
  { value: "24h", label: "24 ชม.", hint: "ความละเอียด 10 นาที" },
  { value: "3d", label: "3 วัน", hint: "ความละเอียด 30 นาที" },
  { value: "7d", label: "7 วัน", hint: "ความละเอียด 1 ชม." },
  { value: "14d", label: "14 วัน", hint: "ความละเอียด 2 ชม." },
  { value: "30d", label: "1 เดือน", hint: "ความละเอียด 4 ชม." },
];

const LOG_RANGE_OPTIONS: { value: TelemetryRange | "90d"; label: string }[] = [
  ...RANGE_OPTIONS.filter((r) => !["1m", "5m", "15m"].includes(r.value)).map((r) => ({
    value: r.value,
    label: r.label,
  })),
  { value: "90d", label: "90 วัน (ทั้งหมด)" },
];

function formatBucketResolution(sec?: number): string {
  if (!sec || sec <= 0) return "-";
  if (sec < 60) return `${sec} วินาที`;
  if (sec < 3600) return `${Math.round(sec / 60)} นาที`;
  if (sec < 86400) return `${Math.round(sec / 3600)} ชั่วโมง`;
  return `${Math.round(sec / 86400)} วัน`;
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: "ทุกหมวดหมู่",
  user_action: "พฤติกรรมผู้ใช้",
  admin_action: "การทำงานแอดมิน",
  auth: "เข้าสู่ระบบ / Auth",
  download: "ดาวน์โหลดภาพ/ZIP",
  upload: "อัปโหลดภาพ",
  http: "คำขอ API ทั่วไป",
  security: "ความปลอดภัย / Rate Limit",
  error: "ข้อผิดพลาด (5xx)",
  system: "ระบบและสำรองข้อมูล",
};

const DEVICE_LABELS: Record<string, string> = {
  mobile: "มือถือ (Mobile)",
  desktop: "คอมพิวเตอร์ (Desktop)",
  tablet: "แท็บเล็ต (Tablet)",
  bot: "บอท / Healthcheck",
  server: "ระบบภายใน",
  unknown: "ไม่ระบุ",
};

function formatRate(bps: number): string {
  if (!bps || bps < 0) return "0 B/s";
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

function formatUptime(sec: number): string {
  if (!sec || sec < 60) return `${Math.max(0, sec)} วินาที`;
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d} วัน ${h} ชม. ${m} นาที`;
  if (h > 0) return `${h} ชม. ${m} นาที`;
  return `${m} นาที`;
}

function roleLabel(role: string): string {
  if (role in ROLE_LABELS_TH) return ROLE_LABELS_TH[role as UserRole];
  if (role === "system") return "ระบบ";
  return "ผู้เยี่ยมชม";
}

function severityPillClass(sev: string): string {
  if (sev === "critical" || sev === "error") return "bg-red-500/15 text-red-400";
  if (sev === "warn") return "bg-amber-500/15 text-amber-400";
  return "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]";
}

export default function AdminHealthPage() {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<"overview" | "users" | "logs">("overview");
  const [range, setRange] = useState<TelemetryRange>("1h");
  const [customOpen, setCustomOpen] = useState(false);
  const [customFromDraft, setCustomFromDraft] = useState("");
  const [customToDraft, setCustomToDraft] = useState("");
  const [appliedCustomRange, setAppliedCustomRange] = useState<{ from: string; to: string } | null>(null);
  const [data, setData] = useState<AdminTelemetryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Congestion settings state
  const [settingsDraft, setSettingsDraft] = useState<CongestionSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // User & Admin Tracker state
  const [trackerRange, setTrackerRange] = useState<TelemetryRange | "90d">("24h");
  const [trackerRole, setTrackerRole] = useState<string>("all");
  const [trackerQuery, setTrackerQuery] = useState("");
  const [trackedUsers, setTrackedUsers] = useState<TrackedUserSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // 90-Day Log Explorer & Backups state
  const [logRange, setLogRange] = useState<TelemetryRange | "90d">("24h");
  const [logCategory, setLogCategory] = useState("all");
  const [logSeverity, setLogSeverity] = useState("all");
  const [logActor, setLogActor] = useState("");
  const [logQuery, setLogQuery] = useState("");
  const [logs, setLogs] = useState<SystemActivityLog[]>([]);
  const [logsHasMore, setLogsHasMore] = useState(false);
  const [logsNextBefore, setLogsNextBefore] = useState(0);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);

  const [backups, setBackups] = useState<LogBackupRun[]>([]);
  const [retentionMeta, setRetentionMeta] = useState<LogRetentionSummary | null>(null);
  const [runningBackup, setRunningBackup] = useState(false);
  const [faceStatus, setFaceStatus] = useState<FaceServiceStatus | null>(null);
  const [visionStatus, setVisionStatus] = useState<AdminVisionOverview | null>(null);

  const isSuperAdmin = user?.role === "super_admin";
  const monitorModeActive = isMonitorAccount(user);
  const [togglingMonitor, setTogglingMonitor] = useState(false);

  const handleDisableMonitor = async () => {
    setTogglingMonitor(true);
    try {
      await apiFetch("/api/v1/admin/telemetry/monitor-mode", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      });
      await refreshUser();
      setAutoRefresh(true);
    } finally {
      setTogglingMonitor(false);
    }
  };

  const fetchOverview = useCallback(
    async (silent = false) => {
      if (!isSuperAdmin) return;
      if (!silent) setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (range === "custom" && appliedCustomRange) {
          sp.set("range", "custom");
          sp.set("from", appliedCustomRange.from);
          sp.set("to", appliedCustomRange.to);
        } else {
          sp.set("range", range === "custom" ? "1h" : range);
        }
        const [res, faceRes, visionRes] = await Promise.all([
          apiFetch<AdminTelemetryOverview>(
            `/api/v1/admin/telemetry/overview?${sp.toString()}`
          ),
          apiFetch<FaceServiceStatus>("/api/v1/face/status").catch(() => ({ data: null })),
          apiFetch<AdminVisionOverview>("/api/v1/admin/vision/overview").catch(() => ({ data: null })),
        ]);
        if (faceRes?.data) {
          setFaceStatus(faceRes.data);
        }
        if (visionRes?.data) {
          setVisionStatus(visionRes.data);
        }
        if (res.data) {
          setData(res.data);
          setSettingsDraft((prev) => prev ?? res.data.settings);
          if (res.data.retention) setRetentionMeta(res.data.retention);
        }
      } catch {
        if (!silent) {
          pushToast({ title: "ไม่สามารถดึงข้อมูลสุขภาพระบบได้", tone: "error" });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isSuperAdmin, range, appliedCustomRange, pushToast]
  );

  const fetchTrackedUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoadingUsers(true);
    try {
      const sp = new URLSearchParams({ range: trackerRange, limit: "100" });
      if (trackerRole !== "all") sp.set("role", trackerRole);
      if (trackerQuery.trim()) sp.set("q", trackerQuery.trim());
      const res = await apiFetch<{ items: TrackedUserSummary[] }>(
        `/api/v1/admin/telemetry/users?${sp.toString()}`
      );
      setTrackedUsers(res.data?.items ?? []);
    } catch {
      // ignore
    } finally {
      setLoadingUsers(false);
    }
  }, [isSuperAdmin, trackerRange, trackerRole, trackerQuery]);

  const fetchLogs = useCallback(
    async (append = false, beforeId = 0) => {
      if (!isSuperAdmin) return;
      setLoadingLogs(true);
      try {
        const sp = new URLSearchParams({ range: logRange, limit: "80" });
        if (logCategory !== "all") sp.set("category", logCategory);
        if (logSeverity !== "all") sp.set("severity", logSeverity);
        if (logActor.trim()) sp.set("actor", logActor.trim());
        if (logQuery.trim()) sp.set("q", logQuery.trim());
        if (append && beforeId > 0) sp.set("before_id", String(beforeId));
        const res = await apiFetch<{
          items: SystemActivityLog[];
          has_more: boolean;
          next_before_id: number;
        }>(`/api/v1/admin/telemetry/logs?${sp.toString()}`);
        const incoming = res.data?.items ?? [];
        setLogs((prev) => (append ? [...prev, ...incoming] : incoming));
        setLogsHasMore(Boolean(res.data?.has_more));
        setLogsNextBefore(res.data?.next_before_id ?? 0);
      } catch {
        // ignore
      } finally {
        setLoadingLogs(false);
      }
    },
    [isSuperAdmin, logRange, logCategory, logSeverity, logActor, logQuery]
  );

  const fetchBackups = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const res = await apiFetch<{
        items: LogBackupRun[];
        retention?: LogRetentionSummary;
      }>("/api/v1/admin/telemetry/backups");
      setBackups(res.data?.items ?? []);
      if (res.data?.retention) setRetentionMeta(res.data.retention);
    } catch {
      // ignore
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (monitorModeActive) return;
    void fetchOverview(false);
  }, [fetchOverview, monitorModeActive]);

  useEffect(() => {
    if (monitorModeActive || !autoRefresh || !isSuperAdmin || activeTab !== "overview" || range === "custom") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchOverview(true);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [monitorModeActive, autoRefresh, isSuperAdmin, activeTab, range, fetchOverview]);

  const handleSelectPresetRange = (nextRange: TelemetryRange) => {
    setAppliedCustomRange(null);
    setCustomOpen(false);
    setRange(nextRange);
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFromDraft || !customToDraft) {
      pushToast({ title: "กรุณาระบุวันและเวลาเริ่มต้นและสิ้นสุดให้ครบ", tone: "error" });
      return;
    }
    const fromD = new Date(customFromDraft);
    const toD = new Date(customToDraft);
    if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime()) || toD <= fromD) {
      pushToast({ title: "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มต้น", tone: "error" });
      return;
    }
    setAppliedCustomRange({ from: fromD.toISOString(), to: toD.toISOString() });
    setRange("custom");
    setCustomOpen(false);
  };

  const handleChartZoom = useCallback((fromIso: string, toIso: string) => {
    setAppliedCustomRange({ from: fromIso, to: toIso });
    setCustomFromDraft(toDatetimeLocalValue(fromIso));
    setCustomToDraft(toDatetimeLocalValue(toIso));
    setRange("custom");
  }, []);

  useEffect(() => {
    if (monitorModeActive) return;
    if (activeTab === "users") {
      void fetchTrackedUsers();
    } else if (activeTab === "logs") {
      void fetchLogs(false, 0);
      void fetchBackups();
    }
  }, [monitorModeActive, activeTab, fetchTrackedUsers, fetchLogs, fetchBackups]);

  const handleSaveSettings = async (overrideMode?: CongestionAlertMode) => {
    if (!settingsDraft || savingSettings) return;
    const payload: CongestionSettings = overrideMode
      ? { ...settingsDraft, mode: overrideMode }
      : settingsDraft;
    setSavingSettings(true);
    try {
      const res = await apiFetch<{ settings: CongestionSettings }>(
        "/api/v1/admin/telemetry/settings",
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
      if (res.data?.settings) setSettingsDraft(res.data.settings);
      pushToast({ title: "บันทึกการตั้งค่าแจ้งเตือนระบบแล้ว", tone: "success" });
      void fetchOverview(true);
    } catch {
      pushToast({ title: "ไม่สามารถบันทึกการตั้งค่าได้", tone: "error" });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunBackupNow = async () => {
    if (runningBackup) return;
    setRunningBackup(true);
    try {
      const res = await apiFetch<LogBackupRun>("/api/v1/admin/telemetry/backups/run", {
        method: "POST",
      });
      pushToast({
        title: "สำรองคลัง Log ลง HDD สำเร็จ",
        description: res.data
          ? `${res.data.filename} (${res.data.row_count.toLocaleString("th-TH")} แถว • ${formatBytes(res.data.file_size_bytes)})`
          : undefined,
        tone: "success",
      });
      void fetchBackups();
      void fetchLogs(false, 0);
    } catch {
      pushToast({ title: "สำรอง Log ไม่สำเร็จ", tone: "error" });
    } finally {
      setRunningBackup(false);
    }
  };

  const jumpToUserLogs = (u: TrackedUserSummary) => {
    const key = u.email || u.last_ip || u.visitor_key || u.display_name;
    setLogActor(key);
    setLogRange(trackerRange);
    setLogCategory("all");
    setLogSeverity("all");
    setActiveTab("logs");
  };

  // Precomputed chart series & ISO timestamps for drag-to-zoom
  const trafficLabels = useMemo(
    () => (data?.traffic_series ?? []).map((b) => b.label),
    [data]
  );
  const trafficTimestamps = useMemo(
    () => (data?.traffic_series ?? []).map((b) => b.bucket_start),
    [data]
  );
  const healthLabels = useMemo(
    () =>
      (data?.health_history ?? []).map(
        (h) => h.label || new Date(h.sampled_at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      ),
    [data]
  );
  const healthTimestamps = useMemo(
    () => (data?.health_history ?? []).map((h) => h.sampled_at),
    [data]
  );

  if (user && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--accent-rose)]" />
        <h1 className="mt-3 text-base font-bold text-[var(--text-primary)]">
          จำกัดสิทธิ์เฉพาะแอดมินระดับสูง (Super Admin)
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          หน้าสุขภาพระบบ กราฟเชิงลึก และคลัง Log 90 วันสงวนไว้สำหรับผู้ดูแลระดับสูงเท่านั้น
        </p>
      </div>
    );
  }

  if (monitorModeActive) {
    return (
      <LiveVisitorMonitor
        toggling={togglingMonitor}
        onDisableMonitorMode={handleDisableMonitor}
      />
    );
  }

  const live = data?.live;
  const totals = data?.totals;
  const analytics = data?.analytics;
  const retention = retentionMeta ?? data?.retention;
  const ssdPct =
    live && live.ssd_media.total_bytes > 0
      ? Math.round((live.ssd_media.used_bytes / live.ssd_media.total_bytes) * 100)
      : 0;
  const hddPct =
    live && live.hdd_originals.total_bytes > 0
      ? Math.round((live.hdd_originals.used_bytes / live.hdd_originals.total_bytes) * 100)
      : 0;

  return (
    <div className="space-y-5 pb-12">
      {/* Top Header & Global Controls */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)] md:text-xl">
              ศูนย์ติดตามสุขภาพระบบและคลัง Log 90 วัน
            </h1>
            {live && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  live.congestion_level === "congested"
                    ? "bg-red-500/15 text-red-400"
                    : live.congestion_level === "busy"
                      ? "bg-amber-500/15 text-amber-400"
                      : "bg-emerald-500/15 text-emerald-400"
                )}
              >
                <span className="h-2 w-2 rounded-full bg-current" />
                {live.congestion_level === "congested"
                  ? "โหลดสูงมาก"
                  : live.congestion_level === "busy"
                    ? "เริ่มหนาแน่น"
                    : "ระบบทำงานปกติ"}
              </span>
            )}
          </div>
          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
            ติดตาม CPU, RAM, GPU, Ping, Network, พฤติกรรมผู้ใช้/แอดมิน และสำรอง Log อัตโนมัติ 90 วัน
            {live ? ` • อัปไทม์ ${formatUptime(live.uptime_seconds)}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors",
              autoRefresh
                ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)]"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                autoRefresh ? "animate-pulse bg-[var(--accent-purple)]" : "bg-[var(--text-muted)]"
              )}
            />
            <span>{autoRefresh ? (range === "custom" ? "โหมดซูม (หยุดสดชั่วคราว)" : "อัปเดตสดทุก 2 วิ") : "หยุดอัปเดตสด"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeTab === "overview") void fetchOverview(false);
              else if (activeTab === "users") void fetchTrackedUsers();
              else {
                void fetchLogs(false, 0);
                void fetchBackups();
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Main Command Center Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "overview" as const, label: "กราฟและสุขภาพระบบ", icon: Activity },
            { id: "users" as const, label: "ติดตามผู้ใช้งาน & แอดมิน", icon: Users },
            { id: "logs" as const, label: "คลัง Log 90 วัน & สำรองข้อมูล", icon: FileSearch },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold transition-colors",
                  active
                    ? "bg-[var(--accent-purple)] text-white"
                    : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* 11 Granular Time Range Selector + Custom Picker (for Overview tab) */}
        {activeTab === "overview" && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-full border border-[var(--hairline)] bg-[var(--surface)] p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.hint}
                  onClick={() => handleSelectPresetRange(opt.value)}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
                    range === opt.value
                      ? "bg-[var(--accent-purple)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (!customFromDraft && data?.from_at) {
                    setCustomFromDraft(toDatetimeLocalValue(data.from_at));
                  }
                  if (!customToDraft && data?.to_at) {
                    setCustomToDraft(toDatetimeLocalValue(data.to_at));
                  }
                  setCustomOpen((v) => !v);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors",
                  range === "custom" || customOpen
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                <span>กำหนดเอง</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Custom Date/Time Range Picker */}
      {activeTab === "overview" && customOpen && (
        <form
          onSubmit={handleApplyCustomRange}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--accent-purple)]/40 bg-[var(--surface)] p-4"
        >
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              เวลาเริ่มต้น (จาก)
            </label>
            <input
              type="datetime-local"
              value={customFromDraft}
              onChange={(e) => setCustomFromDraft(e.target.value)}
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              เวลาสิ้นสุด (ถึง)
            </label>
            <input
              type="datetime-local"
              value={customToDraft}
              onChange={(e) => setCustomToDraft(e.target.value)}
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <span>ดูกราฟช่วงนี้</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomOpen(false)}
              className="inline-flex h-9 items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)]"
            >
              ปิด
            </button>
          </div>
        </form>
      )}

      {/* Active High-Resolution & Zoom Status Strip */}
      {activeTab === "overview" && data && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/70 px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              ความละเอียดกราฟ: จุดละ {formatBucketResolution(data.bucket_seconds)} ({data.sample_points ?? trafficLabels.length} จุด)
            </span>
            <span className="text-[var(--text-muted)]">•</span>
            <span>ระบบเก็บค่าพีคระดับ 1 วินาที (1s Peak Capture) — ลากคลุมบนกราฟใดก็ได้เพื่อซูมดูจุดพีค</span>
          </div>
          {range === "custom" && data.from_at && data.to_at && (
            <div className="flex items-center gap-2">
              <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-purple-text)]">
                {formatThaiDateTime(data.from_at)} — {formatThaiDateTime(data.to_at)}
              </span>
              <button
                type="button"
                onClick={() => handleSelectPresetRange("15m")}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple)] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>กลับสู่โหมดสด</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 1: OVERVIEW & DETAILED GRAPHS ================= */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {loading && !data ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton-shimmer h-36 rounded-2xl" />
              ))}
            </div>
          ) : (
            <>
              {/* Live Evaluation Strip */}
              {live && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="font-semibold text-[var(--text-primary)]">
                      สถานะปัจจุบัน:
                    </span>
                    <span className="text-[var(--text-secondary)]">{live.congestion_reason}</span>
                  </div>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    อัปเดตล่าสุด {formatThaiDateTime(live.sampled_at)}
                  </span>
                </div>
              )}

              {/* Live Hardware & Service Vital Cards (4 + 3) */}
              {live && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {/* Container Stack CPU (Primary = SC-Photo API + Worker Containers) */}
                    {(() => {
                      const stackCpuPct = Math.min(
                        100,
                        Number((live.container_cpu_pct + live.worker.cpu_pct).toFixed(1))
                      );
                      return (
                        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                            <span className="font-medium">CPU คอนเทนเนอร์ (SC-Photo)</span>
                            <Cpu className="h-4 w-4 text-[var(--accent-purple)]" />
                          </div>
                          <div className="mt-2 flex items-baseline justify-between">
                            <span className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                              {stackCpuPct.toFixed(1)}%
                            </span>
                            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                              API + Worker
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full bg-[var(--accent-purple)]"
                              style={{ width: `${Math.min(100, stackCpuPct)}%` }}
                            />
                          </div>
                          <dl className="tabular-nums mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
                            <div className="flex justify-between">
                              <span>API Container / Worker</span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {live.container_cpu_pct.toFixed(1)}% • {live.worker.cpu_pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Host OS (อ้างอิง • {live.cpu_cores} คอร์)</span>
                              <span className="font-medium text-[var(--text-muted)]">
                                {live.host_cpu_pct.toFixed(1)}% (Load {live.load_avg_1.toFixed(2)})
                              </span>
                            </div>
                          </dl>
                        </div>
                      );
                    })()}

                    {/* Container Stack RAM (Primary = SC-Photo API + Worker cgroup RAM) */}
                    {(() => {
                      const stackUsed = live.container_ram_bytes + (live.worker.mem_used_bytes || 0);
                      const stackLimit = live.container_ram_max_bytes + (live.worker.mem_max_bytes || 0);
                      const stackRamPct =
                        stackLimit > 0 ? Math.min(100, (stackUsed / stackLimit) * 100) : live.host_ram_pct;
                      return (
                        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                            <span className="font-medium">RAM คอนเทนเนอร์ (SC-Photo)</span>
                            <MemoryStick className="h-4 w-4 text-sky-400" />
                          </div>
                          <div className="mt-2 flex items-baseline justify-between">
                            <span className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                              {stackRamPct.toFixed(1)}%
                            </span>
                            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                              {formatBytes(stackUsed)} / {formatBytes(stackLimit)}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full bg-sky-500"
                              style={{ width: `${Math.min(100, stackRamPct)}%` }}
                            />
                          </div>
                          <dl className="tabular-nums mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
                            <div className="flex justify-between">
                              <span>API Container</span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {formatBytes(live.container_ram_bytes)} / {formatBytes(live.container_ram_max_bytes)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Worker Container • Go Heap</span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {formatBytes(live.worker.mem_used_bytes)} • {formatBytes(live.go_heap_alloc_bytes)}
                              </span>
                            </div>
                          </dl>
                        </div>
                      );
                    })()}

                    {/* Network & Active Load */}
                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span className="font-medium">เครือข่ายและความหนาแน่น</span>
                        <Network className="h-4 w-4 text-emerald-400" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                          {live.active_public_visitors ?? live.active_visitors} คนหน้าหลัก
                        </span>
                        <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                          {live.requests_per_min} req/นาที
                        </span>
                      </div>
                      <dl className="tabular-nums mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
                        <div className="flex justify-between">
                          <span>แยกออนไลน์ (หน้าหลัก / หลังบ้าน)</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            <span className="text-emerald-400">{live.active_public_visitors ?? live.active_visitors} หน้าหลัก</span>
                            {" • "}
                            <span className="text-[var(--accent-purple)]">{live.active_admin_visitors ?? 0} หลังบ้าน</span>
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>รับเข้า / ส่งออก (RX/TX)</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {formatRate(live.net_rx_bps)} / {formatRate(live.net_tx_bps)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>ปริมาณสะสม (RX / TX)</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {formatBytes(live.net_rx_total_bytes)} / {formatBytes(live.net_tx_total_bytes)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>คำขอค้าง / โหลด ZIP สด</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {live.in_flight_requests} req • {live.active_zip_streams}/{live.max_zip_streams} ZIP
                          </span>
                        </div>
                      </dl>
                    </div>

                    {/* Latency & Pings */}
                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span className="font-medium">ปิงและความหน่วง (Ping)</span>
                        <Gauge className="h-4 w-4 text-[var(--accent-rose)]" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                          {live.api_p95_ms.toFixed(0)} ms P95
                        </span>
                        <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                          เฉลี่ย {live.api_avg_ms.toFixed(1)} ms
                        </span>
                      </div>
                      <dl className="tabular-nums mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
                        <div className="flex justify-between">
                          <span>ฐานข้อมูล (DB Ping / Pool)</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {live.db_ping_ms.toFixed(1)} ms ({live.db_pool_acquired}/{live.db_pool_max})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Worker Ping</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {live.worker_ping_ms.toFixed(1)} ms
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>อินเทอร์เน็ต (WAN)</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {live.wan_reachable ? `${live.wan_ping_ms.toFixed(1)} ms` : "ออฟไลน์"}
                          </span>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {/* Worker/GPU + Tier 1 SSD + Tier 2 HDD */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-2xl border border-amber-500/30 bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <Server className="h-4 w-4 text-amber-400" />
                          การ์ดจอ GPU &amp; Worker CUDA
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            live.worker.gpu_available
                              ? "bg-emerald-500/15 text-emerald-400"
                              : live.worker.reachable
                                ? "bg-amber-500/15 text-amber-400"
                                : "bg-red-500/15 text-red-400"
                          )}
                        >
                          {live.worker.gpu_available
                            ? `${live.worker.gpu_name || "NVIDIA CUDA GPU"} • ${live.worker.gpu_temp_c}°C`
                            : live.worker.reachable
                              ? "ออนไลน์"
                              : "ไม่ตอบสนอง"}
                        </span>
                      </div>
                      {live.worker.gpu_available && (
                        <div className="mt-2.5 space-y-1">
                          <div className="tabular-nums flex justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>GPU Load: <strong className="text-amber-400">{live.worker.gpu_util_pct.toFixed(0)}%</strong></span>
                            <span>
                              VRAM {live.worker.gpu_mem_used_mb.toLocaleString("th-TH")} / {live.worker.gpu_mem_total_mb.toLocaleString("th-TH")} MiB
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full bg-amber-400"
                              style={{
                                width: `${
                                  live.worker.gpu_mem_total_mb > 0
                                    ? Math.min(100, Math.round((live.worker.gpu_mem_used_mb / live.worker.gpu_mem_total_mb) * 100))
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      <dl className="tabular-nums mt-2.5 space-y-1 text-[11px] text-[var(--text-secondary)]">
                        <div className="flex justify-between">
                          <span>Worker Container CPU / RAM</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {live.worker.cpu_pct.toFixed(1)}% • {formatBytes(live.worker.mem_used_bytes)} / {formatBytes(live.worker.mem_max_bytes)}
                          </span>
                        </div>
                      </dl>
                    </div>

                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <HardDrive className="h-4 w-4 text-[var(--accent-purple)]" />
                          Tier 1: SSD (WebP / Staging)
                        </span>
                        <span className="tabular-nums text-[11px] font-semibold text-[var(--text-secondary)]">
                          {ssdPct}%
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-purple)]"
                          style={{ width: `${ssdPct}%` }}
                        />
                      </div>
                      <div className="tabular-nums mt-2 flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>ใช้ไป {formatBytes(live.ssd_media.used_bytes)}</span>
                        <span>
                          ว่าง {formatBytes(live.ssd_media.free_bytes)} / {formatBytes(live.ssd_media.total_bytes)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <Database className="h-4 w-4 text-sky-400" />
                          Tier 2: HDD (ต้นฉบับ & Backup Log)
                        </span>
                        <span className="tabular-nums text-[11px] font-semibold text-[var(--text-secondary)]">
                          {hddPct}%
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${hddPct}%` }}
                        />
                      </div>
                      <div className="tabular-nums mt-2 flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>ใช้ไป {formatBytes(live.hdd_originals.used_bytes)}</span>
                        <span>
                          ว่าง {formatBytes(live.hdd_originals.free_bytes)} / {formatBytes(live.hdd_originals.total_bytes)}
                        </span>
                      </div>
                    </div>
                  </div>
                  {/* Detailed AI Face Search Engine Status Card */}
                  {faceStatus && (
                    <div className="rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                            <ScanFace className="h-5 w-5" />
                          </div>
                          <div>
                            <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                              สถานะระบบ AI ค้นหาใบหน้า (InsightFace)
                            </h3>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              โมเดล {faceStatus.model || "buffalo_l"} • Provider: {faceStatus.provider || "-"} • นโยบาย {faceStatus.policy_version}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                            faceStatus.available
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-amber-500/15 text-amber-400"
                          )}
                        >
                          {faceStatus.available ? "ออนไลน์ (พร้อมค้นหา)" : "กำลังเตรียมโมเดล"}
                        </span>
                      </div>

                      <div className="tabular-nums mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">สแกนแล้ว / ทั้งหมด</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {faceStatus.indexed_photos.toLocaleString("th-TH")} / {faceStatus.total_photos.toLocaleString("th-TH")}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">ใบหน้าที่ตรวจพบทั้งหมด</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--accent-purple-text)]">
                            {faceStatus.total_faces.toLocaleString("th-TH")} ใบหน้า
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">เฉลี่ยใบหน้าต่อรูป</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {faceStatus.indexed_photos > 0
                              ? (faceStatus.total_faces / faceStatus.indexed_photos).toFixed(1)
                              : "0.0"}{" "}
                            หน้า/รูป
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">คงเหลือรอสแกน</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {Math.max(0, faceStatus.total_photos - faceStatus.indexed_photos).toLocaleString("th-TH")} รูป
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1">
                        <div className="tabular-nums flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>ความคืบหน้าการทำดัชนีใบหน้า (Background Indexer)</span>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {faceStatus.total_photos > 0
                              ? `${Math.min(100, Math.round((faceStatus.indexed_photos / faceStatus.total_photos) * 100))}%`
                              : "100%"}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[var(--accent-purple)] to-indigo-500 transition-all duration-500"
                            style={{
                              width: `${
                                faceStatus.total_photos > 0
                                  ? Math.min(100, Math.round((faceStatus.indexed_photos / faceStatus.total_photos) * 100))
                                  : 100
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Detailed Multilingual Vision Semantic AI Status Card */}
                  {visionStatus && (
                    <div className="rounded-2xl border border-sky-500/30 bg-[var(--surface)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                            <Sparkles className="h-5 w-5" />
                          </div>
                          <div>
                            <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                              สถานะระบบ AI วิเคราะห์บริบทและค้นหาภาพ (Multilingual Vision AI)
                            </h3>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              โมเดล {visionStatus.model || "google/siglip-base-patch16-256-multilingual"} • อุปกรณ์: {visionStatus.device || "-"} • {visionStatus.taxonomy_size || 43} แท็กบริบท
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Link
                            href="/admin/ai"
                            className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                          >
                            เปิดดูข้อมูลบริบทภาพ
                          </Link>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                              visionStatus.ready
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-amber-500/15 text-amber-400"
                            )}
                          >
                            {visionStatus.ready ? "ออนไลน์ (พร้อมค้นหาภาษาไทย)" : "กำลังเตรียมโมเดล"}
                          </span>
                        </div>
                      </div>

                      <div className="tabular-nums mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">วิเคราะห์แล้ว / ทั้งหมด</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {visionStatus.indexed_photos.toLocaleString("th-TH")} / {visionStatus.total_ready_photos.toLocaleString("th-TH")}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">หมวดหมู่ที่จัดกลุ่มได้</p>
                          <p className="mt-0.5 text-sm font-bold text-sky-400">
                            {(visionStatus.categories?.length ?? 0).toLocaleString("th-TH")} หมวดหมู่
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">คงเหลือรอสแกน</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {visionStatus.remaining_photos.toLocaleString("th-TH")} รูป
                          </p>
                        </div>
                        <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                          <p className="text-[10px] text-[var(--text-muted)]">สแกนผิดพลาด</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                            {visionStatus.failed_photos.toLocaleString("th-TH")} รูป
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1">
                        <div className="tabular-nums flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>ความคืบหน้าการวิเคราะห์บริบทภาพอัตโนมัติ (Background Vision Indexer)</span>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {visionStatus.total_ready_photos > 0
                              ? `${Math.min(100, Math.round((visionStatus.indexed_photos / visionStatus.total_ready_photos) * 100))}%`
                              : "100%"}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all duration-500"
                            style={{
                              width: `${
                                visionStatus.total_ready_photos > 0
                                  ? Math.min(100, Math.round((visionStatus.indexed_photos / visionStatus.total_ready_photos) * 100))
                                  : 100
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Range Summary KPI Strip */}
              {totals && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                    <p className="text-[11px] text-[var(--text-muted)]">คำขอรวมช่วงที่เลือก</p>
                    <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                      {totals.requests_total.toLocaleString("th-TH")}
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      เปิดแกลเลอรี่ {totals.page_views.toLocaleString("th-TH")} ครั้ง
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                    <p className="text-[11px] text-[var(--text-muted)]">ผู้ใช้งาน & IP ไม่ซ้ำ</p>
                    <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                      พีค {totals.peak_active_visitors.toLocaleString("th-TH")} คน
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      ล็อกอิน {analytics?.unique_logged_users ?? 0} • IP {analytics?.unique_ips ?? 0}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                    <p className="text-[11px] text-[var(--text-muted)]">ยอดดาวน์โหลดภาพรวม</p>
                    <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                      {totals.total_downloads.toLocaleString("th-TH")} รูป
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      เดี่ยว {totals.single_downloads} • ZIP {totals.zip_downloads} ({totals.zip_photos_downloaded} รูป)
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                    <p className="text-[11px] text-[var(--text-muted)]">ทราฟฟิกเข้า (RX) / ออก (TX)</p>
                    <p className="tabular-nums mt-1 text-base font-bold text-[var(--text-primary)]">
                      <span className="text-sky-400">↓ {formatBytes(live?.net_rx_total_bytes ?? 0)}</span>
                      {" / "}
                      <span className="text-emerald-400">↑ {formatBytes(live?.net_tx_total_bytes ?? 0)}</span>
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      โหลดไฟล์ {formatBytes(totals.download_bytes)} • เฉลี่ย {totals.avg_latency_ms.toFixed(1)} ms
                    </p>
                  </div>

                  <div className="col-span-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 lg:col-span-1">
                    <p className="text-[11px] text-[var(--text-muted)]">ข้อผิดพลาดและลิมิต</p>
                    <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">
                      5xx: {totals.errors_5xx} • 4xx: {totals.errors_4xx ?? 0}
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Rate Limit (429): {analytics?.status_codes.rate_limit_429 ?? 0} ครั้ง
                    </p>
                  </div>
                </div>
              )}

              {/* CHART 1A & 1B: Total Requests (own scale) + Gallery Views, Active Visitors & Errors */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <MultiSeriesAreaChart
                  title="กราฟปริมาณคำขอทั้งหมด (Total Requests)"
                  subtitle={`จุดละ ${formatBucketResolution(data?.bucket_seconds)} • แยกสเกลเฉพาะคำขอทั้งหมดเพื่อให้เห็นจุดพีคชัดเจน`}
                  icon={<Activity className="h-4 w-4 text-[var(--accent-purple)]" />}
                  labels={trafficLabels}
                  timestamps={trafficTimestamps}
                  onZoomRange={handleChartZoom}
                  height={225}
                  series={[
                    {
                      key: "req",
                      label: "คำขอทั้งหมด",
                      color: "#7c3aed",
                      values: (data?.traffic_series ?? []).map((b) => b.requests_total),
                    },
                  ]}
                />

                <MultiSeriesAreaChart
                  title="กราฟเปิดดูแกลเลอรี่ ผู้ใช้งานพร้อมกัน และข้อผิดพลาด"
                  subtitle={`จุดละ ${formatBucketResolution(data?.bucket_seconds)} • คลิกป้ายเพื่อเปิด/ปิดเส้น ลากคลุมเพื่อซูม`}
                  icon={<Users className="h-4 w-4 text-sky-400" />}
                  labels={trafficLabels}
                  timestamps={trafficTimestamps}
                  onZoomRange={handleChartZoom}
                  height={225}
                  series={[
                    {
                      key: "views",
                      label: "เปิดดูแกลเลอรี่",
                      color: "#38bdf8",
                      values: (data?.traffic_series ?? []).map((b) => b.page_views),
                    },
                    {
                      key: "peak",
                      label: "พีคคนออนไลน์",
                      color: "#22c55e",
                      values: (data?.traffic_series ?? []).map((b) => b.peak_active_visitors),
                    },
                    {
                      key: "err",
                      label: "Error 4xx/5xx",
                      color: "#ef4444",
                      dashed: true,
                      values: (data?.traffic_series ?? []).map(
                        (b) => (b.errors_4xx ?? 0) + b.errors_5xx
                      ),
                    },
                  ]}
                />
              </div>

              {/* CHARTS 2 & 3: Latency/Pings + Downloads/Bandwidth */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <MultiSeriesAreaChart
                  title="กราฟความหน่วงและปิงระบบ (ms — จับค่าพีคสูงสุด)"
                  subtitle="API P95/Peak, API เฉลี่ย, ฐานข้อมูล (DB), Worker และอินเทอร์เน็ต (WAN)"
                  icon={<Wifi className="h-4 w-4 text-[var(--accent-rose)]" />}
                  labels={healthLabels}
                  timestamps={healthTimestamps}
                  onZoomRange={handleChartZoom}
                  unitSuffix=" ms"
                  height={225}
                  series={[
                    {
                      key: "p95",
                      label: "API Peak/P95",
                      color: "#e11d74",
                      values: (data?.health_history ?? []).map((h) => h.api_p95_ms),
                    },
                    {
                      key: "avg",
                      label: "API เฉลี่ย",
                      color: "#7c3aed",
                      values: (data?.health_history ?? []).map((h) => h.api_avg_ms),
                    },
                    {
                      key: "db",
                      label: "DB Ping",
                      color: "#38bdf8",
                      values: (data?.health_history ?? []).map((h) => h.db_ping_ms),
                    },
                    {
                      key: "wk",
                      label: "Worker Ping",
                      color: "#22c55e",
                      values: (data?.health_history ?? []).map((h) => h.worker_ping_ms),
                    },
                    {
                      key: "wan",
                      label: "WAN Ping",
                      color: "#f59e0b",
                      dashed: true,
                      values: (data?.health_history ?? []).map((h) => h.wan_ping_ms),
                    },
                  ]}
                />

                <MultiSeriesAreaChart
                  title="กราฟการดาวน์โหลดและปริมาณข้อมูล"
                  subtitle="ยอดดาวน์โหลดรวม รูปเดี่ยว ชุด ZIP และขนาดไฟล์ (MB)"
                  icon={<Download className="h-4 w-4 text-emerald-400" />}
                  labels={trafficLabels}
                  timestamps={trafficTimestamps}
                  onZoomRange={handleChartZoom}
                  height={225}
                  series={[
                    {
                      key: "tot_dl",
                      label: "รูปที่โหลดรวม",
                      color: "#22c55e",
                      values: (data?.traffic_series ?? []).map((b) => b.total_downloads),
                    },
                    {
                      key: "single",
                      label: "โหลดเดี่ยว",
                      color: "#38bdf8",
                      values: (data?.traffic_series ?? []).map((b) => b.single_downloads),
                    },
                    {
                      key: "zip_p",
                      label: "รูปใน ZIP",
                      color: "#7c3aed",
                      values: (data?.traffic_series ?? []).map((b) => b.zip_photos_downloaded),
                    },
                    {
                      key: "mb",
                      label: "ขนาด (MB)",
                      color: "#f59e0b",
                      dashed: true,
                      values: (data?.traffic_series ?? []).map((b) =>
                        Math.round((b.download_bytes / (1024 * 1024)) * 10) / 10
                      ),
                      format: (v) => `${v.toFixed(1)} MB`,
                    },
                  ]}
                />
              </div>

              {/* CHARTS 4 & 5: Container CPU/RAM + Dedicated NVIDIA NVIDIA CUDA GPU GPU Telemetry */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <MultiSeriesAreaChart
                  title="กราฟ CPU และ RAM คอนเทนเนอร์จริง (% — SC-Photo Stack)"
                  subtitle="แสดงค่าจริงของ API Container และ Worker Container แยกออกจาก Host OS ชัดเจน"
                  icon={<Cpu className="h-4 w-4 text-[var(--accent-purple)]" />}
                  labels={healthLabels}
                  timestamps={healthTimestamps}
                  onZoomRange={handleChartZoom}
                  unitSuffix="%"
                  fixedMax={100}
                  height={225}
                  series={[
                    {
                      key: "acpu",
                      label: "API CPU %",
                      color: "#ec4899",
                      values: (data?.health_history ?? []).map((h) => h.api_cpu_pct ?? 0),
                    },
                    {
                      key: "wcpu",
                      label: "Worker CPU %",
                      color: "#22c55e",
                      values: (data?.health_history ?? []).map((h) => h.worker_cpu_pct ?? 0),
                    },
                    {
                      key: "aram",
                      label: "API RAM %",
                      color: "#38bdf8",
                      values: (data?.health_history ?? []).map((h) => {
                        const maxB = live?.container_ram_max_bytes || 1610612736;
                        const usedB = h.api_mem_bytes || 0;
                        return usedB > 0 ? Math.min(100, Math.round((usedB / maxB) * 1000) / 10) : 0;
                      }),
                    },
                    {
                      key: "wram",
                      label: "Worker RAM %",
                      color: "#7c3aed",
                      values: (data?.health_history ?? []).map((h) => {
                        const maxB = live?.worker.mem_max_bytes || 3221225472;
                        const usedB = h.worker_mem_bytes || 0;
                        return usedB > 0 ? Math.min(100, Math.round((usedB / maxB) * 1000) / 10) : 0;
                      }),
                    },
                    {
                      key: "hcpu",
                      label: "Host OS CPU %",
                      color: "#94a3b8",
                      dashed: true,
                      values: (data?.health_history ?? []).map((h) => h.cpu_pct),
                    },
                  ]}
                />

                <MultiSeriesAreaChart
                  title={`กราฟการ์ดจอ ${live?.worker.gpu_name || "NVIDIA NVIDIA CUDA GPU"} (NVML สด)`}
                  subtitle="เปอร์เซ็นต์โหลด GPU (%), เปอร์เซ็นต์ VRAM ที่ใช้ (%) และอุณหภูมิ (°C)"
                  icon={<Sparkles className="h-4 w-4 text-amber-400" />}
                  labels={healthLabels}
                  timestamps={healthTimestamps}
                  onZoomRange={handleChartZoom}
                  unitSuffix="%"
                  fixedMax={100}
                  height={225}
                  series={[
                    {
                      key: "gpu",
                      label: "GPU Load (%)",
                      color: "#f59e0b",
                      values: (data?.health_history ?? []).map((h) => h.gpu_util_pct ?? 0),
                    },
                    {
                      key: "vram",
                      label: "VRAM Used (%)",
                      color: "#a855f7",
                      values: (data?.health_history ?? []).map((h) => {
                        const tot = live?.worker.gpu_mem_total_mb || 5754;
                        const used = h.gpu_mem_used_mb || 0;
                        return used > 0 ? Math.min(100, Math.round((used / tot) * 1000) / 10) : 0;
                      }),
                    },
                    {
                      key: "temp",
                      label: "Temp (°C)",
                      color: "#ef4444",
                      dashed: true,
                      values: (data?.health_history ?? []).map((h) => h.gpu_temp_c ?? 0),
                      format: (v) => `${Math.round(v)}°C`,
                    },
                  ]}
                />
              </div>

              {/* CHART 6: Inbound (RX) vs Outbound (TX) Network Bandwidth + Concurrency */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <MultiSeriesAreaChart
                  title="กราฟทราฟฟิกเครือข่าย รับเข้า (RX) และส่งออก (TX)"
                  subtitle="แสดงปริมาณข้อมูลรับเข้า (RX) และส่งออก (TX) หน่วย KB/s แยกเส้นชัดเจน"
                  icon={<Network className="h-4 w-4 text-sky-400" />}
                  labels={healthLabels}
                  timestamps={healthTimestamps}
                  onZoomRange={handleChartZoom}
                  height={225}
                  series={[
                    {
                      key: "rx",
                      label: "รับเข้า RX (KB/s)",
                      color: "#38bdf8",
                      values: (data?.health_history ?? []).map((h) =>
                        Math.round((h.net_rx_bps / 1024) * 10) / 10
                      ),
                      format: (v) => `${v.toFixed(1)} KB/s`,
                    },
                    {
                      key: "tx",
                      label: "ส่งออก TX (KB/s)",
                      color: "#22c55e",
                      values: (data?.health_history ?? []).map((h) =>
                        Math.round((h.net_tx_bps / 1024) * 10) / 10
                      ),
                      format: (v) => `${v.toFixed(1)} KB/s`,
                    },
                  ]}
                />

                <MultiSeriesAreaChart
                  title="กราฟคิวคำขอพร้อมกันและ Connection ฐานข้อมูล"
                  subtitle="คำขอค้าง (In-Flight), คนออนไลน์พร้อมกัน และ PostgreSQL Active Connections"
                  icon={<Database className="h-4 w-4 text-[var(--accent-purple)]" />}
                  labels={healthLabels}
                  timestamps={healthTimestamps}
                  onZoomRange={handleChartZoom}
                  height={225}
                  series={[
                    {
                      key: "inflight",
                      label: "คำขอพร้อมกัน",
                      color: "#e11d74",
                      values: (data?.health_history ?? []).map((h) => h.in_flight_requests ?? 0),
                    },
                    {
                      key: "vis",
                      label: "คนออนไลน์",
                      color: "#7c3aed",
                      values: (data?.health_history ?? []).map((h) => h.active_visitors),
                    },
                    {
                      key: "pool",
                      label: "DB Conns",
                      color: "#f59e0b",
                      dashed: true,
                      values: (data?.health_history ?? []).map((h) => h.db_pool_acquired ?? 0),
                    },
                  ]}
                />
              </div>

              {/* Audience, Devices, Browsers & HTTP Status Breakdown */}
              {analytics && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <HorizontalBreakdownList
                    title="สถานะ HTTP (Status Codes)"
                    items={[
                      { label: "2xx สำเร็จ (OK)", count: analytics.status_codes.ok_2xx, color: "#22c55e" },
                      { label: "3xx เปลี่ยนเส้นทาง", count: analytics.status_codes.redir_3xx, color: "#38bdf8" },
                      { label: "4xx คำขอผิดพลาด", count: analytics.status_codes.client_4xx, color: "#f59e0b" },
                      { label: "429 Rate Limited", count: analytics.status_codes.rate_limit_429, color: "#e11d74" },
                      { label: "5xx ข้อผิดพลาดเซิร์ฟเวอร์", count: analytics.status_codes.server_5xx, color: "#ef4444" },
                    ]}
                  />
                  <HorizontalBreakdownList
                    title="อุปกรณ์ผู้ใช้งาน (Devices)"
                    items={analytics.devices.map((d) => ({
                      label: DEVICE_LABELS[d.label] ?? d.label,
                      count: d.count,
                      color: "#7c3aed",
                    }))}
                  />
                  <HorizontalBreakdownList
                    title="เบราว์เซอร์ & แอป (Browsers)"
                    items={analytics.browsers.map((b) => ({
                      label: b.label,
                      count: b.count,
                      color: "#38bdf8",
                    }))}
                  />
                  <HorizontalBreakdownList
                    title="หมวดหมู่กิจกรรมใน Log"
                    items={analytics.categories.map((c) => ({
                      label: CATEGORY_LABELS[c.label] ?? c.label,
                      count: c.count,
                      color: "#e11d74",
                    }))}
                  />
                </div>
              )}

              {/* Endpoint Performance Table */}
              {analytics && analytics.endpoints.length > 0 && (
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                      ประสิทธิภาพแยกตามเส้นทาง API (Top Endpoints)
                    </h3>
                    <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                      {analytics.endpoints.length} เส้นทางยอดนิยม
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--hairline)] text-[11px] text-[var(--text-muted)]">
                          <th className="py-2 pr-3 font-medium">Method / Path</th>
                          <th className="py-2 px-3 text-right font-medium">จำนวนครั้ง</th>
                          <th className="py-2 px-3 text-right font-medium">เฉลี่ย (ms)</th>
                          <th className="py-2 px-3 text-right font-medium">P95 (ms)</th>
                          <th className="py-2 px-3 text-right font-medium">4xx / 5xx</th>
                          <th className="py-2 pl-3 text-right font-medium">ปริมาณข้อมูล</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums divide-y divide-[var(--hairline)]">
                        {analytics.endpoints.map((ep) => (
                          <tr key={`${ep.method}-${ep.path}`} className="hover:bg-[var(--surface-subtle)]/60">
                            <td className="py-2 pr-3 font-mono text-[11px] text-[var(--text-primary)]">
                              <span className="mr-2 rounded bg-[var(--accent-purple-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-purple-text)]">
                                {ep.method}
                              </span>
                              {ep.path}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-[var(--text-primary)]">
                              {ep.count.toLocaleString("th-TH")}
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--text-secondary)]">
                              {ep.avg_latency_ms.toFixed(1)} ms
                            </td>
                            <td className="py-2 px-3 text-right font-medium text-[var(--text-primary)]">
                              {ep.p95_latency_ms.toFixed(1)} ms
                            </td>
                            <td className="py-2 px-3 text-right">
                              <span className={cn(ep.error_4xx > 0 && "text-amber-400")}>
                                {ep.error_4xx}
                              </span>
                              {" / "}
                              <span className={cn(ep.error_5xx > 0 && "font-bold text-red-400")}>
                                {ep.error_5xx}
                              </span>
                            </td>
                            <td className="py-2 pl-3 text-right text-[var(--text-secondary)]">
                              {formatBytes(ep.total_bytes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Bottom Row: Top Downloaded + Red Congestion Alert Controls */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {/* Top Downloaded */}
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                    ภาพที่ถูกดาวน์โหลดสูงสุด
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    อันดับภาพยอดนิยมจากยอดดาวน์โหลดเดี่ยวและชุด ZIP สะสม
                  </p>
                  <div className="mt-3 space-y-2">
                    {(data?.top_downloaded ?? []).length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                        ยังไม่มีสถิติการดาวน์โหลด
                      </p>
                    ) : (
                      (data?.top_downloaded ?? []).map((p, idx) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/50 p-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="tabular-nums w-5 text-center text-xs font-bold text-[var(--text-muted)]">
                              {idx + 1}
                            </span>
                            <img
                              src={p.thumb_url}
                              alt={p.short_code}
                              className="h-10 w-14 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                #{p.short_code} • {p.album_title}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                {p.event_title}
                              </p>
                            </div>
                          </div>
                          <span className="tabular-nums shrink-0 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                            {p.download_count.toLocaleString("th-TH")} ครั้ง
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Red Congestion Alert Controls */}
                {settingsDraft && (
                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                          การควบคุมแถบแจ้งเตือนสีแดง (เมื่อคนแน่นและปิงสูง)
                        </h3>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          แจ้งเตือนผู้ใช้งานหน้าแกลเลอรี่อัตโนมัติเมื่อระบบรับโหลดหนัก
                        </p>
                      </div>
                      <AlertTriangle className="h-4 w-4 text-red-400" />
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "auto", label: "อัตโนมัติ (แนะนำ)" },
                          { id: "force_congested", label: "เปิดแจ้งเตือนสีแดงทันที" },
                          { id: "force_busy", label: "โหมดเริ่มหนาแน่น" },
                          { id: "force_normal", label: "ปิดแถบแจ้งเตือนชั่วคราว" },
                        ] as { id: CongestionAlertMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSettingsDraft({ ...settingsDraft, mode: m.id });
                            void handleSaveSettings(m.id);
                          }}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors",
                            settingsDraft.mode === m.id
                              ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                              : "border-[var(--hairline)] bg-[var(--surface-subtle)]/40 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <label className="text-[11px] text-[var(--text-secondary)]">
                        คนออนไลน์ (สีแดง)
                        <input
                          type="number"
                          value={settingsDraft.congested_visitors}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              congested_visitors: Number(e.target.value) || 0,
                            })
                          }
                          className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)]">
                        Ping P95 (ms)
                        <input
                          type="number"
                          value={settingsDraft.congested_ping_ms}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              congested_ping_ms: Number(e.target.value) || 0,
                            })
                          }
                          className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)]">
                        Req/นาที
                        <input
                          type="number"
                          value={settingsDraft.congested_rpm}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              congested_rpm: Number(e.target.value) || 0,
                            })
                          }
                          className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                        />
                      </label>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={() => void handleSaveSettings()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-55"
                      >
                        {savingSettings ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        <span>บันทึกเกณฑ์แจ้งเตือน</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================= TAB 2: REAL-TIME USER & ADMIN TRACKER ================= */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={trackerQuery}
                  onChange={(e) => setTrackerQuery(e.target.value)}
                  placeholder="ค้นหาชื่อ, อีเมล, IP..."
                  className="h-9 w-56 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>

              <select
                value={trackerRole}
                onChange={(e) => setTrackerRole(e.target.value)}
                className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="all">ทุกบทบาท</option>
                <option value="staff">เฉพาะทีมงานสภา / แอดมิน</option>
                <option value="super_admin">แอดมินระดับสูง</option>
                <option value="admin">แอดมินสภา</option>
                <option value="photographer">ช่างภาพ</option>
                <option value="student">นักเรียน (@school.edu)</option>
                <option value="guest">ผู้เยี่ยมชม (ยังไม่ล็อกอิน)</option>
              </select>

              <select
                value={trackerRange}
                onChange={(e) => setTrackerRange(e.target.value as TelemetryRange | "90d")}
                className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                {LOG_RANGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    ช่วง {o.label}
                  </option>
                ))}
              </select>
            </div>

            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              พบ {trackedUsers.length.toLocaleString("th-TH")} บัญชี / ผู้ใช้งาน
            </span>
          </div>

          {/* Mobile Card List (Tracked Users) */}
          <div className="space-y-3 md:hidden">
            {loadingUsers ? (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] py-10 text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--accent-purple)]" />
              </div>
            ) : trackedUsers.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] py-10 text-center text-xs text-[var(--text-muted)]">
                ไม่พบข้อมูลความเคลื่อนไหวในช่วงเวลาที่เลือก
              </div>
            ) : (
              trackedUsers.map((u) => (
                <div
                  key={`m-${u.actor_key}`}
                  className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {u.display_name}
                      </p>
                      {u.email && (
                        <p className="truncate text-[11px] text-[var(--text-muted)]">{u.email}</p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                        u.role === "super_admin"
                          ? "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                          : u.role === "admin" || u.role === "photographer"
                            ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                            : u.role === "student"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                      )}
                    >
                      {roleLabel(u.role)}
                    </span>
                  </div>

                  <div className="tabular-nums grid grid-cols-3 gap-2 rounded-xl bg-[var(--surface-subtle)] p-2.5 text-center text-[11px]">
                    <div>
                      <p className="text-[10px] text-[var(--text-muted)]">ความเคลื่อนไหว</p>
                      <p className="font-bold text-[var(--text-primary)]">
                        {u.total_events.toLocaleString("th-TH")}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[var(--text-muted)]">โหลด / ถูกใจ</p>
                      <p className="font-semibold text-[var(--text-primary)]">
                        {u.downloads} / {u.likes_favs}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {u.admin_actions > 0 ? "หลังบ้าน" : "เฉลี่ย"}
                      </p>
                      <p className="font-semibold text-[var(--accent-purple-text)]">
                        {u.admin_actions > 0
                          ? u.admin_actions
                          : `${u.avg_latency_ms.toFixed(0)} ms`}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    <p className="truncate font-mono text-[var(--text-primary)]">
                      IP: {u.last_ip || "-"}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">
                      {u.last_device} • {u.last_browser} ({u.last_os})
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-[var(--text-muted)]">
                      <span className="truncate font-mono">{u.last_action}</span>
                      <span className="shrink-0">{formatThaiDateTime(u.last_seen_at)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => jumpToUserLogs(u)}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] text-xs font-semibold text-[var(--accent-purple-text)] active:scale-[0.99]"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    <span>แกะรอย Log ของผู้ใช้นี้</span>
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--hairline)] bg-[var(--surface-subtle)]/60 text-[11px] text-[var(--text-muted)]">
                    <th className="px-4 py-3 font-medium">ผู้ใช้งาน / บทบาท</th>
                    <th className="px-3 py-3 text-right font-medium">ความเคลื่อนไหว</th>
                    <th className="px-3 py-3 text-right font-medium">โหลด / ถูกใจ / แอดมิน</th>
                    <th className="px-3 py-3 font-medium">IP & อุปกรณ์</th>
                    <th className="px-3 py-3 font-medium">การกระทำล่าสุด</th>
                    <th className="px-3 py-3 text-right font-medium">ใช้งานล่าสุด</th>
                    <th className="px-4 py-3 text-right font-medium">แกะรอย</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums divide-y divide-[var(--hairline)]">
                  {loadingUsers ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--accent-purple)]" />
                      </td>
                    </tr>
                  ) : trackedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        ไม่พบข้อมูลความเคลื่อนไหวในช่วงเวลาที่เลือก
                      </td>
                    </tr>
                  ) : (
                    trackedUsers.map((u) => (
                      <tr key={u.actor_key} className="hover:bg-[var(--surface-subtle)]/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {u.display_name}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                u.role === "super_admin"
                                  ? "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                                  : u.role === "admin" || u.role === "photographer"
                                    ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                                    : u.role === "student"
                                      ? "bg-emerald-500/15 text-emerald-400"
                                      : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                              )}
                            >
                              {roleLabel(u.role)}
                            </span>
                          </div>
                          {u.email && (
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {u.email}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className="font-bold text-[var(--text-primary)]">
                            {u.total_events.toLocaleString("th-TH")}
                          </span>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            เฉลี่ย {u.avg_latency_ms.toFixed(0)} ms
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right text-[11px] text-[var(--text-secondary)]">
                          <span>โหลด {u.downloads}</span> • <span>ใจ {u.likes_favs}</span>
                          {u.admin_actions > 0 && (
                            <span className="ml-1 font-semibold text-[var(--accent-purple-text)]">
                              • หลังบ้าน {u.admin_actions}
                            </span>
                          )}
                          {u.error_count > 0 && (
                            <p className="text-[10px] text-amber-400">Error {u.error_count} ครั้ง</p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-[11px]">
                          <p className="font-mono text-[var(--text-primary)]">{u.last_ip || "-"}</p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {u.last_device} • {u.last_browser} ({u.last_os})
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[11px]">
                          <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                            {u.last_action}
                          </span>
                          <p className="mt-0.5 max-w-[200px] truncate font-mono text-[10px] text-[var(--text-muted)]">
                            {u.last_path}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right text-[11px] text-[var(--text-secondary)]">
                          {formatThaiDateTime(u.last_seen_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => jumpToUserLogs(u)}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-3 text-[11px] font-semibold text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
                          >
                            <FileSearch className="h-3 w-3" />
                            <span>แกะรอย Log</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: 90-DAY LOG EXPLORER & AUTOMATED BACKUPS ================= */}
      {activeTab === "logs" && (
        <div className="space-y-5">
          {/* 90-Day Retention & Backup Status Strip */}
          <div className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                  <Archive className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    นโยบายจัดเก็บ Log ละเอียดทุกความเคลื่อนไหว (อายุจัดเก็บ {retention?.retention_days ?? 90} วันเต็ม)
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {retention?.backup_schedule_label ?? "สำรองอัตโนมัติทุก 6 ชั่วโมง (.jsonl.gz บน HDD)"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={runningBackup}
                onClick={() => void handleRunBackupNow()}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-55"
              >
                {runningBackup ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                <span>{runningBackup ? "กำลังบีบอัดและสำรอง Log..." : "สำรอง Log ลง HDD ทันที"}</span>
              </button>
            </div>

            {retention && (
              <div className="tabular-nums mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                  <p className="text-[10px] text-[var(--text-muted)]">แถว Activity Log (90 วัน)</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                    {retention.activity_log_rows.toLocaleString("th-TH")}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                  <p className="text-[10px] text-[var(--text-muted)]">จุดข้อมูลสุขภาพ (90 วัน)</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                    {retention.health_sample_rows.toLocaleString("th-TH")}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                  <p className="text-[10px] text-[var(--text-muted)]">พื้นที่ตาราง Log ในฐานข้อมูล</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                    {formatBytes(retention.total_log_bytes_db)}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                  <p className="text-[10px] text-[var(--text-muted)]">ไฟล์ Backup บน HDD</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                    {retention.backup_count} ไฟล์ ({formatBytes(retention.backup_total_bytes)})
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Log Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="ค้นหา path, action, email, IP, req_id..."
                className="h-9 w-60 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>

            <select
              value={logRange}
              onChange={(e) => setLogRange(e.target.value as TelemetryRange | "90d")}
              className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              {LOG_RANGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <select
              value={logCategory}
              onChange={(e) => setLogCategory(e.target.value)}
              className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              value={logSeverity}
              onChange={(e) => setLogSeverity(e.target.value)}
              className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="all">ทุกระดับความสำคัญ</option>
              <option value="info">Info</option>
              <option value="warn">Warn</option>
              <option value="error">Error</option>
              <option value="critical">Critical</option>
            </select>

            {logActor && (
              <button
                type="button"
                onClick={() => setLogActor("")}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white"
              >
                <span>กรองบุคคล: {logActor}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Card List (90-Day Log Explorer) */}
          <div className="space-y-2.5 md:hidden">
            {loadingLogs && logs.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] py-10 text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--accent-purple)]" />
              </div>
            ) : logs.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] py-10 text-center text-xs text-[var(--text-muted)]">
                ไม่พบรายการ Log ที่ตรงกับเงื่อนไข
              </div>
            ) : (
              logs.map((row) => {
                const expanded = expandedLogId === row.id;
                return (
                  <div
                    key={`m-log-${row.id}`}
                    className="space-y-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            severityPillClass(row.severity)
                          )}
                        >
                          {CATEGORY_LABELS[row.category] ?? row.category}
                        </span>
                        {row.status_code > 0 && (
                          <span
                            className={cn(
                              "tabular-nums font-mono text-[11px] font-bold",
                              row.status_code >= 500
                                ? "text-red-400"
                                : row.status_code >= 400
                                  ? "text-amber-400"
                                  : "text-emerald-400"
                            )}
                          >
                            {row.status_code}
                          </span>
                        )}
                      </div>
                      <span className="tabular-nums text-[10px] text-[var(--text-muted)]">
                        {formatThaiDateTime(row.created_at)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {row.action}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-secondary)]">
                        {row.method ? `${row.method} ` : ""}
                        {row.path || "-"}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">
                        {row.actor_name || row.actor_email || "ผู้เยี่ยมชม"} • {row.ip_address || "-"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(expanded ? null : row.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-primary)]"
                      >
                        {expanded ? "ซ่อน" : "ดู JSON"}
                      </button>
                    </div>

                    {expanded && (
                      <div className="space-y-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                        <p>
                          <strong>อุปกรณ์:</strong> {row.device_type} • {row.browser_name} ({row.os_name})
                        </p>
                        {row.latency_ms > 0 && (
                          <p>
                            <strong>ความหน่วง:</strong> {row.latency_ms.toFixed(1)} ms
                          </p>
                        )}
                        {row.request_id && (
                          <p className="break-all font-mono text-[10px]">
                            <strong>ReqID:</strong> {row.request_id}
                          </p>
                        )}
                        {row.detail && Object.keys(row.detail).length > 0 && (
                          <pre className="mt-1 overflow-x-auto rounded-lg bg-black/30 p-2 font-mono text-[10px] text-white/90">
                            {JSON.stringify(row.detail, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Log Stream Table (Desktop) */}
          <div className="hidden overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--hairline)] bg-[var(--surface-subtle)]/60 text-[11px] text-[var(--text-muted)]">
                    <th className="px-3 py-2.5 font-medium">เวลา</th>
                    <th className="px-3 py-2.5 font-medium">หมวด / การกระทำ</th>
                    <th className="px-3 py-2.5 font-medium">ผู้กระทำ</th>
                    <th className="px-3 py-2.5 font-medium">เส้นทาง / สถานะ</th>
                    <th className="px-3 py-2.5 font-medium">IP / อุปกรณ์</th>
                    <th className="px-3 py-2.5 text-right font-medium">ความหน่วง</th>
                    <th className="px-3 py-2.5 text-right font-medium">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums divide-y divide-[var(--hairline)]">
                  {loadingLogs && logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--accent-purple)]" />
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        ไม่พบรายการ Log ที่ตรงกับเงื่อนไข
                      </td>
                    </tr>
                  ) : (
                    logs.map((row) => {
                      const expanded = expandedLogId === row.id;
                      return (
                        <tr key={row.id} className="align-top hover:bg-[var(--surface-subtle)]/40">
                          <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-[var(--text-secondary)]">
                            {formatThaiDateTime(row.created_at)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={cn(
                                "inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                severityPillClass(row.severity)
                              )}
                            >
                              {CATEGORY_LABELS[row.category] ?? row.category}
                            </span>
                            <p className="mt-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)]">
                              {row.action}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-[11px]">
                            <p className="font-medium text-[var(--text-primary)]">
                              {row.actor_name || row.actor_email || "ผู้เยี่ยมชม"}
                            </p>
                            <p className="text-[10px] text-[var(--text-muted)]">
                              {roleLabel(row.actor_role || row.actor_type)}
                              {row.actor_email ? ` • ${row.actor_email}` : ""}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px]">
                            <div className="flex items-center gap-1.5">
                              {row.method && (
                                <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold">
                                  {row.method}
                                </span>
                              )}
                              {row.status_code > 0 && (
                                <span
                                  className={cn(
                                    "font-bold",
                                    row.status_code >= 500
                                      ? "text-red-400"
                                      : row.status_code >= 400
                                        ? "text-amber-400"
                                        : "text-emerald-400"
                                  )}
                                >
                                  {row.status_code}
                                </span>
                              )}
                              <span className="max-w-[240px] truncate text-[var(--text-primary)]">
                                {row.path || "-"}
                              </span>
                            </div>
                            {expanded && (
                              <div className="mt-2 space-y-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-2.5 font-sans text-[11px] text-[var(--text-secondary)]">
                                {row.request_id && (
                                  <p>
                                    <strong>Request ID:</strong>{" "}
                                    <span className="font-mono">{row.request_id}</span>
                                  </p>
                                )}
                                {row.query_string && (
                                  <p className="break-all">
                                    <strong>Query:</strong>{" "}
                                    <span className="font-mono">{row.query_string}</span>
                                  </p>
                                )}
                                {row.target_id && (
                                  <p>
                                    <strong>Target:</strong> {row.target_type} {row.target_id}
                                  </p>
                                )}
                                {row.referer && (
                                  <p className="break-all">
                                    <strong>Referer:</strong> {row.referer}
                                  </p>
                                )}
                                {row.user_agent && (
                                  <p className="break-all">
                                    <strong>UA:</strong> {row.user_agent}
                                  </p>
                                )}
                                {row.detail && Object.keys(row.detail).length > 0 && (
                                  <pre className="mt-1 overflow-x-auto rounded-lg bg-black/30 p-2 font-mono text-[10px] text-white/90">
                                    {JSON.stringify(row.detail, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-[11px]">
                            <p className="font-mono text-[var(--text-primary)]">
                              {row.ip_address || "-"}
                            </p>
                            <p className="text-[10px] text-[var(--text-muted)]">
                              {row.device_type} • {row.browser_name} ({row.os_name})
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] text-[var(--text-secondary)]">
                            {row.latency_ms > 0 ? `${row.latency_ms.toFixed(1)} ms` : "-"}
                            {row.bytes_sent > 0 && (
                              <p className="text-[10px] text-[var(--text-muted)]">
                                {formatBytes(row.bytes_sent)}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setExpandedLogId(expanded ? null : row.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 text-[10px] font-medium text-[var(--text-primary)]"
                            >
                              {expanded ? (
                                <>
                                  <ChevronUp className="h-3 w-3" />
                                  ซ่อน
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="h-3 w-3" />
                                  ดูเพิ่ม
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {logsHasMore && (
              <div className="border-t border-[var(--hairline)] p-3 text-center">
                <button
                  type="button"
                  disabled={loadingLogs}
                  onClick={() => void fetchLogs(true, logsNextBefore)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
                >
                  {loadingLogs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>โหลด Log ย้อนหลังเพิ่มเติม</span>
                </button>
              </div>
            )}
          </div>

          {/* Automated HDD Backup Archives List */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
            <h3 className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
              รายการไฟล์สำรองคลัง Log อัตโนมัติบน Tier 2 HDD (.jsonl.gz • เก็บย้อนหลัง 90 วัน)
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 pr-3 font-medium">ชื่อไฟล์สำรอง</th>
                    <th className="py-2 px-3 font-medium">รูปแบบ</th>
                    <th className="py-2 px-3 text-right font-medium">จำนวนแถว</th>
                    <th className="py-2 px-3 text-right font-medium">ขนาดไฟล์</th>
                    <th className="py-2 px-3 font-medium">SHA-256</th>
                    <th className="py-2 pl-3 text-right font-medium">ดาวน์โหลด</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums divide-y divide-[var(--hairline)]">
                  {backups.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-[var(--text-muted)]">
                        ยังไม่มีไฟล์สำรอง (ระบบจะสำรองอัตโนมัติทุก 6 ชม. หรือกดปุ่ม &quot;สำรอง Log ลง HDD ทันที&quot; ด้านบน)
                      </td>
                    </tr>
                  ) : (
                    backups.map((b) => (
                      <tr key={b.id} className="hover:bg-[var(--surface-subtle)]/40">
                        <td className="py-2 pr-3 font-mono text-[11px] text-[var(--text-primary)]">
                          {b.filename}
                          <p className="font-sans text-[10px] text-[var(--text-muted)]">
                            {formatThaiDateTime(b.created_at)}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-[11px]">
                          <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium">
                            {b.trigger_reason === "manual" ? "สั่งสำรองเอง" : "อัตโนมัติทุก 6 ชม."}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-[var(--text-primary)]">
                          {b.row_count.toLocaleString("th-TH")}
                        </td>
                        <td className="py-2 px-3 text-right text-[var(--text-secondary)]">
                          {formatBytes(b.file_size_bytes)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px] text-[var(--text-muted)]">
                          {b.sha256 ? `${b.sha256.slice(0, 14)}...` : "-"}
                        </td>
                        <td className="py-2 pl-3 text-right">
                          {b.status === "completed" ? (
                            <a
                              href={`/api/v1/admin/telemetry/backups/${b.id}/download`}
                              className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 text-[10px] font-semibold text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
                            >
                              <Download className="h-3 w-3" />
                              <span>.jsonl.gz</span>
                            </a>
                          ) : (
                            <span className="text-[10px] text-red-400">ล้มเหลว</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
