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

import type { PhotoCard } from "@/types/api";
import { getThaiTimeSlotLabel } from "./date-bkk";

export interface JustifiedBox {
  photo: PhotoCard;
  globalIndex: number;
  width: number;
  height: number;
}

export type VirtualGridRow =
  | {
      kind: "divider";
      key: string;
      label: string;
      photoIds: string[];
      count: number;
      height: number;
    }
  | {
      kind: "photos";
      key: string;
      boxes: JustifiedBox[];
      height: number;
    };

/**
 * Computes Apple-Photos-style Justified Rows grouped by Thai Date & Time-of-Day Slot.
 * Never crops heads or edges: every photo keeps its exact natural aspect ratio.
 */
export function buildVirtualJustifiedRows(
  photos: PhotoCard[],
  containerWidth: number,
  targetRowHeight: number,
  gap: number,
  mobileFixedCols?: 1 | 2 | 3
): VirtualGridRow[] {
  if (photos.length === 0 || containerWidth <= 0) return [];

  // Group consecutively by Date + Time Slot (preserving backend sort order)
  const groups: { key: string; label: string; items: { photo: PhotoCard; idx: number }[] }[] = [];
  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    const slot = getThaiTimeSlotLabel(p.taken_at);
    const last = groups[groups.length - 1];
    if (!last || last.key !== slot.key) {
      groups.push({ key: slot.key, label: slot.label, items: [{ photo: p, idx: i }] });
    } else {
      last.items.push({ photo: p, idx: i });
    }
  }

  const rows: VirtualGridRow[] = [];

  for (const g of groups) {
    rows.push({
      kind: "divider",
      key: `div-${g.key}`,
      label: g.label,
      photoIds: g.items.map((x) => x.photo.id),
      count: g.items.length,
      height: 52,
    });

    if (mobileFixedCols) {
      // Fixed column density on Mobile (1 / 2 / 3 col) while keeping clean ratios
      for (let i = 0; i < g.items.length; i += mobileFixedCols) {
        const slice = g.items.slice(i, i + mobileFixedCols);
        const totalGap = gap * (slice.length - 1);
        const availW = Math.max(120, containerWidth - totalGap);

        if (mobileFixedCols === 1) {
          const item = slice[0];
          const ar = safeAspect(item.photo);
          const h = Math.min(540, Math.max(180, availW / ar));
          rows.push({
            kind: "photos",
            key: `row-${g.key}-${i}`,
            boxes: [{ photo: item.photo, globalIndex: item.idx, width: availW, height: h }],
            height: h + gap,
          });
        } else if (mobileFixedCols === 3) {
          const cellSize = (containerWidth - gap * 2) / 3;
          rows.push({
            kind: "photos",
            key: `row-${g.key}-${i}`,
            boxes: slice.map((item) => ({
              photo: item.photo,
              globalIndex: item.idx,
              width: cellSize,
              height: cellSize,
            })),
            height: cellSize + gap,
          });
        } else {
          // 2-column Justified row on Mobile (no cropping)
          const sumAR = slice.reduce((acc, it) => acc + safeAspect(it.photo), 0);
          const rowH = Math.min(340, Math.max(135, availW / sumAR));
          rows.push({
            kind: "photos",
            key: `row-${g.key}-${i}`,
            boxes: slice.map((item) => ({
              photo: item.photo,
              globalIndex: item.idx,
              width: rowH * safeAspect(item.photo),
              height: rowH,
            })),
            height: rowH + gap,
          });
        }
      }
      continue;
    }

    // Standard PC / iPad Justified Row Layout
    let current: { photo: PhotoCard; idx: number; ar: number }[] = [];
    let currentARSum = 0;

    const flushRow = (isLastRow: boolean, rowIdx: number) => {
      if (current.length === 0) return;
      const totalGap = gap * (current.length - 1);
      const availW = Math.max(200, containerWidth - totalGap);
      let rowH = availW / currentARSum;

      if (isLastRow) {
        // Avoid over-stretching a sparse final row, while still allowing nearly-full rows to justify cleanly
        const fillRatio = (currentARSum * targetRowHeight + totalGap) / containerWidth;
        if (fillRatio >= 0.72) {
          rowH = Math.min(targetRowHeight * 1.25, rowH);
        } else {
          rowH = Math.min(targetRowHeight * 1.05, rowH);
        }
      } else {
        rowH = Math.min(targetRowHeight * 1.55, Math.max(targetRowHeight * 0.6, rowH));
      }

      const finalH = Math.max(100, Math.round(rowH));
      const boxes: JustifiedBox[] = current.map((it) => ({
        photo: it.photo,
        globalIndex: it.idx,
        width: Math.floor(rowH * it.ar),
        height: finalH,
      }));

      // Pixel-exact right-edge alignment for justified rows (eliminates right-edge gap)
      if (!isLastRow && boxes.length > 0) {
        const usedW = boxes.reduce((sum, b) => sum + b.width, 0);
        const diff = Math.round(availW - usedW);
        if (Math.abs(diff) <= boxes.length * 4) {
          boxes[boxes.length - 1].width = Math.max(60, boxes[boxes.length - 1].width + diff);
        }
      }

      rows.push({
        kind: "photos",
        key: `row-${g.key}-${rowIdx}`,
        boxes,
        height: finalH + gap,
      });
      current = [];
      currentARSum = 0;
    };

    let rowCounter = 0;
    for (let i = 0; i < g.items.length; i++) {
      const it = g.items[i];
      const ar = safeAspect(it.photo);
      current.push({ photo: it.photo, idx: it.idx, ar });
      currentARSum += ar;

      const totalGap = gap * (current.length - 1);
      const projectedWidth = currentARSum * targetRowHeight + totalGap;
      if (projectedWidth >= containerWidth) {
        flushRow(false, rowCounter++);
      }
    }
    flushRow(true, rowCounter);
  }

  return rows;
}

function safeAspect(p: PhotoCard): number {
  if (p.width > 0 && p.height > 0) {
    const ar = p.width / p.height;
    return Math.min(3.0, Math.max(0.45, ar));
  }
  return 1.5;
}
