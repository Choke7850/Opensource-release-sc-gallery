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
import { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Camera, FolderOpen, Maximize2, ArrowUpDown, Search, RotateCcw, Sparkles } from "lucide-react";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDatePill } from "@/lib/date-bkk";
import type {
  GalleryFilterState,
  OrientationFilter,
  PhotoFacets,
  PublicVisionStatus,
  SortOrder,
} from "@/types/api";
import { cn } from "@/lib/utils";

const TIME_PRESETS = [
  { label: "ช่วงเช้า", range: "06:00 – 11:59", from: "06:00", to: "11:59" },
  { label: "เที่ยง – บ่ายต้น", range: "12:00 – 14:59", from: "12:00", to: "14:59" },
  { label: "บ่ายแก่ – เย็น", range: "15:00 – 18:59", from: "15:00", to: "18:59" },
  { label: "ช่วงค่ำ", range: "19:00 – 23:59", from: "19:00", to: "23:59" },
];

const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: "for_you", label: "✨ สำหรับคุณ (AI แนะนำตามสไตล์การดู)" },
  { value: "newest_taken", label: "ถ่ายล่าสุดก่อน" },
  { value: "trending", label: "กำลังมาแรง (ยอดฮิต)" },
  { value: "most_liked", label: "ยอดถูกใจสูงสุด" },
  { value: "most_downloaded", label: "ยอดดาวน์โหลดสูงสุด" },
  { value: "oldest_taken", label: "เรียงตามเวลาจริง (เช้า → เย็น)" },
  { value: "recently_uploaded", label: "อัปโหลดเข้าระบบล่าสุด" },
];

const QUICK_TOPIC_SUGGESTIONS = [
  "วิ่งแข่ง",
  "ขบวนพาเหรด",
  "เชียร์ลีดเดอร์",
  "สแตนด์เชียร์",
  "วงดนตรี",
  "มอบรางวัล",
  "ชุดไทย",
  "พอร์ตเทรต",
  "กลุ่มเพื่อน",
  "สภานักเรียน",
];

interface FilterPanelProps {
  open: boolean;
  onClose: () => void;
  filters: GalleryFilterState;
  facets: PhotoFacets | null;
  onPatch: (patch: Partial<GalleryFilterState>) => void;
  onResetAll: () => void;
}

export function FilterPanel({
  open,
  onClose,
  filters,
  facets,
  onPatch,
  onResetAll,
}: FilterPanelProps) {
  const [photogQuery, setPhotogQuery] = useState("");
  const [albumQuery, setAlbumQuery] = useState("");
  const [aiCatQuery, setAiCatQuery] = useState("");
  const [aiGroupFilter, setAiGroupFilter] = useState("all");
  const [aiCatsExpanded, setAiCatsExpanded] = useState(false);
  const [visionStatus, setVisionStatus] = useState<PublicVisionStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    apiFetch<PublicVisionStatus>("/api/v1/vision/status")
      .then((res) => {
        if (alive && res.data) setVisionStatus(res.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open]);

  const maxHourCount = useMemo(() => {
    const arr = facets?.hourly_histogram ?? [];
    return Math.max(1, ...arr.map((b) => b.count));
  }, [facets]);

  const filteredPhotographers = useMemo(() => {
    const list = facets?.photographers ?? [];
    const q = photogQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => p.display_name.toLowerCase().includes(q));
  }, [facets, photogQuery]);

  const filteredAlbums = useMemo(() => {
    const list = facets?.albums ?? [];
    const q = albumQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) => a.title.toLowerCase().includes(q));
  }, [facets, albumQuery]);

  const toggleAlbum = (slug: string) => {
    const exists = filters.albums.includes(slug);
    onPatch({
      albums: exists
        ? filters.albums.filter((x) => x !== slug)
        : [...filters.albums, slug],
    });
  };

  const aiCategoryGroups = useMemo(() => {
    const cats = visionStatus?.categories ?? [];
    const map = new Map<string, number>();
    let autoCount = 0;
    for (const c of cats) {
      const g = c.group || "ทั่วไป";
      map.set(g, (map.get(g) ?? 0) + 1);
      if (c.is_auto_discovered) autoCount++;
    }
    const groups = Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    return { groups, autoCount };
  }, [visionStatus]);

  const filteredAICategories = useMemo(() => {
    const cats = visionStatus?.categories ?? [];
    const q = aiCatQuery.trim().toLowerCase();
    return cats.filter((c) => {
      if (aiGroupFilter === "__auto__" && !c.is_auto_discovered) return false;
      if (aiGroupFilter !== "all" && aiGroupFilter !== "__auto__" && (c.group || "ทั่วไป") !== aiGroupFilter) {
        return false;
      }
      if (q) {
        const hay = `${c.category} ${c.group || ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [visionStatus, aiCatQuery, aiGroupFilter]);

  const startHour = filters.timeFrom ? Number(filters.timeFrom.split(":")[0]) : 0;
  const endHour = filters.timeTo ? Number(filters.timeTo.split(":")[0]) : 23;

  const togglePhotographer = (id: string) => {
    const exists = filters.photographers.includes(id);
    onPatch({
      photographers: exists
        ? filters.photographers.filter((x) => x !== id)
        : [...filters.photographers, id],
    });
  };

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="ตัวกรองละเอียด"
      subtitle="เลือกวันที่ ช่วงเวลา ช่างภาพ สัดส่วน และการเรียงลำดับ"
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>ล้างทั้งหมด</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="tabular-nums flex-1 rounded-full bg-[var(--accent-purple)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
          >
            แสดง {facets ? facets.total_matching.toLocaleString("th-TH") : "..."} รูป
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* 0A. Album / Sub-Event Filter (Easy mobile & desktop selection when event has many albums) */}
        {facets && facets.albums && facets.albums.length > 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                <FolderOpen className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                อัลบั้ม / งานย่อย ({facets.albums.length})
              </h3>
              {filters.albums.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPatch({ albums: [] })}
                  className="text-[11px] font-semibold text-[var(--accent-purple)] hover:underline"
                >
                  ล้างอัลบั้ม ({filters.albums.length})
                </button>
              )}
            </div>
            {facets.albums.length > 5 && (
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={albumQuery}
                  onChange={(e) => setAlbumQuery(e.target.value)}
                  placeholder="ค้นหาชื่ออัลบั้ม..."
                  className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>
            )}
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-1.5">
              <button
                type="button"
                onClick={() => onPatch({ albums: [] })}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors",
                  filters.albums.length === 0
                    ? "bg-[var(--accent-purple)] font-semibold text-white"
                    : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                <span>ทุกอัลบั้มในกิจกรรมนี้</span>
                <span className="tabular-nums shrink-0 opacity-80">
                  {facets.albums.reduce((s, a) => s + a.photo_count, 0).toLocaleString("th-TH")}
                </span>
              </button>
              {filteredAlbums.map((al) => {
                const active = filters.albums.includes(al.slug);
                return (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => toggleAlbum(al.slug)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors",
                      active
                        ? "bg-[var(--accent-purple)] font-semibold text-white"
                        : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                    )}
                  >
                    <span className="truncate">{al.title}</span>
                    <span className="tabular-nums shrink-0 opacity-75">
                      {al.photo_count.toLocaleString("th-TH")}
                    </span>
                  </button>
                );
              })}
              {filteredAlbums.length === 0 && (
                <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                  ไม่พบอัลบั้มที่ตรงกับ &ldquo;{albumQuery}&rdquo;
                </p>
              )}
            </div>
          </section>
        )}

        {/* 0B. Topic / Keyword Relevance Filter */}
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <Search className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
            กรองด้วยข้อความ / หัวข้อที่เกี่ยวข้อง
          </h3>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => onPatch({ q: e.target.value })}
              placeholder="พิมพ์หัวข้อ เช่น วิ่งแข่ง, ชุดไทย, คณะสีแดง, มอบรางวัล..."
              className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TOPIC_SUGGESTIONS.map((topic) => {
              const active = filters.q.trim() === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => onPatch({ q: active ? "" : topic })}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  #{topic}
                </button>
              );
            })}
          </div>
        </section>

        {/* 0. AI Context Category (300+ Granular Multilingual Vision AI Categories + Auto-Discovered) */}
        {visionStatus && visionStatus.categories && visionStatus.categories.length > 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                หมวดหมู่บริบทภาพ AI
              </h3>
              <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                {visionStatus.categories.length} หมวดหมู่
              </span>
            </div>

            {/* Category search input */}
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={aiCatQuery}
                onChange={(e) => {
                  setAiCatQuery(e.target.value);
                  if (e.target.value.trim()) setAiCatsExpanded(true);
                }}
                placeholder="ค้นหาหมวดหมู่ เช่น วิ่งแข่ง, ชุดไทย, เชียร์ลีดเดอร์, วงดนตรี..."
                className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>

            {/* Macro-group quick tabs */}
            {aiCategoryGroups.groups.length > 1 && (
              <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setAiGroupFilter("all")}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                    aiGroupFilter === "all"
                      ? "bg-[var(--accent-purple)] text-white"
                      : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  ทั้งหมด
                </button>
                {aiCategoryGroups.autoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAiGroupFilter("__auto__")}
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      aiGroupFilter === "__auto__"
                        ? "bg-emerald-500 text-white"
                        : "bg-emerald-500/12 text-emerald-400 hover:bg-emerald-500/20"
                    )}
                  >
                    AI ค้นพบเพิ่ม ({aiCategoryGroups.autoCount})
                  </button>
                )}
                {aiCategoryGroups.groups.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => setAiGroupFilter(g.name)}
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      aiGroupFilter === g.name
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
              {(aiCatsExpanded || aiCatQuery.trim() !== "" ? filteredAICategories : filteredAICategories.slice(0, 14)).map((c) => {
                const active = filters.aiCategory === c.category;
                return (
                  <button
                    key={c.category}
                    type="button"
                    onClick={() => onPatch({ aiCategory: active ? "" : c.category })}
                    className={cn(
                      "tabular-nums inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                        : c.is_auto_discovered
                          ? "border-emerald-500/35 bg-emerald-500/8 text-[var(--text-primary)] hover:bg-emerald-500/15"
                          : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                    )}
                  >
                    <span>{c.category}</span>
                    <span className="text-[10px] opacity-75">
                      {c.count.toLocaleString("th-TH")}
                    </span>
                  </button>
                );
              })}
              {filteredAICategories.length === 0 && (
                <p className="py-2 text-xs text-[var(--text-muted)]">
                  ไม่พบหมวดหมู่ที่ตรงกับ &ldquo;{aiCatQuery}&rdquo;
                </p>
              )}
            </div>

            {filteredAICategories.length > 14 && !aiCatQuery.trim() && (
              <button
                type="button"
                onClick={() => setAiCatsExpanded((v) => !v)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-purple)] hover:underline"
              >
                {aiCatsExpanded
                  ? "ย่อรายการหมวดหมู่"
                  : `ดูหมวดหมู่ทั้งหมด (${filteredAICategories.length} หมวดหมู่)`}
              </button>
            )}
          </section>
        )}

        {/* 1. Sort Order */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <ArrowUpDown className="h-3.5 w-3.5" />
            การจัดเรียง
          </h3>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPatch({ sort: opt.value })}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors",
                  filters.sort === opt.value
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                    : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Date Pills & Range */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <Calendar className="h-3.5 w-3.5" />
            วันที่ถ่ายภาพ
          </h3>
          {facets && facets.dates.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {facets.dates.map((d) => {
                const active = filters.date === d.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() =>
                      onPatch({
                        date: active ? "" : d.date,
                        dateFrom: "",
                        dateTo: "",
                      })
                    }
                    className={cn(
                      "tabular-nums rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-[var(--accent-purple)] text-white"
                        : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                    )}
                  >
                    {formatThaiDatePill(d.date)}
                    <span className="ml-1 opacity-70">({d.count})</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-[var(--text-secondary)]">
              ตั้งแต่วันที่
              <input
                type="date"
                value={filters.date || filters.dateFrom}
                onChange={(e) => onPatch({ date: "", dateFrom: e.target.value })}
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="text-[11px] text-[var(--text-secondary)]">
              ถึงวันที่
              <input
                type="date"
                value={filters.date || filters.dateTo}
                onChange={(e) => onPatch({ date: "", dateTo: e.target.value })}
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
        </section>

        {/* 3. Time Presets + 24-Hour Density Histogram + Custom Range */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <Clock className="h-3.5 w-3.5" />
            ช่วงเวลาที่ถ่าย (24 ชม.)
          </h3>

          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {TIME_PRESETS.map((p) => {
              const active = filters.timeFrom === p.from && filters.timeTo === p.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    onPatch(active ? { timeFrom: "", timeTo: "" } : { timeFrom: p.from, timeTo: p.to })
                  }
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left transition-colors",
                    active
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                      : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <div className="text-xs font-medium">{p.label}</div>
                  <div className="tabular-nums text-[10px] opacity-75">{p.range}</div>
                </button>
              );
            })}
          </div>

          {/* 24-Hour Photo Density Histogram */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>ความหนาแน่นของภาพรายชั่วโมง</span>
              <span className="tabular-nums font-medium text-[var(--text-primary)]">
                {filters.timeFrom || "00:00"} – {filters.timeTo || "23:59"}
              </span>
            </div>
            <div className="flex h-16 items-end gap-[3px] pt-2">
              {(facets?.hourly_histogram ?? Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }))).map(
                (bucket) => {
                  const pct = bucket.count > 0 ? Math.max(12, Math.round((bucket.count / maxHourCount) * 100)) : 4;
                  const inRange = bucket.hour >= startHour && bucket.hour <= endHour;
                  return (
                    <button
                      key={bucket.hour}
                      type="button"
                      title={`${String(bucket.hour).padStart(2, "0")}:00 (${bucket.count} รูป)`}
                      onClick={() =>
                        onPatch({
                          timeFrom: `${String(bucket.hour).padStart(2, "0")}:00`,
                          timeTo: `${String(bucket.hour).padStart(2, "0")}:59`,
                        })
                      }
                      className="group flex h-full flex-1 items-end"
                    >
                      <span
                        style={{ height: `${pct}%` }}
                        className={cn(
                          "w-full rounded-t-[3px] transition-colors",
                          bucket.count === 0
                            ? "bg-[var(--surface-subtle)]"
                            : inRange
                              ? "bg-[var(--accent-purple)]"
                              : "bg-[var(--text-muted)]/35 group-hover:bg-[var(--accent-purple)]/60"
                        )}
                      />
                    </button>
                  );
                }
              )}
            </div>
            <div className="tabular-nums mt-1.5 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[var(--text-secondary)]">
                ตั้งแต่เวลา
                <input
                  type="time"
                  value={filters.timeFrom}
                  onChange={(e) => onPatch({ timeFrom: e.target.value })}
                  className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="text-[11px] text-[var(--text-secondary)]">
                ถึงเวลา
                <input
                  type="time"
                  value={filters.timeTo}
                  onChange={(e) => onPatch({ timeTo: e.target.value })}
                  className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>
          </div>
        </section>

        {/* 4. Orientation */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <Maximize2 className="h-3.5 w-3.5" />
            สัดส่วนภาพ
          </h3>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                { value: "", label: "ทั้งหมด", count: facets?.total_matching },
                { value: "landscape", label: "แนวนอน", count: facets?.orientations.landscape },
                { value: "portrait", label: "แนวตั้ง", count: facets?.orientations.portrait },
                { value: "square", label: "จัตุรัส", count: facets?.orientations.square },
              ] as { value: OrientationFilter; label: string; count?: number }[]
            ).map((o) => (
              <button
                key={o.value || "all"}
                type="button"
                onClick={() => onPatch({ orientation: o.value })}
                className={cn(
                  "rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition-colors",
                  filters.orientation === o.value
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                    : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                <div>{o.label}</div>
                {o.count !== undefined && (
                  <div className="tabular-nums text-[10px] opacity-70">{o.count}</div>
                )}
              </button>
            ))}
          </div>
        </section>

        {/* 5. Multi-Select Photographers */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            <Camera className="h-3.5 w-3.5" />
            ช่างภาพ / ฝ่ายภาพ
          </h3>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={photogQuery}
              onChange={(e) => setPhotogQuery(e.target.value)}
              placeholder="ค้นหาชื่อช่างภาพ..."
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
            />
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-1.5">
            {filteredPhotographers.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">ยังไม่มีรายชื่อช่างภาพ</p>
            ) : (
              filteredPhotographers.map((p) => {
                const active = filters.photographers.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePhotographer(p.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors",
                      active
                        ? "bg-[var(--accent-purple)] font-medium text-white"
                        : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                    )}
                  >
                    <span className="truncate">{p.display_name}</span>
                    <span className="tabular-nums shrink-0 opacity-75">{p.photo_count ?? 0}</span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </AdaptiveSheet>
  );
}
