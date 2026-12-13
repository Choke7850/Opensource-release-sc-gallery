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

import { RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { cn } from "@/lib/utils";

export const GRID_SCALE_STEPS = [70, 80, 90, 100, 110, 120, 130] as const;
export type GridScale = (typeof GRID_SCALE_STEPS)[number];

interface DisplaySettingsSheetProps {
  open: boolean;
  onClose: () => void;
  gridScale: GridScale;
  onChangeGridScale: (scale: GridScale) => void;
}

const PRESETS: {
  id: string;
  label: string;
  desc: string;
  scale: GridScale;
  cols: number;
  rows: number;
}[] = [
  { id: "dense", label: "หนาแน่น", desc: "แสดงหลายรูปต่อแถว", scale: 80, cols: 5, rows: 3 },
  { id: "default", label: "ค่าเริ่มต้น", desc: "ขนาดสมดุลอ่านง่าย", scale: 100, cols: 4, rows: 3 },
  { id: "wide", label: "กว้าง", desc: "ภาพใหญ่เต็มตา", scale: 120, cols: 3, rows: 2 },
];

function DensityPreviewIcon({
  cols,
  rows,
  active,
}: {
  cols: number;
  rows: number;
  active: boolean;
}) {
  return (
    <div
      className={cn(
        "grid h-14 w-20 gap-1 rounded-xl border p-1.5 transition-colors",
        active
          ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
          : "border-[var(--hairline)] bg-[var(--surface-subtle)]"
      )}
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
      aria-hidden="true"
    >
      {Array.from({ length: cols * rows }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "rounded-[3px] transition-colors",
            active ? "bg-[var(--accent-purple)]" : "bg-[var(--text-muted)]/45"
          )}
        />
      ))}
    </div>
  );
}

export function DisplaySettingsSheet({
  open,
  onClose,
  gridScale,
  onChangeGridScale,
}: DisplaySettingsSheetProps) {
  const activePreset =
    gridScale <= 85 ? "dense" : gridScale >= 115 ? "wide" : "default";

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="ขนาดการแสดงผลแกลเลอรี่"
      subtitle="ปรับความหนาแน่นและขนาดภาพแบบไดนามิกให้พอดีกับหน้าจอของคุณ"
      widthClass="md:w-[440px] xl:w-[480px]"
    >
      <div className="space-y-6 text-xs">
        {/* 3 Visual Density Presets */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <div className="grid grid-cols-3 gap-3">
            {PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeGridScale(preset.scale)}
                  className={cn(
                    "flex flex-col items-center rounded-2xl border p-3 text-center transition-all active:scale-[0.97]",
                    isSelected
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]/50"
                      : "border-transparent hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <DensityPreviewIcon
                    cols={preset.cols}
                    rows={preset.rows}
                    active={isSelected}
                  />
                  <span
                    className={cn(
                      "mt-2.5 text-xs font-semibold",
                      isSelected
                        ? "text-[var(--accent-purple)]"
                        : "text-[var(--text-primary)]"
                    )}
                  >
                    {preset.label}
                  </span>
                  <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                    {preset.desc}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 7-Step Dot Scale Selector (70% - 130%) */}
          <div className="mt-6 px-1">
            <div className="relative flex items-center justify-between">
              {/* Connecting Track Line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 top-2.5 h-[2px] bg-[var(--hairline)]"
              />
              {GRID_SCALE_STEPS.map((step) => {
                const selected = gridScale === step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => onChangeGridScale(step)}
                    aria-label={`ตั้งขนาดภาพ ${step}%`}
                    className="group relative z-10 flex flex-col items-center gap-2 focus:outline-none"
                  >
                    <span
                      className={cn(
                        "relative flex h-5 w-5 items-center justify-center rounded-full border-2 transition-all",
                        selected
                          ? "border-[var(--accent-purple)] bg-[var(--surface)]"
                          : "border-[var(--text-muted)]/50 bg-[var(--surface)] group-hover:border-[var(--accent-purple)]/70"
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="grid-scale-active-dot"
                          transition={{ type: "spring", stiffness: 500, damping: 32 }}
                          className="h-2.5 w-2.5 rounded-full bg-[var(--accent-purple)]"
                        />
                      )}
                    </span>
                    <span
                      className={cn(
                        "tabular-nums text-[11px] font-medium transition-colors",
                        selected
                          ? "font-semibold text-[var(--accent-purple)]"
                          : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                      )}
                    >
                      {step}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[var(--hairline)] pt-3.5">
            <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
              ระดับปัจจุบัน:{" "}
              <strong className="text-[var(--text-primary)]">{gridScale}%</strong>
            </span>
            <button
              type="button"
              disabled={gridScale === 100}
              onClick={() => onChangeGridScale(100)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--surface-hover)] active:scale-95 disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>รีเซ็ต</span>
            </button>
          </div>
        </div>
      </div>
    </AdaptiveSheet>
  );
}
