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

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import { Megaphone, X, ChevronRight } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import type { Announcement, AnnouncementLevel } from "@/types/api";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { AnimatedList } from "@/components/ui/animated-list";

const LEVEL_DOT: Record<AnnouncementLevel, string> = {
  info: "bg-[var(--status-info)]",
  warning: "bg-[var(--status-warning)]",
  urgent: "bg-[var(--accent-rose)]",
};

const LEVEL_LABEL: Record<AnnouncementLevel, string> = {
  info: "ประกาศทั่วไป",
  warning: "แจ้งเตือน",
  urgent: "ประกาศด่วน",
};

export function AnnouncementBanner({
  initialItems,
}: {
  initialItems?: Announcement[];
} = {}) {
  const [items, setItems] = useState<Announcement[]>(initialItems ?? []);
  const [dismissedId, setDismissedId] = useState<string>("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const didDragRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setDismissedId(localStorage.getItem("scphoto_dismissed_announcement") ?? "");
    }
    if (initialItems !== undefined) return;
    apiFetch<Announcement[]>("/api/v1/announcements")
      .then((res) => setItems(res.data ?? []))
      .catch(() => {});
  }, [initialItems]);

  const pinned = items.find((a) => a.is_pinned) ?? items[0];
  if (!pinned || items.length === 0) return null;

  const isDismissed = dismissedId === pinned.id;

  const dismissBanner = () => {
    setDismissedId(pinned.id);
    if (typeof window !== "undefined") {
      localStorage.setItem("scphoto_dismissed_announcement", pinned.id);
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    dismissBanner();
  };

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (
      Math.abs(info.offset.x) > 75 ||
      info.offset.y < -36 ||
      Math.abs(info.velocity.x) > 400
    ) {
      dismissBanner();
    } else {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  return (
    <>
      <AnimatePresence>
        {!isDismissed && (
          <motion.div
            key={pinned.id}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            drag
            dragSnapToOrigin
            dragElastic={0.35}
            dragMomentum={false}
            onDragStart={() => {
              didDragRef.current = false;
            }}
            onDrag={(_e, info) => {
              if (Math.hypot(info.offset.x, info.offset.y) > 8) {
                didDragRef.current = true;
              }
            }}
            onDragEnd={handleDragEnd}
            className="mx-auto max-w-[1800px] px-3 pt-2 md:px-6"
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (!didDragRef.current) setSheetOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSheetOpen(true);
              }}
              className="liquid-glass flex cursor-pointer items-center justify-between gap-3 rounded-full px-4 py-2 text-xs transition-colors hover:bg-[var(--glass-bg-strong)] md:text-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${LEVEL_DOT[pinned.level]}`} />
                <Megaphone className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {pinned.title}
                </span>
                <span className="hidden truncate text-[var(--text-secondary)] sm:inline">
                  {pinned.content}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {items.length > 1 && (
                  <span className="tabular-nums hidden rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] sm:inline">
                    +{items.length - 1}
                  </span>
                )}
                <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="พับแถบประกาศ"
                  className="rounded-full p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AdaptiveSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="ประกาศและข่าวสารสภานักเรียน"
        subtitle={`กำลังแสดง ${items.length} รายการ`}
      >
        <AnimatedList delay={140} className="gap-3">
          {items.map((a) => (
            <article
              key={a.id}
              className="w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--accent-purple)]/35"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <span className={`h-1.5 w-1.5 rounded-full ${LEVEL_DOT[a.level]}`} />
                  {LEVEL_LABEL[a.level]}
                </span>
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  {formatThaiDateTime(a.starts_at)}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{a.title}</h3>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                {a.content}
              </p>
            </article>
          ))}
        </AnimatedList>
      </AdaptiveSheet>
    </>
  );
}
