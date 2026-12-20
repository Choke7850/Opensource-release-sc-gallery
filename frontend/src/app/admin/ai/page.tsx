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
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Code2,
  Cpu,
  Edit3,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Wand2,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import {
  isMonitorAccount,
  type AdminVisionOverview,
  AdminVisionPhotoItem,
  AdminVisionPhotoList,
  VisionTag,
} from "@/types/api";
import { cn } from "@/lib/utils";

function formatDateTimeTh(iso: string): string {
  try {
    return new Date(iso).toLocaleString("th-TH", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export default function AdminVisionAIPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const monitorOnly = isMonitorAccount(user);

  const [overview, setOverview] = useState<AdminVisionOverview | null>(null);
  const [list, setList] = useState<AdminVisionPhotoList | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggeringScan, setTriggeringScan] = useState(false);
  const [reindexingAll, setReindexingAll] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [catGroupTab, setCatGroupTab] = useState("all");
  const [catsExpanded, setCatsExpanded] = useState(false);

  // Strict 2-Email Developer Face Mode state (council@example.org & superadmin@example.org ONLY)
  const canManageFaceDevMode = useMemo(() => {
    const email = (user?.email ?? "").trim().toLowerCase();
    return email === "council@example.org" || email === "superadmin@example.org";
  }, [user?.email]);
  const [faceDevMode, setFaceDevMode] = useState<{
    enabled: boolean;
    updated_by?: string;
    updated_at?: string;
  } | null>(null);
  const [togglingFaceDevMode, setTogglingFaceDevMode] = useState(false);

  useEffect(() => {
    if (!canManageFaceDevMode) return;
    apiFetch<{ enabled: boolean; can_manage: boolean; updated_by?: string; updated_at?: string }>(
      "/api/v1/admin/face/dev-mode"
    )
      .then((res) => {
        if (res.data?.can_manage) setFaceDevMode(res.data);
      })
      .catch(() => {});
  }, [canManageFaceDevMode]);

  const handleToggleFaceDevMode = async () => {
    if (!canManageFaceDevMode || togglingFaceDevMode || !faceDevMode) return;
    const nextEnabled = !faceDevMode.enabled;
    setTogglingFaceDevMode(true);
    try {
      const res = await apiFetch<{ enabled: boolean; updated_by?: string; updated_at?: string }>(
        "/api/v1/admin/face/dev-mode",
        {
          method: "PATCH",
          body: JSON.stringify({ enabled: nextEnabled }),
        }
      );
      setFaceDevMode(res.data);
      pushToast({
        title: nextEnabled
          ? "เปิดโหมดผู้พัฒนา AI ใบหน้าแล้ว"
          : "สลับกลับเป็นโหมดปกติแล้ว",
        description: nextEnabled
          ? "บัญชี council@ ใช้โควตา 30 หน้า/เดือน (10 หน้า/สัปดาห์) และตั้งชื่อได้หลายใบหน้า"
          : "บัญชี council@ กลับไปใช้โควตาปกติ (2 หน้า/เดือน, 1 หน้า/สัปดาห์) โดยไม่ล็อกหน้า",
        tone: "success",
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "ปรับตั้งค่าโหมดผู้พัฒนาไม่สำเร็จ";
      pushToast({ title: "บันทึกไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setTogglingFaceDevMode(false);
    }
  };

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 24;

  const [rescanningId, setRescanningId] = useState<string | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<AdminVisionPhotoItem | null>(null);
  const [editCategory, setEditCategory] = useState("");
  const [editTagsText, setEditTagsText] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const sp = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        });
        if (categoryFilter !== "all") sp.set("category", categoryFilter);
        if (statusFilter !== "all") sp.set("status", statusFilter);
        if (searchQuery.trim()) sp.set("q", searchQuery.trim());

        const [ovRes, listRes] = await Promise.all([
          apiFetch<AdminVisionOverview>("/api/v1/admin/vision/overview"),
          apiFetch<AdminVisionPhotoList>(`/api/v1/admin/vision/photos?${sp.toString()}`),
        ]);
        setOverview(ovRes.data);
        setList(listRes.data);
      } catch (err) {
        if (!silent) {
          const msg = err instanceof ApiError ? err.message : "โหลดข้อมูล AI วิเคราะห์ภาพไม่สำเร็จ";
          pushToast({ title: "โหลดข้อมูลไม่สำเร็จ", description: msg, tone: "error" });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [categoryFilter, statusFilter, searchQuery, offset, pushToast]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  // Auto-refresh every 2 seconds while backlog or re-classification is still running (disabled for monitor-only accounts)
  useEffect(() => {
    const busy =
      !overview ||
      !overview.ready ||
      overview.remaining_photos > 0 ||
      (overview.outdated_photos ?? 0) > 0 ||
      Boolean(overview.reindex_running);
    if (monitorOnly || !busy) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAll(true);
      }
    }, 2000);
    return () => window.clearInterval(t);
  }, [monitorOnly, overview, loadAll]);

  const handleReindexAll = async () => {
    if (reindexingAll) return;
    if (
      !window.confirm(
        "ต้องการสั่งให้ AI วิเคราะห์และจัดหมวดหมู่ใหม่ทั้งคลังภาพด้วยระบบ 300+ หมวดหมู่ละเอียด + ค้นพบหมวดหมู่อัตโนมัติใช่หรือไม่?\n\nระบบจะรันในพื้นหลังบนการ์ดจอ NVIDIA CUDA GPU โดยไม่กระทบผู้ใช้งาน"
      )
    ) {
      return;
    }
    setReindexingAll(true);
    try {
      const res = await apiFetch<{ triggered: boolean; queued_count: number; mode: string }>(
        "/api/v1/admin/vision/reindex-all",
        {
          method: "POST",
          body: JSON.stringify({ mode: "smart" }),
        }
      );
      pushToast({
        title: "เริ่มจัดหมวดหมู่ใหม่ทั้งคลังภาพแล้ว",
        description: `นำรูปภาพเข้าคิวจัดหมวดหมู่ใหม่ ${(res.data.queued_count ?? 0).toLocaleString("th-TH")} รูป + สแกนภาพใหม่ที่ยังค้างบน GPU`,
        tone: "success",
      });
      await loadAll(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "ไม่สามารถสั่งจัดหมวดหมู่ใหม่ทั้งคลังได้";
      pushToast({ title: "สั่งงานไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setReindexingAll(false);
    }
  };

  const handleTriggerScan = async () => {
    if (triggeringScan) return;
    setTriggeringScan(true);
    try {
      const res = await apiFetch<{ triggered: boolean; reset_failed: number }>(
        "/api/v1/admin/vision/rescan-missing",
        { method: "POST" }
      );
      pushToast({
        title: "สั่งเริ่มคิววิเคราะห์ภาพอัตโนมัติแล้ว",
        description:
          res.data.reset_failed > 0
            ? `รีเซ็ตภาพที่เคยล้มเหลว ${res.data.reset_failed} รูปเข้าคิวสแกนใหม่แล้ว`
            : "ระบบกำลังทยอยวิเคราะห์ภาพที่ยังไม่มีข้อมูลบริบทในพื้นหลัง",
        tone: "success",
      });
      await loadAll(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "ไม่สามารถสั่งสแกนได้";
      pushToast({ title: "สั่งสแกนไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setTriggeringScan(false);
    }
  };

  const handleRescanOne = async (photoId: string) => {
    if (rescanningId) return;
    setRescanningId(photoId);
    try {
      await apiFetch(`/api/v1/admin/vision/photos/${photoId}/rescan`, { method: "POST" });
      pushToast({ title: "วิเคราะห์บริบทภาพใหม่เรียบร้อยแล้ว", tone: "success" });
      await loadAll(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "วิเคราะห์ภาพใหม่ไม่สำเร็จ";
      pushToast({ title: "วิเคราะห์ไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setRescanningId(null);
    }
  };

  const openEditor = (item: AdminVisionPhotoItem) => {
    setEditingPhoto(item);
    setEditCategory(item.primary_category || overview?.categories?.[0]?.category || "ทั่วไป");
    setEditTagsText((item.tags || []).map((t) => t.tag).join(", "));
    setEditSummary(item.scene_summary || "");
  };

  const categoryGroups = useMemo(() => {
    const cats = overview?.categories ?? [];
    const map = new Map<string, number>();
    let autoCount = 0;
    for (const c of cats) {
      const g = c.group || "ทั่วไป";
      map.set(g, (map.get(g) ?? 0) + 1);
      if (c.is_auto_discovered) autoCount++;
    }
    return {
      groups: Array.from(map.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      autoCount,
    };
  }, [overview]);

  const filteredOverviewCategories = useMemo(() => {
    const cats = overview?.categories ?? [];
    const q = catSearch.trim().toLowerCase();
    return cats.filter((c) => {
      if (catGroupTab === "__auto__" && !c.is_auto_discovered) return false;
      if (catGroupTab !== "all" && catGroupTab !== "__auto__" && (c.group || "ทั่วไป") !== catGroupTab) {
        return false;
      }
      if (q) {
        return `${c.category} ${c.group || ""}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [overview, catSearch, catGroupTab]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto || savingEdit) return;
    setSavingEdit(true);
    try {
      const tagNames = editTagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const tags: VisionTag[] = tagNames.map((name) => ({
        tag: name,
        category: editCategory,
        score: 1.0,
      }));
      await apiFetch(`/api/v1/admin/vision/photos/${editingPhoto.photo_id}`, {
        method: "PATCH",
        body: JSON.stringify({
          primary_category: editCategory,
          tags,
          scene_summary: editSummary.trim() || `${editCategory} • ${tagNames.slice(0, 4).join(", ")}`,
        }),
      });
      pushToast({
        title: `บันทึกแท็กบริบท #${editingPhoto.short_code} แล้ว`,
        tone: "success",
      });
      setEditingPhoto(null);
      await loadAll(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "บันทึกข้อมูลไม่สำเร็จ";
      pushToast({ title: "บันทึกไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setSavingEdit(false);
    }
  };

  const outdatedPhotos = overview?.outdated_photos ?? 0;
  const freshUpToDate = Math.max(0, (overview?.indexed_photos ?? 0) - outdatedPhotos);
  const pct =
    overview && overview.total_ready_photos > 0
      ? Math.min(100, Math.round((freshUpToDate / overview.total_ready_photos) * 100))
      : 0;
  const items = list?.items ?? [];
  const total = list?.total ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)] md:text-xl">
            <Sparkles className="h-5 w-5 text-[var(--accent-purple)]" />
            <span>AI วิเคราะห์บริบทภาพ จัดหมวดหมู่ และค้นหาภาษาธรรมชาติ</span>
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            ระบบ Multilingual Vision AI สแกนบริบทภาพอัตโนมัติตั้งแต่อัปโหลดและทยอยเก็บข้อมูลรูปเก่า เพื่อให้ผู้ใช้ค้นหาด้วยคำทั่วไปภาษาไทย/อังกฤษได้แม่นยำ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/ai-stats"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle)]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
            <span>ดูสถิติ &amp; คำค้นหา AI</span>
          </Link>

          <button
            type="button"
            disabled={reindexingAll}
            onClick={() => void handleReindexAll()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Wand2 className={cn("h-3.5 w-3.5", reindexingAll && "animate-spin")} />
            <span>{reindexingAll ? "กำลังเริ่มจัดหมวดหมู่ใหม่..." : "จัดหมวดหมู่ใหม่ทั้งคลัง"}</span>
          </button>

          <button
            type="button"
            disabled={triggeringScan}
            onClick={() => void handleTriggerScan()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
          >
            <RotateCcw className={cn("h-3.5 w-3.5", triggeringScan && "animate-spin")} />
            <span>สแกนรูปที่ยังค้างทันที</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll(false)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle)]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Strict 2-Email Developer Face Mode Control Card */}
      {canManageFaceDevMode && faceDevMode && (
        <section className="rounded-3xl border border-emerald-500/35 bg-emerald-500/8 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
                <Code2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    โหมดผู้พัฒนา AI ค้นหาใบหน้า (สำหรับ council@)
                  </h2>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                      faceDevMode.enabled
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                    )}
                  >
                    {faceDevMode.enabled ? "โหมดผู้พัฒนา: เปิด" : "โหมดปกติ: ปิด"}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {faceDevMode.enabled
                    ? "เปิดใช้งานอยู่: บัญชี council@example.org สามารถค้นหาใบหน้าใครก็ได้ ตั้งชื่อเก็บหลายโปรไฟล์ใบหน้า และใช้โควตาสูงสุด 30 หน้า/เดือน (10 หน้า/สัปดาห์)"
                    : "โหมดปกติ: บัญชี council@example.org ใช้โควตาเท่าคนทั่วไป (2 หน้า/เดือน, 1 หน้า/สัปดาห์) แต่ไม่ล็อก 1 หน้า/ไอดี (บัญชีผู้ใช้อื่นทุกคนยังล็อก Face-Lock ปกติเสมอ)"}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[10px] text-emerald-400/90">
                  <ShieldCheck className="h-3 w-3" />
                  <span>
                    สิทธิ์ควบคุมจำกัดเฉพาะ 2 อีเมลแอดมินระดับสูงเท่านั้น (council@ และ superadmin@example.org)
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={togglingFaceDevMode}
              onClick={() => void handleToggleFaceDevMode()}
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold text-white transition-colors disabled:opacity-50",
                faceDevMode.enabled
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
              )}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>
                {togglingFaceDevMode
                  ? "กำลังบันทึก..."
                  : faceDevMode.enabled
                    ? "ปิดโหมดผู้พัฒนา (กลับโหมดปกติ)"
                    : "เปิดโหมดผู้พัฒนา (30 หน้า/เดือน)"}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Dedicated Photo Context & 300+ Category Catalog */}
      <div className="space-y-6">

      {/* Live Engine Card */}
      <section className="rounded-3xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {overview?.model || "google/siglip-base-patch16-256-multilingual"}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                อุปกรณ์ประมวลผล: {overview?.device || "กำลังเริ่มต้น..."} • โครงสร้างหมวดหมู่{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {overview?.taxonomy_size || 315} แนวคิดละเอียด
                </span>{" "}
                ({overview?.curated_count || 195} หมวดหลัก + {overview?.dynamic_count || 120} หมวดค้นพบอัตโนมัติ) • รุ่น{" "}
                <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px]">
                  {overview?.taxonomy_version || "v3_granular_300"}
                </code>
              </p>
            </div>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
              overview?.ready
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-amber-500/15 text-amber-400"
            )}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            <span>{overview?.ready ? "พร้อมค้นหาและวิเคราะห์อัตโนมัติ" : "กำลังโหลดโมเดล AI..."}</span>
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              ความคืบหน้าการจัดหมวดหมู่ละเอียดรุ่นล่าสุดทั้งคลังภาพ
            </span>
            <span className="tabular-nums font-bold text-[var(--text-primary)]">
              {freshUpToDate.toLocaleString("th-TH")} /{" "}
              {(overview?.total_ready_photos ?? 0).toLocaleString("th-TH")} รูป ({pct}%)
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--accent-purple)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="tabular-nums mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              อัปเดตหมวดใหม่แล้ว {freshUpToDate.toLocaleString("th-TH")} รูป
            </span>
            {outdatedPhotos > 0 && (
              <span className="text-amber-400">
                กำลังจัดหมวดหมู่ใหม่ {outdatedPhotos.toLocaleString("th-TH")} รูป
              </span>
            )}
            <span>รอสแกนบน GPU {(overview?.remaining_photos ?? 0).toLocaleString("th-TH")} รูป</span>
            <span className="text-[var(--accent-purple-text)]">
              พบ {(overview?.active_category_count ?? overview?.categories?.length ?? 0).toLocaleString("th-TH")} หมวดหมู่ใช้งานจริง
              {(overview?.auto_discovered_categories ?? 0) > 0
                ? ` (AI ค้นพบใหม่ ${overview?.auto_discovered_categories} หมวด)`
                : ""}
            </span>
            {(overview?.failed_photos ?? 0) > 0 && (
              <span className="text-[var(--accent-rose)]">
                ผิดพลาด {overview?.failed_photos} รูป
              </span>
            )}
          </div>
        </div>

        {/* Category Distribution Pills (Dynamic 300+ Searchable & Grouped) */}
        {overview && overview.categories && overview.categories.length > 0 && (
          <div className="mt-4 border-t border-[var(--hairline)] pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                <span>
                  หมวดหมู่ที่ AI แยกบริบทอัตโนมัติ ({overview.categories.length} หมวดหมู่ • คลิกเพื่อกรอง)
                </span>
              </p>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={catSearch}
                  onChange={(e) => {
                    setCatSearch(e.target.value);
                    if (e.target.value.trim()) setCatsExpanded(true);
                  }}
                  placeholder="กรองชื่อหมวดหมู่..."
                  className="h-8 w-full rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-8 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>
            </div>

            {categoryGroups.groups.length > 1 && (
              <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCatGroupTab("all")}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                    catGroupTab === "all"
                      ? "bg-[var(--accent-purple)] text-white"
                      : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  ทุกกลุ่ม ({overview.categories.length})
                </button>
                {categoryGroups.autoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCatGroupTab("__auto__")}
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      catGroupTab === "__auto__"
                        ? "bg-emerald-500 text-white"
                        : "bg-emerald-500/12 text-emerald-400 hover:bg-emerald-500/20"
                    )}
                  >
                    AI ค้นพบอัตโนมัติ ({categoryGroups.autoCount})
                  </button>
                )}
                {categoryGroups.groups.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => setCatGroupTab(g.name)}
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      catGroupTab === g.name
                        ? "bg-[var(--accent-purple)] text-white"
                        : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {g.name} ({g.count})
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setOffset(0);
                }}
                className={cn(
                  "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                  categoryFilter === "all"
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                    : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
                )}
              >
                ทุกหมวดหมู่
              </button>
              {(catsExpanded || catSearch.trim() !== ""
                ? filteredOverviewCategories
                : filteredOverviewCategories.slice(0, 24)
              ).map((c) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(c.category);
                    setOffset(0);
                  }}
                  className={cn(
                    "tabular-nums inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                    categoryFilter === c.category
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                      : c.is_auto_discovered
                        ? "border-emerald-500/35 bg-emerald-500/10 text-[var(--text-primary)] hover:bg-emerald-500/20"
                        : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  )}
                >
                  <span>{c.category}</span>
                  <span className="opacity-75">({c.count.toLocaleString("th-TH")})</span>
                </button>
              ))}
            </div>

            {filteredOverviewCategories.length > 24 && !catSearch.trim() && (
              <button
                type="button"
                onClick={() => setCatsExpanded((v) => !v)}
                className="mt-2.5 text-xs font-semibold text-[var(--accent-purple)] hover:underline"
              >
                {catsExpanded
                  ? "ย่อรายการหมวดหมู่"
                  : `แสดงหมวดหมู่ทั้งหมดอีก ${filteredOverviewCategories.length - 24} หมวดหมู่`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setOffset(0);
            }}
            placeholder="ค้นหารหัสรูป (#IMG), แท็กบริบท (เช่น กีฬาสี, เวที, กลุ่มเพื่อน), อีเวนต์..."
            className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setOffset(0);
          }}
          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
        >
          <option value="all">ทุกสถานะ</option>
          <option value="indexed">วิเคราะห์แล้ว</option>
          <option value="auto_discovered">AI ค้นพบหมวดหมู่อัตโนมัติ</option>
          <option value="unindexed">รอคิววิเคราะห์</option>
          <option value="failed">วิเคราะห์ผิดพลาด</option>
        </select>

        <span className="tabular-nums text-xs text-[var(--text-muted)]">
          พบ {total.toLocaleString("th-TH")} รูป
        </span>
      </div>

      {/* Photo Context Cards */}
      {loading && !list ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer h-64 rounded-3xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
          ไม่พบรูปภาพตามตัวกรองที่เลือก
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article
              key={item.photo_id}
              className="flex flex-col overflow-hidden rounded-3xl border border-[var(--hairline)] bg-[var(--surface)]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]">
                {item.thumb_url && (
                  <img
                    src={item.thumb_url}
                    alt={item.short_code}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <span className="tabular-nums rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                    #{item.short_code}
                  </span>
                  {item.primary_category && (
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm",
                        item.is_auto_discovered
                          ? "bg-emerald-600/90"
                          : "bg-[var(--accent-purple)]/90"
                      )}
                    >
                      {item.primary_category}
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm",
                    item.status === "indexed"
                      ? "bg-emerald-500/85 text-white"
                      : item.status === "failed"
                        ? "bg-rose-500/85 text-white"
                        : "bg-amber-500/85 text-white"
                  )}
                >
                  {item.status === "indexed"
                    ? "วิเคราะห์แล้ว"
                    : item.status === "failed"
                      ? "ผิดพลาด"
                      : "รอวิเคราะห์"}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {item.event_title} • {item.album_title}
                </p>

                {item.scene_summary ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {item.scene_summary}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] italic text-[var(--text-muted)]">
                    ยังไม่มีข้อมูลบริบท — ระบบกำลังทยอยสแกนอัตโนมัติ
                  </p>
                )}

                {item.dominant_tone && (
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                    โทนแสงภาพ: {item.dominant_tone}
                  </p>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {item.tags.map((t, idx) => (
                      <span
                        key={`${t.tag}-${idx}`}
                        className="tabular-nums inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)]"
                      >
                        <Tag className="h-2.5 w-2.5 text-[var(--accent-purple)]" />
                        <span>{t.tag}</span>
                        <span className="text-[var(--text-muted)]">
                          {Math.round((t.score || 0) * 100)}%
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 pt-3.5 text-[10px] text-[var(--text-muted)]">
                  <span>{formatDateTimeTh(item.indexed_at)}</span>
                  <div className="flex items-center gap-1.5">
                    {item.status === "indexed" && (
                      <button
                        type="button"
                        onClick={() => openEditor(item)}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>แก้แท็ก</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={rescanningId === item.photo_id}
                      onClick={() => void handleRescanOne(item.photo_id)}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-purple-text)] disabled:opacity-50"
                    >
                      <RotateCcw
                        className={cn(
                          "h-3 w-3",
                          rescanningId === item.photo_id && "animate-spin"
                        )}
                      />
                      <span>สแกนใหม่</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={offset <= 0}
            onClick={() => setOffset(Math.max(0, offset - limit))}
            className="h-9 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] disabled:opacity-40"
          >
            ก่อนหน้า
          </button>
          <span className="tabular-nums text-xs text-[var(--text-secondary)]">
            หน้า {Math.floor(offset / limit) + 1} / {Math.ceil(total / limit)}
          </span>
          <button
            type="button"
            disabled={offset + limit >= total}
            onClick={() => setOffset(offset + limit)}
            className="h-9 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] disabled:opacity-40"
          >
            ถัดไป
          </button>
        </div>
      )}

      {/* Edit Context Modal */}
      {editingPhoto && (
        <div
          onClick={() => setEditingPhoto(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                แก้ไขหมวดหมู่และแท็กบริบท #{editingPhoto.short_code}
              </h2>
              <button
                type="button"
                onClick={() => setEditingPhoto(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)]">
                หมวดหมู่หลัก (เลือกจากรายการหรือพิมพ์ชื่อหมวดใหม่ได้ทันที)
              </label>
              <input
                type="text"
                list="ai-dynamic-categories-list"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder="พิมพ์หรือเลือกหมวดหมู่..."
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
              <datalist id="ai-dynamic-categories-list">
                {(overview?.categories ?? []).map((c) => (
                  <option key={c.category} value={c.category} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)]">
                แท็กบริบท (คั่นด้วยเครื่องหมายจุลภาค , )
              </label>
              <textarea
                rows={3}
                value={editTagsText}
                onChange={(e) => setEditTagsText(e.target.value)}
                placeholder="เช่น กีฬาสี, วิ่งแข่ง, สีแดง, กลุ่มเพื่อน"
                className="mt-1.5 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)]">
                คำอธิบายบริบทภาพโดยสรุป
              </label>
              <input
                type="text"
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingPhoto(null)}
                className="h-10 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingEdit ? "กำลังบันทึก..." : "บันทึกข้อมูล"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      </div>
    </div>
  );
}
