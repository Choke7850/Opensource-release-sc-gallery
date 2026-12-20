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
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, HelpCircle, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ConfirmOptions {
  title: string;
  description?: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "default";
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue>({
  confirm: () => Promise.resolve(false),
});

export function useConfirm() {
  return useContext(ConfirmContext);
}

export function ConfirmDialogProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<PendingConfirm[]>([]);
  const active = queue[0] ?? null;
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setQueue((prev) => [...prev, { options, resolve }]);
    });
  }, []);

  const settleActive = useCallback((result: boolean) => {
    setQueue((prev) => {
      if (prev.length === 0) return prev;
      const [head, ...rest] = prev;
      head.resolve(result);
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        settleActive(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    // Focus safe button by default: cancel for destructive actions, confirm otherwise
    const focusTimer = window.setTimeout(() => {
      if (active.options.tone === "danger") {
        cancelBtnRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 30);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [active, settleActive]);

  const tone = active?.options.tone ?? "default";
  const Icon =
    tone === "danger" ? Trash2 : tone === "warning" ? AlertTriangle : HelpCircle;

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}

      <AnimatePresence>
        {active && (
          <motion.div
            key="confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => settleActive(false)}
            className="fixed inset-0 z-[160] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              key="confirm-card"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="sc-confirm-title"
              aria-describedby={active.options.description ? "sc-confirm-desc" : undefined}
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl"
            >
              <div className="flex items-start gap-3.5 px-5 pt-5 pb-4">
                <div
                  className={cn(
                    "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                    tone === "danger"
                      ? "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                      : tone === "warning"
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3
                    id="sc-confirm-title"
                    className="text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-[15px]"
                  >
                    {active.options.title}
                  </h3>
                  {active.options.description && (
                    <p
                      id="sc-confirm-desc"
                      className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]"
                    >
                      {active.options.description}
                    </p>
                  )}
                  {active.options.detail && (
                    <div
                      className={cn(
                        "mt-3 rounded-xl border px-3 py-2 text-[11px] leading-relaxed",
                        tone === "danger"
                          ? "border-[var(--accent-rose)]/25 bg-[var(--accent-rose-soft)]/50 text-[var(--text-primary)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                      )}
                    >
                      {active.options.detail}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => settleActive(false)}
                  aria-label="ปิดหน้าต่างยืนยัน"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--hairline)] bg-[var(--surface-subtle)]/40 px-5 py-3.5 sm:flex-row sm:justify-end">
                <button
                  ref={cancelBtnRef}
                  type="button"
                  onClick={() => settleActive(false)}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  {active.options.cancelLabel ?? "ยกเลิก"}
                </button>
                <button
                  ref={confirmBtnRef}
                  type="button"
                  onClick={() => settleActive(true)}
                  className={cn(
                    "inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold text-white transition-all active:scale-[0.98]",
                    tone === "danger"
                      ? "bg-[var(--accent-rose)] hover:opacity-90"
                      : tone === "warning"
                        ? "bg-amber-600 hover:bg-amber-500"
                        : "bg-[var(--accent-purple)] hover:bg-[var(--accent-purple-hover)]"
                  )}
                >
                  {active.options.confirmLabel ?? "ยืนยัน"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ConfirmContext.Provider>
  );
}
