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

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { GalleryFilterState, PhotoFacets } from "@/types/api";
import { formatThaiDatePill } from "@/lib/date-bkk";

const ORIENT_LABEL: Record<string, string> = {
  landscape: "แนวนอน",
  portrait: "แนวตั้ง",
  square: "จัตุรัส",
};

const SORT_LABEL: Record<string, string> = {
  trending: "กำลังมาแรง",
  most_liked: "ยอดถูกใจสูงสุด",
  oldest_taken: "เรียงเช้าไปเย็น",
  recently_uploaded: "อัปโหลดล่าสุด",
  most_downloaded: "ดาวน์โหลดสูงสุด",
};

interface ActiveFilterChipsProps {
  filters: GalleryFilterState;
  facets: PhotoFacets | null;
  onPatch: (patch: Partial<GalleryFilterState>) => void;
  onResetAll: () => void;
}

export function ActiveFilterChips({
  filters,
  facets,
  onPatch,
  onResetAll,
}: ActiveFilterChipsProps) {
  const chips: { key: string; label: string; onRemove: () => void }[] = [];

  if (filters.date) {
    chips.push({
      key: "date",
      label: formatThaiDatePill(filters.date),
      onRemove: () => onPatch({ date: "" }),
    });
  } else if (filters.dateFrom || filters.dateTo) {
    chips.push({
      key: "dateRange",
      label: `${filters.dateFrom ? formatThaiDatePill(filters.dateFrom) : "..."} – ${filters.dateTo ? formatThaiDatePill(filters.dateTo) : "..."}`,
      onRemove: () => onPatch({ dateFrom: "", dateTo: "" }),
    });
  }

  if (filters.timeFrom || filters.timeTo) {
    chips.push({
      key: "timeRange",
      label: `${filters.timeFrom || "00:00"} – ${filters.timeTo || "23:59"}`,
      onRemove: () => onPatch({ timeFrom: "", timeTo: "" }),
    });
  }

  for (const slug of filters.albums) {
    const found = facets?.albums.find((a) => a.slug === slug);
    chips.push({
      key: `album-${slug}`,
      label: found ? found.title : slug,
      onRemove: () => onPatch({ albums: filters.albums.filter((s) => s !== slug) }),
    });
  }

  for (const pid of filters.photographers) {
    const found = facets?.photographers.find((p) => p.id === pid);
    chips.push({
      key: `photog-${pid}`,
      label: found ? found.display_name : "ช่างภาพ",
      onRemove: () => onPatch({ photographers: filters.photographers.filter((id) => id !== pid) }),
    });
  }

  if (filters.orientation) {
    chips.push({
      key: "orientation",
      label: ORIENT_LABEL[filters.orientation] ?? filters.orientation,
      onRemove: () => onPatch({ orientation: "" }),
    });
  }

  if (filters.sort !== "newest_taken") {
    chips.push({
      key: "sort",
      label: SORT_LABEL[filters.sort] ?? filters.sort,
      onRemove: () => onPatch({ sort: "newest_taken" }),
    });
  }

  if (filters.uploadedBy || filters.uploadedFrom || filters.uploadedTo) {
    chips.push({
      key: "upload-batch",
      label: filters.batchLabel
        ? `ชุดอัปโหลดใหม่: ${filters.batchLabel}`
        : "เฉพาะชุดภาพที่เพิ่งอัปโหลด",
      onRemove: () =>
        onPatch({
          uploadedBy: "",
          uploadedFrom: "",
          uploadedTo: "",
          batchLabel: "",
          sort: filters.sort === "recently_uploaded" ? "newest_taken" : filters.sort,
        }),
    });
  }

  if (filters.aiCategory) {
    chips.push({
      key: "aiCategory",
      label: `หมวด AI: ${filters.aiCategory}`,
      onRemove: () => onPatch({ aiCategory: "" }),
    });
  }

  if (filters.q.trim()) {
    chips.push({
      key: "q",
      label: `ค้นหา: ${filters.q.trim()}`,
      onRemove: () => onPatch({ q: "" }),
    });
  }

  return (
    <AnimatePresence>
      {chips.length > 0 && (
        <motion.div
          key="active-chips-wrap"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className="mx-auto max-w-[1800px] px-3 pt-2 md:px-6"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <AnimatePresence mode="popLayout">
              {chips.map((c) => (
                <motion.button
                  key={c.key}
                  layout
                  initial={{ opacity: 0, scale: 0.82 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.78 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  type="button"
                  onClick={c.onRemove}
                  className="tabular-nums inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-purple)] transition-colors hover:bg-[var(--accent-purple)] hover:text-white"
                >
                  <span>{c.label}</span>
                  <X className="h-3 w-3" />
                </motion.button>
              ))}
            </AnimatePresence>
            <button
              type="button"
              onClick={onResetAll}
              className="rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              ล้างทั้งหมด
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
