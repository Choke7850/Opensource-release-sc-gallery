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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { Bell, BellRing, CheckSquare, ImageOff, Loader2, RotateCcw, Clock } from "lucide-react";
import { buildVirtualJustifiedRows } from "@/lib/justified-layout";
import { useDragSelect } from "@/hooks/use-drag-select";
import type { FaceMatchBox } from "@/lib/face-filter-bus";
import type { EventSummary, GalleryFilterState, PhotoCard as PhotoCardType } from "@/types/api";
import { PhotoCard } from "./photo-card";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface VirtualJustifiedGridProps {
  photos: PhotoCardType[];
  loadingInitial: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  selectedIds: Set<string>;
  selectMode: boolean;
  maxSelect: number;
  dragSelectEnabled: boolean;
  mobileCols: 1 | 2 | 3;
  gridScale: number;
  filters: GalleryFilterState;
  onOpenPhoto: (index: number) => void;
  onToggleSelect: (photoId: string, globalIndex: number, shiftKey: boolean) => void;
  isLiked?: (photoId: string) => boolean;
  isFavorited?: (photoId: string) => boolean;
  getLikeCount?: (photo: PhotoCardType) => number;
  onToggleLike?: (photo: PhotoCardType) => void;
  onToggleFavorite?: (photo: PhotoCardType) => void;
  onChangeSelected: (next: Set<string>) => void;
  onEnterSelectMode: () => void;
  onSelectLimitReached: () => void;
  onSelectGroup: (ids: string[]) => void;
  onExpandFullDay: () => void;
  onResetFilters: () => void;
  activeEvent?: EventSummary;
  dropAlertSubscribed?: boolean;
  dropAlertBusy?: boolean;
  onToggleDropAlert?: () => void;
  faceMatchMap?: Map<string, FaceMatchBox>;
  showFaceCircles?: boolean;
}

export function VirtualJustifiedGrid({
  photos,
  loadingInitial,
  loadingMore,
  hasMore,
  onLoadMore,
  selectedIds,
  selectMode,
  maxSelect,
  dragSelectEnabled,
  mobileCols,
  gridScale,
  filters,
  onOpenPhoto,
  onToggleSelect,
  isLiked,
  isFavorited,
  getLikeCount,
  onToggleLike,
  onToggleFavorite,
  onChangeSelected,
  onEnterSelectMode,
  onSelectLimitReached,
  onSelectGroup,
  onExpandFullDay,
  onResetFilters,
  activeEvent,
  dropAlertSubscribed = false,
  dropAlertBusy = false,
  onToggleDropAlert,
  faceMatchMap,
  showFaceCircles = true,
}: VirtualJustifiedGridProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [scrollMargin, setScrollMargin] = useState(0);

  const { marqueeRect, isTouchSliding, shouldSuppressClick } = useDragSelect({
    containerRef: outerRef,
    items: photos,
    selectedIds,
    selectMode,
    maxSelect,
    onChangeSelected,
    onEnterSelectMode,
    onLimitReached: onSelectLimitReached,
    enabled: dragSelectEnabled && !loadingInitial && photos.length > 0,
  });

  useIsomorphicLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = el.clientWidth;
      if (nextW > 0) setWidth(nextW);
      setScrollMargin(el.offsetTop);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [loadingInitial, photos.length]);

  const effectiveWidth = width > 0 ? width : 0;

  const isMobile = effectiveWidth > 0 && effectiveWidth < 768;
  const isTablet = effectiveWidth >= 768 && effectiveWidth < 1280;
  const baseRowHeight = isMobile ? 200 : isTablet ? 235 : 270;
  const targetRowHeight = Math.round(baseRowHeight * (gridScale / 100));
  const gap = isMobile ? 6 : 10;

  const rows = useMemo(
    () =>
      effectiveWidth > 0
        ? buildVirtualJustifiedRows(
            photos,
            effectiveWidth,
            targetRowHeight,
            gap,
            isMobile ? mobileCols : undefined
          )
        : [],
    [photos, effectiveWidth, targetRowHeight, gap, isMobile, mobileCols]
  );

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: (idx) => rows[idx]?.height ?? 260,
    overscan: 6,
    scrollMargin,
  });

  const virtualItems = virtualizer.getVirtualItems();

  // Trigger Cursor Pagination ~2 viewports before the bottom
  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (hasMore && !loadingMore && last.index >= rows.length - 5) {
      onLoadMore();
    }
  }, [virtualItems, hasMore, loadingMore, rows.length, onLoadMore]);

  // Stage 1: Clean Shimmer Skeleton while waiting for initial JSON
  if (loadingInitial) {
    return (
      <div className="mx-auto max-w-[1800px] px-3 pt-6 pb-28 md:px-6">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 15 }).map((_, i) => (
            <div
              key={i}
              className="skeleton-shimmer aspect-[3/2] rounded-[13px]"
            />
          ))}
        </div>
      </div>
    );
  }

  // Smart Empty State
  if (photos.length === 0) {
    const hasTimeFilter = Boolean(filters.timeFrom || filters.timeTo);
    const hasAnyFilter = Boolean(
      filters.date ||
        filters.dateFrom ||
        filters.dateTo ||
        hasTimeFilter ||
        filters.albums.length > 0 ||
        filters.photographers.length > 0 ||
        filters.orientation ||
        filters.q.trim()
    );

    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--hairline)]">
          {!hasAnyFilter && activeEvent ? (
            <BellRing className="h-6 w-6 text-[var(--accent-purple)]" />
          ) : (
            <ImageOff className="h-6 w-6 text-[var(--text-muted)]" />
          )}
        </div>
        {!hasAnyFilter && activeEvent && (
          <span className="mt-3 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)]">
            Coming Soon • กำลังเตรียมภาพถ่าย
          </span>
        )}
        <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          {hasTimeFilter
            ? `ไม่พบรูปภาพในช่วงเวลา ${filters.timeFrom || "00:00"} – ${filters.timeTo || "23:59"}`
            : hasAnyFilter
              ? "ไม่พบรูปภาพที่ตรงกับเงื่อนไขตัวกรอง"
              : activeEvent
                ? `ภาพกิจกรรม "${activeEvent.title}" กำลังจะลงคลังเร็วๆ นี้`
                : "ยังไม่มีรูปภาพที่เผยแพร่ในกิจกรรมนี้"}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {hasAnyFilter
            ? "ลองขยายช่วงเวลา หรือล้างตัวกรองบางข้อเพื่อดูรูปภาพทั้งหมดในช่วงกิจกรรม"
            : "ช่างภาพสภานักเรียนกำลังคัดและแต่งภาพ กดตั้งแจ้งเตือนไว้เพื่อรับการแจ้งเตือนทันทีเมื่อรูปลงคลัง"}
        </p>
        {!hasAnyFilter && activeEvent && onToggleDropAlert && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={dropAlertBusy}
              onClick={onToggleDropAlert}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-60"
            >
              {dropAlertBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : dropAlertSubscribed ? (
                <BellRing className="h-4 w-4" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              <span>
                {dropAlertSubscribed
                  ? "ตั้งแจ้งเตือนไว้แล้ว (แตะเพื่อยกเลิก)"
                  : "เตือนฉันเมื่อลงรูปงานนี้"}
              </span>
            </button>
            {(activeEvent.alert_count ?? 0) > 0 && (
              <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                มีเพื่อนรอแจ้งเตือนงานนี้แล้ว {(activeEvent.alert_count ?? 0).toLocaleString("th-TH")} คน
              </p>
            )}
          </div>
        )}
        {hasAnyFilter && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {hasTimeFilter && (
              <button
                type="button"
                onClick={onExpandFullDay}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <Clock className="h-3.5 w-3.5" />
                ขยายเป็นดูทั้งวัน
              </button>
            )}
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={outerRef}
      className="mx-auto max-w-[1800px] px-3 pt-3 pb-32 select-none md:px-6"
    >
      {selectMode && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-purple)]/25 bg-[var(--accent-purple-soft)]/50 px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
          <span>
            <strong className="text-[var(--text-primary)]">โหมดเลือกหลายรูป:</strong>{" "}
            <span className="hidden md:inline">
              ลากเมาส์คลุมหลายรูปได้ทันที หรือกด Shift+คลิก เพื่อเลือกเป็นช่วง
            </span>
            <span className="md:hidden">
              แตะเพื่อเลือก หรือกดค้าง/ปัดแนวนอนแล้วลากนิ้วผ่านรูปเพื่อติ๊กอัตโนมัติ
            </span>
          </span>
          <span className="tabular-nums shrink-0 font-semibold text-[var(--accent-purple)]">
            {selectedIds.size}/{maxSelect}
          </span>
        </div>
      )}

      <div ref={containerRef} className="relative min-h-[68vh] w-full">
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            position: "relative",
            width: "100%",
          }}
        >
          {virtualItems.map((vItem) => {
            const row = rows[vItem.index];
            if (!row) return null;
            const top = vItem.start - scrollMargin;

            if (row.kind === "divider") {
              return (
                <div
                  key={row.key}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: `${row.height}px`,
                    transform: `translateY(${top}px)`,
                  }}
                  className="flex items-end justify-between pb-2.5"
                >
                  <div className="flex items-baseline gap-2.5">
                    <h3 className="text-xs font-semibold tracking-tight text-[var(--text-primary)] md:text-sm">
                      {row.label}
                    </h3>
                    <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                      {row.count} รูป
                    </span>
                  </div>
                  {selectMode && (
                    <button
                      type="button"
                      onClick={() => onSelectGroup(row.photoIds)}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--accent-purple)] hover:bg-[var(--accent-purple-soft)]"
                    >
                      <CheckSquare className="h-3 w-3" />
                      เลือกช่วงเวลานี้
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div
                key={row.key}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${row.height}px`,
                  transform: `translateY(${top}px)`,
                  gap: `${gap}px`,
                }}
                className="flex items-start"
              >
                {row.boxes.map((box) => (
                  <PhotoCard
                    key={box.photo.id}
                    photo={box.photo}
                    globalIndex={box.globalIndex}
                    width={box.width}
                    height={box.height}
                    selected={selectedIds.has(box.photo.id)}
                    selectMode={selectMode}
                    liked={isLiked?.(box.photo.id) ?? false}
                    favorited={isFavorited?.(box.photo.id) ?? false}
                    likeCount={getLikeCount?.(box.photo) ?? box.photo.like_count ?? 0}
                    priority={box.globalIndex < 6}
                    highPriority={box.globalIndex < 2}
                    onOpen={() => onOpenPhoto(box.globalIndex)}
                    onToggleSelect={(shift) =>
                      onToggleSelect(box.photo.id, box.globalIndex, shift)
                    }
                    onToggleLike={onToggleLike ? () => onToggleLike(box.photo) : undefined}
                    onToggleFavorite={
                      onToggleFavorite ? () => onToggleFavorite(box.photo) : undefined
                    }
                    shouldSuppressClick={shouldSuppressClick}
                    faceMatch={faceMatchMap?.get(box.photo.id)}
                    showFaceCircle={showFaceCircles}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {loadingMore && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer aspect-[3/2] rounded-[13px]" />
          ))}
        </div>
      )}

      {/* Desktop Marquee Rubber-Band Selection Box */}
      {marqueeRect && (
        <div
          aria-hidden="true"
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
          }}
          className="pointer-events-none fixed z-[75] rounded-lg border-[1.5px] border-[var(--accent-purple)] bg-[var(--accent-purple)]/20 shadow-[0_0_0_1px_rgba(255,255,255,0.12)_inset]"
        />
      )}

      {/* Mobile Samsung-style Slide-to-Select Active Badge */}
      {isTouchSliding && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[80] flex justify-center px-4">
          <div className="liquid-glass-strong inline-flex items-center gap-2 rounded-full border border-[var(--accent-purple)]/50 px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-purple)]" />
            <span>กำลังลากเลือก ({selectedIds.size}/{maxSelect} รูป)</span>
          </div>
        </div>
      )}
    </div>
  );
}
