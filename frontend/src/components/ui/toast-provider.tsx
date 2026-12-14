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

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
  RotateCw,
  ChevronDown,
  ExternalLink,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  detail?: string;
  tone?: "info" | "success" | "warning" | "error";
  retryLabel?: string;
  onRetry?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
  durationMs?: number;
  createdAt: number;
}

type ToastInput = Omit<ToastItem, "id" | "createdAt">;

interface ToastContextValue {
  pushToast: (t: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
  dismissToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

function formatClock(ts: number): string {
  try {
    return new Intl.DateTimeFormat("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

interface SwipeableToastCardProps {
  item: ToastItem;
  onDismiss: (id: string) => void;
}

function SwipeableToastCard({ item, onDismiss }: SwipeableToastCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [exitVector, setExitVector] = useState<{ x: number; y: number }>({
    x: 0,
    y: 16,
  });

  const didDragRef = useRef(false);
  const duration = item.durationMs ?? (item.onRetry || item.onAction ? 7200 : 4600);
  const remainingRef = useRef(duration);
  const startedAtRef = useRef<number>(Date.now());

  // Auto-dismiss timer that pauses cleanly while hovered, dragged, or expanded
  useEffect(() => {
    if (paused || expanded) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(400, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, expanded, item.id, onDismiss]);

  const handleDragStart = () => {
    didDragRef.current = false;
    setPaused(true);
  };

  const handleDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.hypot(info.offset.x, info.offset.y) > 8) {
      didDragRef.current = true;
    }
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setPaused(false);
    const absX = Math.abs(info.offset.x);
    const absY = Math.abs(info.offset.y);
    const velX = Math.abs(info.velocity.x);
    const velY = Math.abs(info.velocity.y);

    const shouldDismiss =
      absX > 64 || absY > 44 || velX > 360 || velY > 360;

    if (shouldDismiss) {
      // Glide out in whichever direction the user swiped (left, right, up, or down)
      if (absX >= absY) {
        const dir = info.offset.x >= 0 ? 1 : -1;
        setExitVector({ x: dir * 240, y: info.offset.y * 0.4 });
      } else {
        const dir = info.offset.y >= 0 ? 1 : -1;
        setExitVector({ x: info.offset.x * 0.4, y: dir * 180 });
      }
      onDismiss(item.id);
    } else {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  const handleToggleExpand = () => {
    if (didDragRef.current) return;
    setExpanded((prev) => !prev);
  };

  const toneBadge =
    item.tone === "success"
      ? {
          icon: CheckCircle2,
          iconColor: "text-[var(--status-ok)]",
          pillBg: "bg-[var(--status-ok)]/15",
          barColor: "bg-[var(--status-ok)]",
          label: "สำเร็จ",
        }
      : item.tone === "error"
        ? {
            icon: AlertCircle,
            iconColor: "text-[var(--accent-rose)]",
            pillBg: "bg-[var(--accent-rose-soft)]",
            barColor: "bg-[var(--accent-rose)]",
            label: "ผิดพลาด",
          }
        : item.tone === "warning"
          ? {
              icon: AlertTriangle,
              iconColor: "text-[var(--status-warning)]",
              pillBg: "bg-[var(--status-warning)]/15",
              barColor: "bg-[var(--status-warning)]",
              label: "แจ้งเตือน",
            }
          : {
              icon: Info,
              iconColor: "text-[var(--accent-purple)]",
              pillBg: "bg-[var(--accent-purple-soft)]",
              barColor: "bg-[var(--accent-purple)]",
              label: "อัปเดต",
            };

  const Icon = toneBadge.icon;

  return (
    <motion.div
      layout
      initial={{ scale: 0.78, opacity: 0, y: 24, originY: 1 }}
      animate={{ scale: 1, opacity: 1, x: 0, y: 0 }}
      exit={{
        scale: 0.82,
        opacity: 0,
        x: exitVector.x,
        y: exitVector.y,
        transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
      }}
      transition={{ type: "spring", stiffness: 350, damping: 36 }}
      drag
      dragSnapToOrigin
      dragElastic={0.55}
      dragMomentum={false}
      onDragStart={handleDragStart}
      onDrag={handleDrag}
      onDragEnd={handleDragEnd}
      whileDrag={{ scale: 0.97 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="status"
      className="pointer-events-auto relative w-full cursor-grab touch-none select-none active:cursor-grabbing"
    >
      <div
        onClick={handleToggleExpand}
        className={cn(
          "liquid-glass-strong relative overflow-hidden rounded-2xl transition-colors duration-200",
          "hover:border-[var(--accent-purple)]/40"
        )}
      >
        {/* Main Notification Row */}
        <div className="flex items-start gap-3 px-3.5 py-3">
          <div
            className={cn(
              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
              toneBadge.pillBg
            )}
          >
            <Icon className={cn("h-4 w-4", toneBadge.iconColor)} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-semibold leading-snug text-[var(--text-primary)]">
                {item.title}
              </p>
            </div>
            {item.description && (
              <p
                className={cn(
                  "mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]",
                  !expanded && "line-clamp-2"
                )}
              >
                {item.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              aria-label={expanded ? "ย่อรายละเอียด" : "ดูรายละเอียดเพิ่มเติม"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-200",
                  expanded && "rotate-180"
                )}
              />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExitVector({ x: 180, y: 0 });
                onDismiss(item.id);
              }}
              aria-label="ปิดการแจ้งเตือน"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Tap-to-Expand Detail Drawer */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="detail"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="border-t border-[var(--hairline)] bg-[var(--surface)]/55 px-3.5 py-2.5 text-xs">
                {item.detail && (
                  <p className="mb-2 whitespace-pre-line leading-relaxed text-[var(--text-primary)]">
                    {item.detail}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-nums inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Clock className="h-3 w-3" />
                    <span>{toneBadge.label}</span>
                    <span>•</span>
                    <span>{formatClock(item.createdAt)}</span>
                  </span>

                  <span className="text-[10px] text-[var(--text-muted)]">
                    ปัดซ้าย/ขวา/ขึ้น/ลง เพื่อปิด
                  </span>
                </div>

                {(item.onRetry || item.onAction || item.href) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {item.onRetry && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.onRetry?.();
                          onDismiss(item.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 py-1.5 text-[11px] font-semibold text-white transition-transform hover:bg-[var(--accent-purple-hover)] active:scale-95"
                      >
                        <RotateCw className="h-3 w-3" />
                        <span>{item.retryLabel ?? "ลองใหม่"}</span>
                      </button>
                    )}

                    {item.onAction && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.onAction?.();
                          onDismiss(item.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 py-1.5 text-[11px] font-semibold text-white transition-transform hover:bg-[var(--accent-purple-hover)] active:scale-95"
                      >
                        <span>{item.actionLabel ?? "เปิดดู"}</span>
                      </button>
                    )}

                    {item.href && (() => {
                      const raw = item.href.trim();
                      const isSafeRel = raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\");
                      let safeHref: string | null = isSafeRel ? raw : null;
                      if (!safeHref) {
                        try {
                          const parsed = new URL(raw);
                          if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                            safeHref = parsed.toString();
                          }
                        } catch {
                          safeHref = null;
                        }
                      }
                      if (!safeHref) return null;
                      return (
                        <a
                          href={safeHref}
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                        >
                          <span>{item.actionLabel ?? "ดูรายละเอียด"}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      );
                    })()}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quick inline Retry button when collapsed so errors stay 1-tap recoverable */}
        {!expanded && item.onRetry && (
          <div className="flex items-center gap-2 border-t border-[var(--hairline)] px-3.5 py-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                item.onRetry?.();
                onDismiss(item.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 py-1 text-[11px] font-semibold text-white transition-transform hover:bg-[var(--accent-purple-hover)] active:scale-95"
            >
              <RotateCw className="h-3 w-3" />
              <span>{item.retryLabel ?? "ลองใหม่"}</span>
            </button>
            <span className="text-[10px] text-[var(--text-muted)]">แตะเพื่อดูเพิ่มเติม</span>
          </div>
        )}

        {/* Subtle Auto-Dismiss Accent Bar */}
        {!expanded && !paused && (
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: remainingRef.current / 1000, ease: "linear" }}
            className={cn(
              "h-[2px] w-full origin-left opacity-70",
              toneBadge.barColor
            )}
          />
        )}
      </div>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const recentPushRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const pushToast = useCallback((t: ToastInput) => {
    const now = Date.now();
    const dedupeKey = `${t.tone ?? "info"}|${t.title}|${t.description ?? ""}`;
    const lastTs = recentPushRef.current.get(dedupeKey) ?? 0;
    if (now - lastTs < 4000) {
      return;
    }
    recentPushRef.current.set(dedupeKey, now);
    if (recentPushRef.current.size > 40) {
      for (const [k, ts] of recentPushRef.current.entries()) {
        if (now - ts > 10000) recentPushRef.current.delete(k);
      }
    }

    const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
    const nextItem: ToastItem = {
      ...t,
      id,
      createdAt: now,
    };
    setItems((prev) => {
      if (prev.some((x) => x.title === t.title && x.description === t.description)) {
        return prev;
      }
      return [...prev.slice(-4), nextItem];
    });
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      {/* Responsive AnimatedList Notification Stack:
          - Mobile (<768px): Centered cleanly above mobile bottom pill bar
          - PC/iPad (>=768px): Anchored bottom-right */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[4.75rem] z-[95] mx-auto flex max-w-[420px] flex-col gap-2.5 md:inset-x-auto md:right-5 md:bottom-[4.5rem] md:mx-0 md:w-[372px] md:max-w-[calc(100vw-2.5rem)]"
      >
        <AnimatePresence mode="popLayout">
          {items.map((item) => (
            <SwipeableToastCard
              key={item.id}
              item={item}
              onDismiss={dismissToast}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
