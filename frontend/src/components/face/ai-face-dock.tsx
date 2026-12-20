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
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ScanFace, Sparkles, X } from "lucide-react";
import { FaceSearchModal } from "./face-search-modal";
import { UiSettingsModal } from "@/components/ui/ui-settings-modal";
import {
  applyFontScale,
  DEFAULT_UI_PREFS,
  loadUiPreferences,
  OPEN_AI_FACE_EVENT,
  OPEN_UI_SETTINGS_EVENT,
  UI_PREFS_EVENT,
  type UiPreferences,
} from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

const CALLOUT_DISMISSED_KEY = "scphoto_ai_face_callout_v1";
const DRAG_POS_KEY = "scphoto_ai_dock_drag_pos_v1";

interface DockCoords {
  x: number;
  y: number;
}

export function AiFaceDock() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showCallout, setShowCallout] = useState(false);
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFS);
  const [coords, setCoords] = useState<DockCoords | null>(null);
  const [dragging, setDragging] = useState(false);

  const btnRef = useRef<HTMLButtonElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const getDefaultCoords = (p: UiPreferences): DockCoords => {
    const w = typeof window !== "undefined" ? window.innerWidth : 1200;
    const h = typeof window !== "undefined" ? window.innerHeight : 800;
    const btnW = p.aiDockSize === "sm" ? 130 : p.aiDockSize === "lg" ? 172 : 152;
    const btnH = p.aiDockSize === "sm" ? 36 : p.aiDockSize === "lg" ? 48 : 42;
    const padX = w < 640 ? 12 : 20;
    const padBottom = w < 640 ? 96 : 80;

    if (p.aiDockPosition === "bottom-left") {
      return { x: padX, y: Math.max(76, h - btnH - padBottom) };
    }
    if (p.aiDockPosition === "top-right") {
      return { x: Math.max(padX, w - btnW - padX), y: 80 };
    }
    return {
      x: Math.max(padX, w - btnW - padX),
      y: Math.max(76, h - btnH - padBottom),
    };
  };

  useEffect(() => {
    const initial = loadUiPreferences();
    setPrefs(initial);
    applyFontScale(initial.fontScale);

    // Restore saved free-drag coordinates if present, otherwise use preference anchor
    try {
      const saved = window.localStorage.getItem(DRAG_POS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DockCoords;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          const w = window.innerWidth;
          const h = window.innerHeight;
          setCoords({
            x: Math.min(Math.max(10, parsed.x), Math.max(10, w - 156)),
            y: Math.min(Math.max(68, parsed.y), Math.max(68, h - 64)),
          });
        } else {
          setCoords(getDefaultCoords(initial));
        }
      } else {
        setCoords(getDefaultCoords(initial));
      }
    } catch {
      setCoords(getDefaultCoords(initial));
    }

    const onPrefsChanged = (e: Event) => {
      const detail = (e as CustomEvent<UiPreferences>).detail ?? loadUiPreferences();
      setPrefs(detail);
      // If user explicitly changed position preset in Settings, snap to that preset
      setCoords(getDefaultCoords(detail));
      try {
        window.localStorage.removeItem(DRAG_POS_KEY);
      } catch {
        // ignore
      }
    };
    const onOpenAi = () => setOpen(true);
    const onOpenSettings = () => setSettingsOpen(true);
    const onResize = () => {
      setCoords((prev) => {
        if (!prev) return getDefaultCoords(loadUiPreferences());
        const w = window.innerWidth;
        const h = window.innerHeight;
        return {
          x: Math.min(Math.max(10, prev.x), Math.max(10, w - 156)),
          y: Math.min(Math.max(68, prev.y), Math.max(68, h - 64)),
        };
      });
    };

    window.addEventListener(UI_PREFS_EVENT, onPrefsChanged);
    window.addEventListener(OPEN_AI_FACE_EVENT, onOpenAi);
    window.addEventListener(OPEN_UI_SETTINGS_EVENT, onOpenSettings);
    window.addEventListener("resize", onResize);

    let timer: number | undefined;
    try {
      if (!window.localStorage.getItem(CALLOUT_DISMISSED_KEY)) {
        timer = window.setTimeout(() => setShowCallout(true), 1200);
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener(UI_PREFS_EVENT, onPrefsChanged);
      window.removeEventListener(OPEN_AI_FACE_EVENT, onOpenAi);
      window.removeEventListener(OPEN_UI_SETTINGS_EVENT, onOpenSettings);
      window.removeEventListener("resize", onResize);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // Hide on admin and external upload routes
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/submit")) {
    return null;
  }

  const dismissCallout = () => {
    setShowCallout(false);
    try {
      window.localStorage.setItem(CALLOUT_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!coords) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: coords.x,
      originY: coords.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
      setDragging(true);
      dismissCallout();
    }
    if (st.moved) {
      const rect = btnRef.current?.getBoundingClientRect();
      const bw = rect?.width ?? 150;
      const bh = rect?.height ?? 42;
      const nx = Math.min(Math.max(8, st.originX + dx), Math.max(8, window.innerWidth - bw - 8));
      const ny = Math.min(Math.max(64, st.originY + dy), Math.max(64, window.innerHeight - bh - 12));
      setCoords({ x: nx, y: ny });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!st.moved) {
      dismissCallout();
      setOpen(true);
      return;
    }

    setDragging(false);
    // Cute magnetic edge snap to nearest left or right edge
    setCoords((curr) => {
      if (!curr) return curr;
      const rect = btnRef.current?.getBoundingClientRect();
      const bw = rect?.width ?? 150;
      const w = window.innerWidth;
      const padX = w < 640 ? 12 : 18;
      const snapLeft = curr.x + bw / 2 < w / 2;
      const snapped: DockCoords = {
        x: snapLeft ? padX : Math.max(padX, w - bw - padX),
        y: curr.y,
      };
      try {
        window.localStorage.setItem(DRAG_POS_KEY, JSON.stringify(snapped));
      } catch {
        // ignore
      }
      return snapped;
    });
  };

  const sizeClass =
    prefs.aiDockSize === "sm"
      ? "h-9 px-3 text-[11px] gap-1.5"
      : prefs.aiDockSize === "lg"
        ? "h-12 px-5 text-sm gap-2"
        : "h-10 px-3.5 text-xs gap-1.5 sm:h-11 sm:px-4";

  return (
    <>
      {prefs.showAiDock && coords && (
        <motion.div
          initial={{ opacity: 0, scale: 0.75 }}
          animate={{
            opacity: 1,
            scale: dragging ? 1.08 : 1,
            x: coords.x,
            y: coords.y,
          }}
          transition={
            dragging
              ? { type: "tween", duration: 0 }
              : { type: "spring", stiffness: 360, damping: 24, mass: 0.75 }
          }
          style={{ left: 0, top: 0 }}
          className="fixed z-40 touch-none select-none"
        >
          {/* Dismissible discovery bubble */}
          {showCallout && !open && !dragging && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="absolute right-0 bottom-full mb-2 flex w-[220px] items-start gap-2 rounded-2xl border border-[var(--accent-purple)]/40 bg-[var(--surface)]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[var(--text-primary)]">
                  ใหม่! ค้นหารูปตัวเองด้วย AI
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                  ลากย้ายปุ่มไปวางมุมไหนของจอก็ได้
                </p>
              </div>
              <button
                type="button"
                onClick={dismissCallout}
                className="mt-0.5 shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="ซ่อนคำแนะนำ"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}

          {/* Cute Freely-Draggable Floating AI Pill Button */}
          <motion.button
            ref={btnRef}
            type="button"
            whileHover={dragging ? undefined : { scale: 1.05, y: -1 }}
            whileTap={{ scale: 0.95 }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={cn(
              "group relative inline-flex cursor-grab items-center rounded-full bg-gradient-to-r from-[var(--accent-purple)] to-indigo-500 font-semibold text-white shadow-lg shadow-purple-500/30 active:cursor-grabbing",
              dragging && "shadow-2xl shadow-purple-500/50 ring-2 ring-white/40",
              sizeClass
            )}
            aria-label="ค้นหารูปตัวเองด้วย AI (ลากเพื่อย้ายตำแหน่ง)"
            title="คลิกเพื่อค้นหารูปด้วย AI หรือลากเพื่อย้ายตำแหน่ง"
          >
            <motion.span
              animate={dragging ? { rotate: [0, -10, 10, 0] } : { rotate: 0 }}
              transition={{ duration: 0.4 }}
              className="relative flex h-5 w-5 items-center justify-center rounded-full bg-white/15"
            >
              <ScanFace className="h-3.5 w-3.5" />
            </motion.span>
            <span>AI หารูปตัวเอง</span>
            <Sparkles className="h-3 w-3 opacity-90 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
          </motion.button>
        </motion.div>
      )}

      <FaceSearchModal open={open} onClose={() => setOpen(false)} />
      <UiSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
