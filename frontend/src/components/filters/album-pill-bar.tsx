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
import { useState } from "react";
import { Calendar, ChevronDown, ChevronUp, Flame, Heart, Loader2, ScanFace, Shuffle, Sparkles } from "lucide-react";
import { playTapSound } from "@/lib/sound-engine";
import type { AlbumSummary, DateFacet, SortOrder } from "@/types/api";
import { formatThaiDatePill } from "@/lib/date-bkk";
import { cn } from "@/lib/utils";

interface AlbumPillBarProps {
  albums: AlbumSummary[];
  selectedAlbums: string[];
  onToggleAlbum: (slug: string) => void;
  onClearAlbums: () => void;
  dates: DateFacet[];
  selectedDate: string;
  onSelectDate: (ymd: string) => void;
  sort?: SortOrder;
  onChangeSort?: (sort: SortOrder) => void;
  onOpenShuffle?: () => void;
  shuffleLoading?: boolean;
  faceFilterActive?: boolean;
  faceFilterLabel?: string;
  faceFilterCount?: number;
  faceFilterLoading?: boolean;
  onTriggerFaceFilter?: () => void;
}

const MAX_VISIBLE_ALBUMS = 3;

export function AlbumPillBar({
  albums,
  selectedAlbums,
  onToggleAlbum,
  onClearAlbums,
  dates,
  selectedDate,
  onSelectDate,
  sort = "newest_taken",
  onChangeSort,
  onOpenShuffle,
  shuffleLoading = false,
  faceFilterActive = false,
  faceFilterLabel,
  faceFilterCount = 0,
  faceFilterLoading = false,
  onTriggerFaceFilter,
}: AlbumPillBarProps) {
  const [showAllAlbums, setShowAllAlbums] = useState(false);

  if (albums.length === 0 && dates.length === 0 && !onChangeSort) return null;

  const visibleAlbums = showAllAlbums
    ? albums
    : albums.filter((al, idx) => idx < MAX_VISIBLE_ALBUMS || selectedAlbums.includes(al.slug));
  const hiddenCount = Math.max(0, albums.length - visibleAlbums.length);

  return (
    <div className="mx-auto max-w-[1800px] px-3 pt-2.5 md:px-6">
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
        {onChangeSort && (
          <>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onChangeSort(sort === "for_you" ? "newest_taken" : "for_you");
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.96]",
                sort === "for_you"
                  ? "bg-gradient-to-r from-[var(--accent-purple)] to-pink-500 text-white shadow-sm shadow-purple-500/30"
                  : "border border-[var(--accent-purple)]/35 bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--accent-purple-soft)]"
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>สำหรับคุณ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onChangeSort(sort === "trending" ? "newest_taken" : "trending");
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.96]",
                sort === "trending"
                  ? "bg-[var(--accent-rose)] text-white"
                  : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              )}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>มาแรง</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSort(sort === "most_liked" ? "newest_taken" : "most_liked")
              }
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.96]",
                sort === "most_liked"
                  ? "bg-[var(--accent-purple)] text-white"
                  : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <Heart className={cn("h-3.5 w-3.5", sort === "most_liked" && "fill-current")} />
              <span>ถูกใจสูงสุด</span>
            </button>
            {onOpenShuffle && (
              <button
                type="button"
                disabled={shuffleLoading}
                onClick={onOpenShuffle}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-all duration-200 hover:border-[var(--accent-purple)] hover:bg-[var(--accent-purple-soft)] hover:text-[var(--accent-purple-text)] active:scale-[0.96] disabled:opacity-60"
              >
                {shuffleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Shuffle className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                )}
                <span>สุ่มรูป</span>
              </button>
            )}
            {onTriggerFaceFilter && (
              <button
                type="button"
                disabled={faceFilterLoading}
                onClick={onTriggerFaceFilter}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.96] disabled:opacity-60",
                  faceFilterActive
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "border border-[var(--accent-purple)]/40 bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
                )}
              >
                {faceFilterLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ScanFace className="h-3.5 w-3.5" />
                )}
                <span>
                  {faceFilterActive
                    ? `AI ใบหน้า: ${faceFilterLabel || "ของฉัน"} (${faceFilterCount})`
                    : "AI กรองใบหน้า"}
                </span>
              </button>
            )}
            {(albums.length > 0 || dates.length > 1) && (
              <div className="mx-0.5 h-4 w-px shrink-0 bg-[var(--hairline)]" />
            )}
          </>
        )}

        {albums.length > 0 && (
          <>
            <button
              type="button"
              onClick={onClearAlbums}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.96]",
                selectedAlbums.length === 0
                  ? "bg-[var(--accent-purple)] text-white"
                  : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              ทั้งหมด
            </button>
            {visibleAlbums.map((al) => {
              const active = selectedAlbums.includes(al.slug);
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => onToggleAlbum(al.slug)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.96]",
                    active
                      ? "bg-[var(--accent-purple)] text-white"
                      : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <span>{al.title}</span>
                  <span className="tabular-nums ml-1 opacity-75">({al.photo_count})</span>
                </button>
              );
            })}
            {(hiddenCount > 0 || showAllAlbums) && albums.length > MAX_VISIBLE_ALBUMS && (
              <button
                type="button"
                onClick={() => setShowAllAlbums((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>{showAllAlbums ? "ย่อลง" : `อัลบั้มอื่น (+${hiddenCount})`}</span>
                {showAllAlbums ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </>
        )}

        {/* Compact Date Selector Pill (replaces 7 separate date pills to keep top bar clean) */}
        {dates.length > 1 && (
          <label className="relative ml-auto inline-flex shrink-0 items-center">
            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <select
              value={selectedDate}
              onChange={(e) => onSelectDate(e.target.value)}
              aria-label="กรองตามวันที่"
              className={cn(
                "h-8 cursor-pointer appearance-none rounded-full border pr-6 pl-8 text-xs font-medium outline-none transition-colors",
                selectedDate
                  ? "border-[var(--accent-rose)] bg-[var(--accent-rose)] text-white"
                  : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <option value="">ทุกวันที่</option>
              {dates.map((d) => (
                <option key={d.date} value={d.date} className="bg-[var(--surface)] text-[var(--text-primary)]">
                  {formatThaiDatePill(d.date)} ({d.count})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
          </label>
        )}
      </div>
    </div>
  );
}
