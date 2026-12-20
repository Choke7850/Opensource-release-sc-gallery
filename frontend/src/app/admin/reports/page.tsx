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

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bug,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Radar,
  RefreshCw,
  Save,
  Search,
  Terminal,
  User,
  X,
  Zap,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast-provider";
import type {
  IssueReport,
  IssueReportAdminList,
  IssueReportStatus,
} from "@/types/api";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  IssueReportStatus,
  { label: string; badgeClass: string }
> = {
  open: {
    label: "รอดำเนินการ",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
  investigating: {
    label: "กำลังตรวจสอบ",
    badgeClass: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  },
  resolved: {
    label: "แก้ไขแล้ว",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  dismissed: {
    label: "ปิดเรื่อง",
    badgeClass: "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--hairline)]",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  bug: "บัคหน้าเว็บ",
  loading: "รูปโหลดไม่ขึ้น / ช้า",
  download: "ดาวน์โหลดรูป / ZIP",
  ai_face: "ระบบ AI ค้นหารูป",
  auth: "การเข้าสู่ระบบ",
  ui_ux: "หน้าตาเว็บ / มือถือ",
  auto_runtime: "JS Error อัตโนมัติ",
  auto_api: "API 5xx อัตโนมัติ",
  other: "อื่น ๆ",
};

function formatDateTimeTh(iso: string): string {
  try {
    return new Date(iso).toLocaleString("th-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function formatBytes(b: number): string {
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024)} KB`;
  return `${b} B`;
}

function AdminReportsContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight") || "";
  const { pushToast } = useToast();

  const [data, setData] = useState<IssueReportAdminList | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [urgencyFilter, setUrgencyFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [draftStatus, setDraftStatus] = useState<Record<string, IssueReportStatus>>({});
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [expandedStacks, setExpandedStacks] = useState<Record<string, boolean>>({});
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      if (urgencyFilter !== "all") params.set("urgency", urgencyFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      params.set("limit", "100");

      const res = await apiFetch<IssueReportAdminList>(
        `/api/v1/admin/reports?${params.toString()}`
      );
      setData(res.data);

      const nextStatus: Record<string, IssueReportStatus> = {};
      const nextNote: Record<string, string> = {};
      for (const r of res.data.reports) {
        nextStatus[r.id] = r.status;
        nextNote[r.id] = r.admin_note || "";
      }
      setDraftStatus(nextStatus);
      setDraftNote(nextNote);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "โหลดรายการรายงานปัญหาไม่สำเร็จ";
      pushToast({ title: "โหลดข้อมูลไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sourceFilter, urgencyFilter, searchQuery, pushToast]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleSaveReport = async (rep: IssueReport) => {
    if (savingId) return;
    setSavingId(rep.id);
    try {
      const nextStatus = draftStatus[rep.id] ?? rep.status;
      const nextNote = draftNote[rep.id] ?? rep.admin_note;
      await apiFetch<IssueReport>(`/api/v1/admin/reports/${rep.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          admin_note: nextNote,
        }),
      });
      pushToast({
        title: `อัปเดตเรื่อง ${rep.ticket_code} แล้ว`,
        description: `เปลี่ยนสถานะเป็น "${STATUS_META[nextStatus].label}" เรียบร้อย`,
        tone: "success",
      });
      await loadReports();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "บันทึกสถานะไม่สำเร็จ";
      pushToast({ title: "บันทึกไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setSavingId(null);
    }
  };

  const stats = data?.stats;
  const reports = data?.reports ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)] md:text-xl">
            <Bug className="h-5 w-5 text-[var(--accent-purple)]" />
            <span>ศูนย์จัดการรายงานปัญหาระบบ (Issue Reports & Auto-Monitor)</span>
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            ติดตามรายงานปัญหาจากผู้ใช้งาน รายงานเร่งด่วน พร้อมดูรูปภาพ/วิดีโอแนบ และข้อผิดพลาดที่ระบบตรวจจับอัตโนมัติ
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          <span>รีเฟรช</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">รายงานทั้งหมด</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {stats?.total ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            แก้ไขแล้ว {stats?.resolved ?? 0} เรื่อง
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-[var(--surface)] p-4">
          <p className="text-[11px] font-medium text-amber-400">รอดำเนินการ / กำลังตรวจ</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {(stats?.open ?? 0) + (stats?.investigating ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            เปิดใหม่ {stats?.open ?? 0} • กำลังตรวจ {stats?.investigating ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--accent-rose)]/35 bg-[var(--surface)] p-4">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-rose)]">
            <Zap className="h-3.5 w-3.5" />
            <span>รายงานด่วนค้างตรวจ</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--accent-rose)]">
            {stats?.urgent_open ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            จัดลำดับขึ้นบนสุดอัตโนมัติ
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-4">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-purple)]">
            <Radar className="h-3.5 w-3.5" />
            <span>ตรวจจับอัตโนมัติ (Auto)</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {stats?.auto_detected ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            JS Error / API 5xx
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาหมายเลขเรื่อง (#REP/#URG/#AUTO), หัวข้อ, ผู้แจ้ง, URL..."
            className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
        >
          <option value="all">ทุกสถานะ</option>
          <option value="open">รอดำเนินการ</option>
          <option value="investigating">กำลังตรวจสอบ</option>
          <option value="resolved">แก้ไขแล้ว</option>
          <option value="dismissed">ปิดเรื่อง</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
        >
          <option value="all">ทุกแหล่งที่มา</option>
          <option value="manual">ผู้ใช้งานแจ้งเข้ามา</option>
          <option value="auto">ระบบตรวจจับอัตโนมัติ</option>
        </select>

        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
        >
          <option value="all">ทุกระดับความเร่งด่วน</option>
          <option value="urgent">เฉพาะรายงานด่วน (Urgent)</option>
          <option value="normal">ระดับปกติ</option>
        </select>
      </div>

      {/* Report List */}
      {loading && !data ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-shimmer h-40 rounded-3xl" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            ไม่พบรายงานปัญหาตามตัวกรองที่เลือก
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            ระบบทำงานปกติและยังไม่มีรายการรายงานที่ค้างอยู่
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => {
            const isHighlighted = highlightId === rep.id;
            const stMeta = STATUS_META[rep.status] ?? STATUS_META.open;
            const imageAtts = (rep.attachments || []).filter((a) => a.media_type === "image");
            const videoAtts = (rep.attachments || []).filter((a) => a.media_type === "video");
            const stackOpen = Boolean(expandedStacks[rep.id]);

            return (
              <article
                key={rep.id}
                className={cn(
                  "rounded-3xl border bg-[var(--surface)] p-5 transition-all",
                  isHighlighted
                    ? "border-[var(--accent-purple)] ring-2 ring-[var(--accent-purple)]/40"
                    : rep.urgency === "urgent" && (rep.status === "open" || rep.status === "investigating")
                      ? "border-[var(--accent-rose)]/50"
                      : "border-[var(--hairline)]"
                )}
              >
                {/* Top Meta Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                      #{rep.ticket_code}
                    </span>

                    {rep.urgency === "urgent" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose)] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        <Zap className="h-3 w-3" />
                        <span>ด่วน (URGENT)</span>
                      </span>
                    )}

                    {rep.source === "auto" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                        <Radar className="h-3 w-3" />
                        <span>Auto-Detected</span>
                        {rep.occurrence_count > 1 && (
                          <span className="tabular-nums">• เกิดซ้ำ {rep.occurrence_count} ครั้ง</span>
                        )}
                      </span>
                    ) : (
                      <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        {CATEGORY_LABELS[rep.category] || rep.category}
                      </span>
                    )}

                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                        stMeta.badgeClass
                      )}
                    >
                      {stMeta.label}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{formatDateTimeTh(rep.created_at)}</span>
                  </span>
                </div>

                {/* Title & Description */}
                <h2 className="mt-3 text-sm font-bold text-[var(--text-primary)] md:text-base">
                  {rep.title}
                </h2>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                  {rep.description}
                </p>

                {/* Reporter & Context Info */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl bg-[var(--surface-subtle)]/60 px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <User className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                    <span>{rep.reporter_name}</span>
                    {rep.reporter_email && (
                      <span className="text-[var(--text-muted)]">({rep.reporter_email})</span>
                    )}
                  </span>
                  {rep.reporter_ip && (
                    <span className="tabular-nums text-[var(--text-muted)]">IP: {rep.reporter_ip}</span>
                  )}
                  {rep.page_url && (() => {
                    let safeHref: string | null = null;
                    try {
                      if (rep.page_url.startsWith("/") && !rep.page_url.startsWith("//") && !rep.page_url.includes("\\")) {
                        safeHref = rep.page_url;
                      } else {
                        const parsed = new URL(rep.page_url);
                        const allowedHosts = new Set(["gallery.example.org", "admin.example.org"]);
                        if (typeof window !== "undefined" && window.location.hostname) {
                          allowedHosts.add(window.location.hostname);
                        }
                        if ((parsed.protocol === "https:" || parsed.protocol === "http:") && allowedHosts.has(parsed.hostname.toLowerCase())) {
                          safeHref = parsed.toString();
                        }
                      }
                    } catch {
                      safeHref = null;
                    }
                    if (!safeHref) {
                      return (
                        <span className="inline-flex max-w-full items-center gap-1 truncate text-[var(--text-muted)]">
                          <span className="truncate">{rep.page_url}</span>
                        </span>
                      );
                    }
                    return (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1 truncate text-[var(--accent-purple)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{rep.page_url}</span>
                      </a>
                    );
                  })()}
                </div>

                {/* Attachment Note */}
                {rep.attachment_note && (
                  <div className="mt-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/40 px-3.5 py-2.5 text-xs">
                    <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                      คำอธิบายไฟล์แนบจากผู้แจ้ง:
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[var(--text-secondary)]">
                      {rep.attachment_note}
                    </p>
                  </div>
                )}

                {/* Attachments (Private Admin-Only Stream) */}
                {(imageAtts.length > 0 || videoAtts.length > 0) && (
                  <div className="mt-3 space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/30 p-3.5">
                    {imageAtts.length > 0 && (
                      <div>
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                          <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                          <span>รูปภาพที่แนบ ({imageAtts.length} รูป)</span>
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                          {imageAtts.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() =>
                                setPreviewImage({ url: att.media_url, name: att.filename })
                              }
                              className="group overflow-hidden rounded-xl border border-[var(--hairline)] bg-black/20 text-left transition-transform hover:scale-[1.02]"
                            >
                              <img
                                src={att.media_url}
                                alt={att.filename}
                                loading="lazy"
                                className="aspect-square w-full object-cover"
                              />
                              <div className="truncate px-2 py-1 text-[10px] text-[var(--text-secondary)]">
                                {formatBytes(att.size_bytes)}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {videoAtts.length > 0 && (
                      <div>
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                          <Film className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                          <span>
                            คลิปวิดีโอที่แนบ ({videoAtts[0].filename} •{" "}
                            {formatBytes(videoAtts[0].size_bytes)})
                          </span>
                        </p>
                        <video
                          src={videoAtts[0].media_url}
                          controls
                          preload="metadata"
                          playsInline
                          className="max-h-80 w-full rounded-xl bg-black"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Technical Diagnostics / User-submitted Error Logs */}
                {rep.technical_details && (
                  <div className="mt-3">
                    <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-400">
                      <Terminal className="h-3.5 w-3.5" />
                      <span>รายละเอียดเชิงเทคนิค / ข้อความ Error จากผู้แจ้ง</span>
                    </p>
                    <pre className="max-h-56 overflow-auto rounded-2xl border border-[var(--hairline)] bg-black/75 p-3 font-mono text-[11px] leading-relaxed text-sky-200">
                      {rep.technical_details}
                    </pre>
                  </div>
                )}

                {/* Auto Error Stack Trace */}
                {rep.error_stack && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStacks((prev) => ({ ...prev, [rep.id]: !prev[rep.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-purple)] hover:underline"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      <span>{stackOpen ? "ซ่อน Stack Trace" : "ดูรายละเอียด Error Stack Trace"}</span>
                    </button>
                    {stackOpen && (
                      <pre className="mt-2 max-h-56 overflow-auto rounded-2xl border border-[var(--hairline)] bg-black/75 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                        {rep.error_stack}
                      </pre>
                    )}
                  </div>
                )}

                {/* Admin Resolution Controls */}
                <div className="mt-4 flex flex-col gap-2.5 border-t border-[var(--hairline)] pt-4 md:flex-row md:items-center">
                  <select
                    value={draftStatus[rep.id] ?? rep.status}
                    onChange={(e) =>
                      setDraftStatus((prev) => ({
                        ...prev,
                        [rep.id]: e.target.value as IssueReportStatus,
                      }))
                    }
                    className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none md:w-44"
                  >
                    <option value="open">รอดำเนินการ</option>
                    <option value="investigating">กำลังตรวจสอบ</option>
                    <option value="resolved">แก้ไขแล้ว</option>
                    <option value="dismissed">ปิดเรื่อง</option>
                  </select>

                  <input
                    type="text"
                    value={draftNote[rep.id] ?? ""}
                    onChange={(e) =>
                      setDraftNote((prev) => ({ ...prev, [rep.id]: e.target.value }))
                    }
                    placeholder="บันทึกผลการแก้ไขหรือหมายเหตุถึงผู้แจ้ง (หากล็อกอิน ระบบจะส่งแจ้งเตือนกลับ)..."
                    className="h-10 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={savingId === rep.id}
                    onClick={() => void handleSaveReport(rep)}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingId === rep.id ? "กำลังบันทึก..." : "บันทึกสถานะ"}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Image Preview Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-black"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 text-xs text-white">
              <span className="truncate font-medium">{previewImage.name}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="ปิดภาพตัวอย่าง"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              className="max-h-[80dvh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="skeleton-shimmer h-16 rounded-2xl" />
          <div className="skeleton-shimmer h-40 rounded-3xl" />
        </div>
      }
    >
      <AdminReportsContent />
    </Suspense>
  );
}
