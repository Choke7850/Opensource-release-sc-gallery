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

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCw,
  X,
  UploadCloud,
} from "lucide-react";
import { apiFetch, readCSRFCookie } from "@/lib/api-client";
import { formatBytes } from "@/lib/utils";

export type UploadItemStatus =
  | "queued"
  | "uploading"
  | "processing"
  | "ready"
  | "duplicate"
  | "failed";

export interface UploadQueueItem {
  localId: string;
  file: File;
  eventId: string;
  albumId: string;
  photographerId: string;
  status: UploadItemStatus;
  photoId?: string;
  shortCode?: string;
  error?: string;
}

interface UploadManagerContextValue {
  items: UploadQueueItem[];
  enqueueFiles: (
    files: File[],
    meta: { eventId: string; albumId: string; photographerId: string }
  ) => void;
  retryItem: (localId: string) => void;
  clearCompleted: () => void;
}

const MAX_CONCURRENT = 3;
const MAX_FILE_BYTES = 95 * 1024 * 1024;

const UploadManagerContext = createContext<UploadManagerContextValue>({
  items: [],
  enqueueFiles: () => {},
  retryItem: () => {},
  clearCompleted: () => {},
});

export function useUploadManager() {
  return useContext(UploadManagerContext);
}

export function UploadManagerProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const [minimized, setMinimized] = useState(false);
  const activeCountRef = useRef(0);
  const itemsRef = useRef<UploadQueueItem[]>([]);
  itemsRef.current = items;

  const updateItem = useCallback((localId: string, patch: Partial<UploadQueueItem>) => {
    setItems((prev) =>
      prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it))
    );
  }, []);

  const uploadSingle = useCallback(
    async (item: UploadQueueItem) => {
      if (item.file.size > MAX_FILE_BYTES) {
        updateItem(item.localId, {
          status: "failed",
          error: "ไฟล์ใหญ่เกินเพดาน 95 MB (ข้อจำกัด Cloudflare)",
        });
        return;
      }

      updateItem(item.localId, { status: "uploading", error: undefined });
      const fd = new FormData();
      fd.append("file", item.file);
      fd.append("event_id", item.eventId);
      fd.append("album_id", item.albumId);
      if (item.photographerId) fd.append("photographer_id", item.photographerId);

      try {
        const headers: Record<string, string> = {};
        const csrf = readCSRFCookie();
        if (csrf) headers["X-CSRF-Token"] = csrf;

        let res: Response | null = null;
        let body: {
          data?: { photo_id?: string; short_code?: string };
          error?: { code?: string; message?: string };
        } | null = null;

        for (let attempt = 0; attempt < 3; attempt++) {
          res = await fetch("/api/v1/uploads/photo", {
            method: "POST",
            headers,
            body: fd,
            credentials: "include",
          });
          body = await res.json().catch(() => null);
          if (
            res.status === 429 &&
            body?.error?.code !== "UPLOAD_BATCH_LIMIT_REACHED" &&
            attempt < 2
          ) {
            await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
            continue;
          }
          break;
        }

        if (!res || !res.ok || !body?.data?.photo_id) {
          updateItem(item.localId, {
            status: "failed",
            error: body?.error?.message ?? `อัปโหลดล้มเหลว (${res?.status ?? 0})`,
          });
          return;
        }

        updateItem(item.localId, {
          status: "processing",
          photoId: body.data.photo_id,
          shortCode: body.data.short_code,
        });
      } catch {
        updateItem(item.localId, {
          status: "failed",
          error: "การเชื่อมต่อสะดุดระหว่างอัปโหลด",
        });
      }
    },
    [updateItem]
  );

  // Pump queued uploads up to MAX_CONCURRENT = 3
  useEffect(() => {
    const pump = () => {
      while (activeCountRef.current < MAX_CONCURRENT) {
        const next = itemsRef.current.find((i) => i.status === "queued");
        if (!next) break;
        activeCountRef.current += 1;
        // Optimistically mark uploading in ref to prevent double-pick
        next.status = "uploading";
        void uploadSingle(next).finally(() => {
          activeCountRef.current -= 1;
          pump();
        });
      }
    };
    pump();
  }, [items, uploadSingle]);

  // Poll worker processing status every 3s for items in "processing"
  useEffect(() => {
    const processing = items.filter((i) => i.status === "processing" && i.photoId);
    if (processing.length === 0) return;

    const timer = window.setInterval(async () => {
      const ids = processing.map((i) => i.photoId!).slice(0, 80);
      try {
        const res = await apiFetch<
          { photo_id: string; processing_status: string; last_error?: string }[]
        >(`/api/v1/uploads/status?ids=${encodeURIComponent(ids.join(","))}`);
        for (const row of res.data ?? []) {
          const target = itemsRef.current.find((x) => x.photoId === row.photo_id);
          if (!target) continue;
          if (row.processing_status === "ready") {
            updateItem(target.localId, { status: "ready" });
          } else if (row.processing_status === "failed") {
            const isDup = (row.last_error ?? "").toLowerCase().includes("duplicate");
            updateItem(target.localId, {
              status: isDup ? "duplicate" : "failed",
              error: isDup ? "ภาพซ้ำในระบบ — ข้ามแล้ว" : row.last_error || "Worker แปลงไฟล์ไม่สำเร็จ",
            });
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [items, updateItem]);

  const enqueueFiles = useCallback(
    (files: File[], meta: { eventId: string; albumId: string; photographerId: string }) => {
      const added: UploadQueueItem[] = files.map((file) => ({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        eventId: meta.eventId,
        albumId: meta.albumId,
        photographerId: meta.photographerId,
        status: "queued",
      }));
      setMinimized(false);
      setItems((prev) => [...added, ...prev]);
    },
    []
  );

  const retryItem = useCallback((localId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.localId === localId ? { ...it, status: "queued", error: undefined } : it
      )
    );
  }, []);

  const clearCompleted = useCallback(() => {
    setItems((prev) =>
      prev.filter((it) => it.status === "queued" || it.status === "uploading" || it.status === "processing")
    );
  }, []);

  const doneCount = items.filter((i) => i.status === "ready" || i.status === "duplicate").length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <UploadManagerContext.Provider value={{ items, enqueueFiles, retryItem, clearCompleted }}>
      {children}

      {/* Persistent Floating Upload Drawer (left on desktop so it never overlaps bottom-right Toasts) */}
      <AnimatePresence>
        {items.length > 0 && (
          <motion.div
            key="upload-drawer"
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="liquid-glass-strong fixed right-4 bottom-4 z-[65] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl lg:right-auto lg:left-[17.25rem]"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <UploadCloud className="h-4 w-4 text-[var(--accent-purple)]" />
                <span className="tabular-nums">
                  อัปโหลด {doneCount}/{items.length} ({pct}%)
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMinimized((m) => !m)}
                  aria-label="ย่อหรือขยายแถบอัปโหลด"
                  className="rounded-full p-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  {minimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={clearCompleted}
                  aria-label="ล้างรายการที่เสร็จแล้ว"
                  className="rounded-full p-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="h-1 w-full bg-[var(--surface-subtle)]">
              <motion.div
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="h-full bg-[var(--accent-purple)]"
              />
            </div>

            <AnimatePresence initial={false}>
              {!minimized && (
                <motion.div
                  key="upload-list"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="max-h-60 divide-y divide-[var(--hairline)] overflow-y-auto px-3 py-1"
                >
                  {items.slice(0, 50).map((it) => (
                    <div key={it.localId} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--text-primary)]">{it.file.name}</p>
                        <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                          {formatBytes(it.file.size)} •{" "}
                          {it.status === "queued"
                            ? "รอคิว"
                            : it.status === "uploading"
                              ? "กำลังอัปโหลด..."
                              : it.status === "processing"
                                ? "Worker กำลังสร้าง WebP..."
                                : it.status === "ready"
                                  ? `เสร็จสิ้น (#${it.shortCode ?? ""})`
                                  : it.error ?? "ล้มเหลว"}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {it.status === "ready" ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--status-ok)]" />
                        ) : it.status === "failed" ? (
                          <button
                            type="button"
                            onClick={() => retryItem(it.localId)}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-rose)]"
                          >
                            <RotateCw className="h-3 w-3" />
                            ลองใหม่
                          </button>
                        ) : it.status === "duplicate" ? (
                          <AlertCircle className="h-4 w-4 text-[var(--status-warning)]" />
                        ) : (
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-purple)]" />
                        )}
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </UploadManagerContext.Provider>
  );
}
