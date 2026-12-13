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
import {
  AnimatePresence,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdaptiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
  zIndexClass?: string;
}

/**
 * Apple-grade responsive container with native-feel mobile bottom-sheet drag-to-close:
 * - Mobile (<768px): iOS Bottom Sheet (entire frame tracks finger smoothly via useDragControls)
 * - iPad (768px-1279px): Right Side Sheet (~400px)
 * - PC (>=1280px): Anchored Floating Glass Panel
 */
export function AdaptiveSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = "md:w-[400px] xl:w-[460px]",
  zIndexClass = "z-[70]",
}: AdaptiveSheetProps) {
  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const backdropOpacity = useTransform(dragY, [0, 320], [1, 0.25]);
  const [isMobile, setIsMobile] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) {
      setSettled(false);
      return;
    }
    dragY.set(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, dragY]);

  const handleMobileDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      onClose();
    }
  };

  const startHeaderDrag = (e: React.PointerEvent) => {
    if (!isMobile) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select")) return;
    dragControls.start(e);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className={cn(
            "fixed inset-0 flex items-end justify-center md:items-stretch md:justify-end xl:items-start xl:justify-end",
            zIndexClass
          )}
        >
          <motion.div
            key="sheet-backdrop"
            exit={{ opacity: 0, transition: { duration: 0.16 } }}
            style={isMobile ? { opacity: backdropOpacity } : undefined}
            className="sc-modal-backdrop fixed inset-0"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            key="sheet-panel"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            drag={isMobile ? "y" : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.9 }}
            dragMomentum={false}
            onDragEnd={handleMobileDragEnd}
            onAnimationComplete={() => setSettled(true)}
            style={isMobile ? { y: dragY } : undefined}
            transformTemplate={(_, generated) =>
              !generated || generated === "none"
                ? settled
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, 0, 0.01px)"
                : generated
            }
            initial={
              isMobile
                ? { y: "100%" }
                : { x: 28 }
            }
            animate={
              isMobile
                ? { y: 0 }
                : { x: 0 }
            }
            exit={
              isMobile
                ? {
                    y: "100%",
                    transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
                  }
                : {
                    opacity: 0,
                    x: 24,
                    transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
                  }
            }
            transition={
              isMobile
                ? { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
                : { type: "spring", stiffness: 380, damping: 36 }
            }
            className={cn(
              "liquid-glass-strong relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden",
              "rounded-t-[26px] pb-[env(safe-area-inset-bottom)] md:h-full md:max-h-none md:rounded-t-none md:rounded-l-[24px] md:pb-0",
              "xl:mt-16 xl:mr-5 xl:h-auto xl:max-h-[calc(100dvh-5.5rem)] xl:rounded-[24px]",
              widthClass
            )}
          >
            {/* Mobile Drag Handle + Header (dragging pulls the ENTIRE sheet frame cleanly) */}
            <div
              onPointerDown={startHeaderDrag}
              className="shrink-0 touch-none select-none md:touch-auto"
            >
              <div className="flex cursor-grab justify-center pt-3 pb-1.5 active:cursor-grabbing md:hidden">
                <div className="h-1.5 w-11 rounded-full bg-[var(--text-muted)]/45" />
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่าง"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-all hover:scale-105 hover:text-[var(--text-primary)] active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overscroll-contain overflow-y-auto px-5 py-4">{children}</div>

            {footer && (
              <div className="shrink-0 border-t border-[var(--hairline)] px-5 py-3.5">{footer}</div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
