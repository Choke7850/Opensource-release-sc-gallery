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
import { useRef } from "react";
import { ChevronLeft, ChevronRight, Download, Flame, Heart } from "lucide-react";
import type { PhotoCard } from "@/types/api";
import { cn } from "@/lib/utils";

interface TrendingStripProps {
  photos: PhotoCard[];
  eventTitle?: string;
  onOpenPhoto: (index: number) => void;
  onViewAllTrending: () => void;
  isLiked?: (photoId: string) => boolean;
  getLikeCount?: (photo: PhotoCard) => number;
  onToggleLike?: (photo: PhotoCard) => void;
}

export function TrendingStrip({
  photos,
  eventTitle,
  onOpenPhoto,
  onViewAllTrending,
  isLiked,
  getLikeCount,
  onToggleLike,
}: TrendingStripProps) {
  const railRef = useRef<HTMLDivElement>(null);

  if (photos.length < 2) return null;

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  return (
    <section
      aria-label="ภาพกำลังมาแรง"
      className="mx-auto max-w-[1800px] px-3 pt-3 pb-1 md:px-6"
    >
      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/80 p-3 md:p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
              <Flame className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                กำลังมาแรง{eventTitle ? ` • ${eventTitle}` : ""}
              </h2>
              <p className="hidden text-[11px] text-[var(--text-muted)] sm:block">
                จัดอันดับจากยอดถูกใจ บันทึกรายการโปรด และดาวน์โหลดล่าสุด
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label="เลื่อนซ้าย"
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label="เลื่อนขวา"
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:inline-flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onViewAllTrending}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-3 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple)] hover:text-white"
            >
              <span>ดูทั้งหมด</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-0.5"
        >
          {photos.map((photo, idx) => {
            const rank = idx + 1;
            const liked = isLiked?.(photo.id) ?? false;
            const likes = getLikeCount?.(photo) ?? photo.like_count ?? 0;

            const rankClass =
              rank === 1
                ? "bg-[var(--accent-purple)] text-white"
                : rank === 2
                  ? "bg-[var(--accent-rose)] text-white"
                  : rank === 3
                    ? "bg-amber-600 text-white"
                    : "bg-black/65 text-white";

            return (
              <div
                key={photo.id}
                onClick={() => onOpenPhoto(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenPhoto(idx);
                  }
                }}
                className="group relative w-[156px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-[13px] bg-[var(--surface-subtle)] select-none sm:w-[178px] md:w-[200px]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <img
                    src={photo.thumb_url}
                    alt={`อันดับ ${rank} - ${photo.event.title} #${photo.short_code}`}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                  />

                  {/* Rank Badge Top-Left */}
                  <span
                    className={cn(
                      "tabular-nums absolute top-2 left-2 z-[2] inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-[11px] font-bold",
                      rankClass
                    )}
                  >
                    #{rank}
                  </span>

                  {/* Quick Heart Top-Right */}
                  {onToggleLike && (
                    <button
                      type="button"
                      aria-label={liked ? "ยกเลิกถูกใจรูปนี้" : "ถูกใจรูปนี้"}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(photo);
                      }}
                      className={cn(
                        "absolute top-2 right-2 z-[2] inline-flex h-7 w-7 items-center justify-center rounded-full transition-transform active:scale-90",
                        liked
                          ? "bg-[var(--accent-rose)] text-white"
                          : "bg-black/55 text-white hover:bg-black/75"
                      )}
                    >
                      <Heart className={cn("h-3.5 w-3.5", liked && "fill-current")} />
                    </button>
                  )}

                  {/* Clean Bottom Stats Scrim */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2.5 pt-6 pb-2 text-white">
                    <span className="truncate text-[10px] font-medium text-white/85">
                      {photo.album.title}
                    </span>
                    <div className="tabular-nums flex shrink-0 items-center gap-2 text-[10px] font-semibold">
                      <span className="inline-flex items-center gap-0.5">
                        <Heart className="h-3 w-3 fill-current text-[var(--accent-rose)]" />
                        {likes.toLocaleString("th-TH")}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-white/85">
                        <Download className="h-3 w-3" />
                        {photo.download_count.toLocaleString("th-TH")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
