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

import { useEffect, useState } from "react";
import { RotateCcw, ScanFace, SlidersHorizontal, Type, X } from "lucide-react";
import {
  DEFAULT_UI_PREFS,
  loadUiPreferences,
  openAiFaceModal,
  saveUiPreferences,
  type AiDockPosition,
  type ControlSize,
  type UiPreferences,
} from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

interface UiSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const POSITION_OPTIONS: { id: AiDockPosition; label: string }[] = [
  { id: "bottom-right", label: "มุมล่างขวา" },
  { id: "bottom-left", label: "มุมล่างซ้าย" },
  { id: "top-right", label: "มุมบนขวา" },
];

const SIZE_OPTIONS: { id: ControlSize; label: string }[] = [
  { id: "sm", label: "เล็ก" },
  { id: "md", label: "กลาง (ปกติ)" },
  { id: "lg", label: "ใหญ่" },
];

export function UiSettingsModal({ open, onClose }: UiSettingsModalProps) {
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFS);

  useEffect(() => {
    if (open) {
      setPrefs(loadUiPreferences());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<UiPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveUiPreferences(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                ตั้งค่าการแสดงผล & ปุ่มลอย
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                ปรับขนาดตัวอักษร ตำแหน่ง และเปิด-ปิดปุ่ม AI ตามต้องการ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5 text-xs">
          {/* Show / Hide Floating AI Button */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3.5">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text-primary)]">แสดงปุ่มลอย AI หารูปตัวเอง</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                หากซ่อนไว้ ยังสามารถเปิด AI ได้จากเมนูโปรไฟล์หรือคลิกขวาบน PC
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.showAiDock}
              onClick={() => update({ showAiDock: !prefs.showAiDock })}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                prefs.showAiDock ? "bg-[var(--accent-purple)]" : "bg-[var(--hairline)]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  prefs.showAiDock ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>

          {/* Floating AI Position */}
          <div className={cn("space-y-2 transition-opacity", !prefs.showAiDock && "pointer-events-none opacity-45")}>
            <p className="font-semibold text-[var(--text-primary)]">ตำแหน่งปุ่มลอย AI</p>
            <div className="grid grid-cols-3 gap-2">
              {POSITION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ aiDockPosition: opt.id })}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                    prefs.aiDockPosition === opt.id
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Floating AI Button Size */}
          <div className={cn("space-y-2 transition-opacity", !prefs.showAiDock && "pointer-events-none opacity-45")}>
            <p className="font-semibold text-[var(--text-primary)]">ขนาดปุ่มลอย AI</p>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ aiDockSize: opt.id })}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                    prefs.aiDockSize === opt.id
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Global Font Size */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Type className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>ขนาดตัวอักษรทั้งเว็บไซต์</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ fontScale: opt.id })}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                    prefs.fontScale === opt.id
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Open AI + Reset */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
            <button
              type="button"
              onClick={() => {
                setPrefs(DEFAULT_UI_PREFS);
                saveUiPreferences(DEFAULT_UI_PREFS);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>คืนค่าเริ่มต้น</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                openAiFaceModal();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <ScanFace className="h-3.5 w-3.5" />
              <span>เปิด AI หารูปตัวเอง</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
