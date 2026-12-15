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
import {
  BarChart3,
  CheckCircle2,
  Cpu,
  Edit3,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast-provider";
import { AIUsageAnalyticsPanel } from "@/components/admin/ai-usage-analytics";
import type {
  AdminVisionOverview,
  AdminVisionPhotoItem,
  AdminVisionPhotoList,
  VisionTag,
} from "@/types/api";
import { cn } from "@/lib/utils";

const ALL_CATEGORIES = [
  "กีฬาและกีฬาสี",
  "ขบวนพาเหรดและกองเชียร์",
  "การแสดงและดนตรี",
  "พิธีการและมอบรางวัล",
  "ภาพกลุ่มและเพื่อน",
  "ภาพบุคคล",
  "กิจกรรมสภาและทีมงาน",
  "วิชาการและห้องเรียน",
  "บรรยากาศและสถานที่",
  "สีและบรรยากาศ",
];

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
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<"analytics" | "catalog">("analytics");
  const [overview, setOverview] = useState<AdminVisionOverview | null>(null);
  const [list, setList] = useState<AdminVisionPhotoList | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggeringScan, setTriggeringScan] = useState(false);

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

  // Auto-refresh every 8 seconds while backlog is still indexing
  useEffect(() => {
    if (!overview || (overview.remaining_photos <= 0 && overview.ready)) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAll(true);
      }
    }, 8000);
    return () => window.clearInterval(t);
  }, [overview, loadAll]);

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
    setEditCategory(item.primary_category || ALL_CATEGORIES[0]);
    setEditTagsText((item.tags || []).map((t) => t.tag).join(", "));
    setEditSummary(item.scene_summary || "");
  };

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

  const pct =
    overview && overview.total_ready_photos > 0
      ? Math.min(100, Math.round((overview.indexed_photos / overview.total_ready_photos) * 100))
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

      {/* Mode Switcher: AI Usage Analytics vs Photo Context Catalog */}
      <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[var(--surface)] p-1.5 ring-1 ring-[var(--hairline)]">
        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
            activeTab === "analytics"
              ? "bg-[var(--accent-purple)] text-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>สถิติและกราฟการใช้งาน AI (Face &amp; Vision)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
            activeTab === "catalog"
              ? "bg-[var(--accent-purple)] text-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>จัดการบริบทภาพ &amp; แท็ก AI</span>
        </button>
      </div>

      {activeTab === "analytics" && <AIUsageAnalyticsPanel />}

      {activeTab === "catalog" && (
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
                อุปกรณ์ประมวลผล: {overview?.device || "กำลังเริ่มต้น..."} • ชุดแท็กบริบทโรงเรียน{" "}
                {overview?.taxonomy_size || 43} แท็ก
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
              ความคืบหน้าการวิเคราะห์บริบทคลังภาพทั้งหมด
            </span>
            <span className="tabular-nums font-bold text-[var(--text-primary)]">
              {(overview?.indexed_photos ?? 0).toLocaleString("th-TH")} /{" "}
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
              วิเคราะห์แล้ว {(overview?.indexed_photos ?? 0).toLocaleString("th-TH")} รูป
            </span>
            <span>รอคิววิเคราะห์ {(overview?.remaining_photos ?? 0).toLocaleString("th-TH")} รูป</span>
            {(overview?.failed_photos ?? 0) > 0 && (
              <span className="text-[var(--accent-rose)]">
                ผิดพลาด {overview?.failed_photos} รูป
              </span>
            )}
          </div>
        </div>

        {/* Category Distribution Pills */}
        {overview && overview.categories && overview.categories.length > 0 && (
          <div className="mt-4 border-t border-[var(--hairline)] pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Layers className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>หมวดหมู่ที่ AI จัดกลุ่มอัตโนมัติ (คลิกเพื่อกรอง)</span>
            </p>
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
              {overview.categories.map((c) => (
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
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  )}
                >
                  <span>{c.category}</span>
                  <span className="opacity-75">({c.count.toLocaleString("th-TH")})</span>
                </button>
              ))}
            </div>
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
                    <span className="rounded-full bg-[var(--accent-purple)]/90 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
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
                หมวดหมู่หลัก
              </label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
      )}
    </div>
  );
}
