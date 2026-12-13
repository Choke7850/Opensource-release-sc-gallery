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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  UploadCloud,
  Trash2,
  X,
  Plus,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertTriangle,
  Undo2,
  Image as ImageIcon,
  CheckCircle2,
  Send,
  Layers,
} from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { useToast } from "@/components/ui/toast-provider";

const MAX_FILE_BYTES = 95 * 1024 * 1024;
const PAGE_SIZE = 36;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/heic",
  "image/heif",
]);
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".heic", ".heif"];

export type StagedPhotoIssue = "oversized" | "unsupported";

export interface StagedPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
  fingerprint: string;
  width?: number;
  height?: number;
  previewFailed?: boolean;
  issue?: StagedPhotoIssue;
}

interface RemovedBatch {
  items: { item: StagedPhotoItem; originalIndex: number }[];
}

export interface UploadStagingPreviewProps {
  eventId: string;
  albumId: string;
  eventTitle?: string;
  albumTitle?: string;
  photographerLabel?: string;
  isSuperAdmin: boolean;
  activeQueueCount: number;
  standardMaxBatch: number;
  onConfirmUpload: (files: File[]) => void;
}

function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

function isHeicFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  return ext === ".heic" || ext === ".heif" || mime === "image/heic" || mime === "image/heif";
}

function validatePhotoFile(file: File): StagedPhotoIssue | undefined {
  const ext = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  const typeOk =
    (mime !== "" && ALLOWED_MIME_TYPES.has(mime)) ||
    (ext !== "" && ALLOWED_EXTENSIONS.includes(ext));

  if (!typeOk) return "unsupported";
  if (file.size > MAX_FILE_BYTES) return "oversized";
  return undefined;
}

function makeFingerprint(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function UploadStagingPreview({
  eventId,
  albumId,
  eventTitle,
  albumTitle,
  photographerLabel,
  isSuperAdmin,
  activeQueueCount,
  standardMaxBatch,
  onConfirmUpload,
}: UploadStagingPreviewProps) {
  const { pushToast } = useToast();

  const [staged, setStaged] = useState<StagedPhotoItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "valid" | "issues">("all");
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [lastRemoved, setLastRemoved] = useState<RemovedBatch | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const stagedRef = useRef<StagedPhotoItem[]>([]);
  const lastRemovedRef = useRef<RemovedBatch | null>(null);
  stagedRef.current = staged;
  lastRemovedRef.current = lastRemoved;

  const revokeItems = useCallback((items: StagedPhotoItem[]) => {
    for (const it of items) {
      if (it.previewUrl) {
        URL.revokeObjectURL(it.previewUrl);
      }
    }
  }, []);

  // Revoke all object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      revokeItems(stagedRef.current);
      if (lastRemovedRef.current) {
        revokeItems(lastRemovedRef.current.items.map((x) => x.item));
      }
    };
  }, [revokeItems]);

  // Warn before accidentally closing tab with unconfirmed staged photos
  useEffect(() => {
    if (staged.length === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [staged.length]);

  const validItems = useMemo(() => staged.filter((it) => !it.issue), [staged]);
  const issueItems = useMemo(() => staged.filter((it) => Boolean(it.issue)), [staged]);
  const stagedIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    staged.forEach((it, idx) => map.set(it.id, idx));
    return map;
  }, [staged]);
  const totalValidBytes = useMemo(
    () => validItems.reduce((sum, it) => sum + it.file.size, 0),
    [validItems]
  );

  const remainingQuota = isSuperAdmin
    ? Number.POSITIVE_INFINITY
    : Math.max(0, standardMaxBatch - activeQueueCount);
  const overQuotaBy = isSuperAdmin
    ? 0
    : Math.max(0, validItems.length - remainingQuota);

  const filteredItems = useMemo(() => {
    if (filterMode === "valid") return validItems;
    if (filterMode === "issues") return issueItems;
    return staged;
  }, [filterMode, staged, validItems, issueItems]);

  // Keep filter and page within valid bounds when items change
  useEffect(() => {
    if (filterMode === "issues" && issueItems.length === 0) {
      setFilterMode("all");
    }
  }, [filterMode, issueItems.length]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const visibleItems = useMemo(() => {
    if (showAll || filteredItems.length <= PAGE_SIZE) return filteredItems;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, showAll, safePage]);

  const previewIndex = useMemo(() => {
    if (!previewId) return -1;
    return filteredItems.findIndex((it) => it.id === previewId);
  }, [filteredItems, previewId]);

  const previewItem = previewIndex >= 0 ? filteredItems[previewIndex] : null;

  const replaceLastRemoved = useCallback(
    (next: RemovedBatch | null) => {
      setLastRemoved((prev) => {
        if (prev) {
          revokeItems(prev.items.map((x) => x.item));
        }
        return next;
      });
    },
    [revokeItems]
  );

  const addFilesToStaging = useCallback(
    (fileList: FileList | File[] | null) => {
      if (!fileList) return;
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const existingFingerprints = new Set(stagedRef.current.map((it) => it.fingerprint));
      const newItems: StagedPhotoItem[] = [];
      let dupCount = 0;
      let issueCount = 0;

      for (const file of incoming) {
        const fp = makeFingerprint(file);
        if (existingFingerprints.has(fp)) {
          dupCount += 1;
          continue;
        }
        existingFingerprints.add(fp);
        const issue = validatePhotoFile(file);
        if (issue) issueCount += 1;

        const previewUrl = issue === "unsupported" ? "" : URL.createObjectURL(file);
        newItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          previewUrl,
          fingerprint: fp,
          issue,
        });
      }

      if (newItems.length > 0) {
        replaceLastRemoved(null);
        setStaged((prev) => [...prev, ...newItems]);
      }

      if (dupCount > 0 && newItems.length === 0) {
        pushToast({
          title: `ข้ามไฟล์ซ้ำ ${dupCount} ไฟล์`,
          description: "ไฟล์ที่เลือกอยู่ในรายการรอยืนยันครบแล้ว",
          tone: "info",
        });
      } else if (newItems.length > 0) {
        const notes: string[] = [];
        if (dupCount > 0) notes.push(`ข้ามไฟล์ซ้ำ ${dupCount} ไฟล์`);
        if (issueCount > 0) notes.push(`พบไฟล์ที่มีปัญหา ${issueCount} ไฟล์`);
        pushToast({
          title: `เพิ่มตัวอย่างภาพแล้ว ${newItems.length} รูป`,
          description:
            notes.length > 0
              ? `${notes.join(" • ")} — ตรวจสอบและลบออกได้ก่อนกดยืนยัน`
              : "ตรวจสอบภาพตัวอย่างและลบภาพที่ไม่ต้องการออกได้ก่อนกดยืนยันอัปโหลด",
          tone: issueCount > 0 ? "info" : "success",
        });
      }
    },
    [pushToast, replaceLastRemoved]
  );

  const removeIds = useCallback(
    (idsToRemove: Set<string>, advancePreview = false) => {
      if (idsToRemove.size === 0) return;

      // Determine next preview item before state update if deleting from lightbox
      if (advancePreview && previewId && idsToRemove.has(previewId)) {
        const curIdx = filteredItems.findIndex((it) => it.id === previewId);
        const remainingFiltered = filteredItems.filter((it) => !idsToRemove.has(it.id));
        if (remainingFiltered.length === 0) {
          setPreviewId(null);
        } else {
          const nextIdx = Math.min(Math.max(0, curIdx), remainingFiltered.length - 1);
          setPreviewId(remainingFiltered[nextIdx].id);
        }
      } else if (previewId && idsToRemove.has(previewId)) {
        setPreviewId(null);
      }

      const removedEntries: { item: StagedPhotoItem; originalIndex: number }[] = [];
      const kept: StagedPhotoItem[] = [];
      stagedRef.current.forEach((it, idx) => {
        if (idsToRemove.has(it.id)) {
          removedEntries.push({ item: it, originalIndex: idx });
        } else {
          kept.push(it);
        }
      });

      if (removedEntries.length === 0) return;

      replaceLastRemoved({ items: removedEntries });
      setStaged(kept);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of idsToRemove) next.delete(id);
        return next;
      });
    },
    [filteredItems, previewId, replaceLastRemoved]
  );

  const handleRemoveOne = useCallback(
    (id: string, fromLightbox = false) => {
      removeIds(new Set([id]), fromLightbox);
    },
    [removeIds]
  );

  const handleRemoveSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    removeIds(new Set(selectedIds));
    pushToast({
      title: `นำรูปออกแล้ว ${count} รูป`,
      description: "สามารถกดปุ่มเลิกทำเพื่อกู้คืนได้ทันที",
      tone: "info",
    });
  }, [selectedIds, removeIds, pushToast]);

  const handleRemoveIssues = useCallback(() => {
    if (issueItems.length === 0) return;
    const ids = new Set(issueItems.map((it) => it.id));
    removeIds(ids);
    pushToast({
      title: `ลบไฟล์ที่มีปัญหาออกแล้ว ${ids.size} ไฟล์`,
      tone: "info",
    });
  }, [issueItems, removeIds, pushToast]);

  const handleClearAll = useCallback(() => {
    if (staged.length === 0) return;
    const allIds = new Set(staged.map((it) => it.id));
    removeIds(allIds);
    setFilterMode("all");
    setPage(1);
    setShowAll(false);
    pushToast({
      title: `ล้างรายการรออัปโหลดแล้ว ${allIds.size} รูป`,
      description: "สามารถกดปุ่มเลิกทำเพื่อกู้คืนรายการเมื่อครู่ได้",
      tone: "info",
    });
  }, [staged, removeIds, pushToast]);

  const handleUndoRemove = useCallback(() => {
    if (!lastRemoved) return;
    const toRestore = [...lastRemoved.items].sort((a, b) => a.originalIndex - b.originalIndex);
    setStaged((prev) => {
      const next = [...prev];
      for (const entry of toRestore) {
        const insertAt = Math.min(entry.originalIndex, next.length);
        next.splice(insertAt, 0, entry.item);
      }
      return next;
    });
    // Clear lastRemoved WITHOUT revoking since those previewUrls are active again
    setLastRemoved(null);
    pushToast({
      title: `กู้คืนภาพตัวอย่างแล้ว ${toRestore.length} รูป`,
      tone: "success",
    });
  }, [lastRemoved, pushToast]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((it) => selectedIds.has(it.id));

  const toggleSelectAllFiltered = useCallback(() => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const it of filteredItems) next.delete(it.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const it of filteredItems) next.add(it.id);
        return next;
      });
    }
  }, [allFilteredSelected, filteredItems]);

  const handleImageLoaded = useCallback((id: string, width: number, height: number) => {
    if (!width || !height) return;
    setStaged((prev) =>
      prev.map((it) => (it.id === id && !it.width ? { ...it, width, height } : it))
    );
  }, []);

  const handleImageError = useCallback((id: string) => {
    setStaged((prev) =>
      prev.map((it) => (it.id === id && !it.previewFailed ? { ...it, previewFailed: true } : it))
    );
  }, []);

  const canConfirm =
    validItems.length > 0 &&
    Boolean(eventId) &&
    Boolean(albumId) &&
    (isSuperAdmin || validItems.length <= remainingQuota);

  const handleConfirm = useCallback(() => {
    if (!eventId || !albumId) {
      pushToast({
        title: "กรุณาเลือกอีเวนต์และอัลบั้มก่อนยืนยันอัปโหลด",
        tone: "error",
      });
      return;
    }
    if (validItems.length === 0) {
      pushToast({
        title: "ยังไม่มีภาพที่พร้อมอัปโหลด",
        description: "กรุณาเลือกไฟล์ภาพที่ถูกต้องอย่างน้อย 1 รูป",
        tone: "error",
      });
      return;
    }
    if (!isSuperAdmin && validItems.length > remainingQuota) {
      pushToast({
        title: `เกินเพดานคิวอัปโหลด ${standardMaxBatch} รูปต่อครั้ง`,
        description:
          remainingQuota > 0
            ? `เหลือโควตาอีก ${remainingQuota} รูป กรุณาลบออกอย่างน้อย ${validItems.length - remainingQuota} รูปก่อนกดยืนยัน`
            : `กำลังอัปโหลดอยู่ครบ ${standardMaxBatch} รูปแล้ว กรุณารอให้ชุดปัจจุบันอัปโหลดเสร็จก่อน`,
        tone: "error",
      });
      return;
    }

    const filesToUpload = validItems.map((it) => it.file);

    // Revoke previews for uploaded valid items; keep any issue items? Better: clear everything cleanly after confirm
    revokeItems(stagedRef.current);
    replaceLastRemoved(null);
    setStaged([]);
    setSelectedIds(new Set());
    setPreviewId(null);
    setFilterMode("all");
    setPage(1);
    setShowAll(false);

    onConfirmUpload(filesToUpload);
  }, [
    eventId,
    albumId,
    validItems,
    isSuperAdmin,
    remainingQuota,
    standardMaxBatch,
    revokeItems,
    replaceLastRemoved,
    onConfirmUpload,
    pushToast,
  ]);

  // Keyboard navigation inside full-size preview modal
  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewId(null);
      } else if (e.key === "ArrowLeft") {
        if (previewIndex > 0) {
          setPreviewId(filteredItems[previewIndex - 1].id);
        }
      } else if (e.key === "ArrowRight") {
        if (previewIndex < filteredItems.length - 1) {
          setPreviewId(filteredItems[previewIndex + 1].id);
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleRemoveOne(previewItem.id, true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewItem, previewIndex, filteredItems, handleRemoveOne]);

  return (
    <div className="space-y-4">
      {/* Shared hidden file input (sr-only + label htmlFor guarantees reliable iOS/Android/Desktop picker) */}
      <input
        id="scphoto-batch-photo-input"
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic,.heif"
        onChange={(e) => {
          addFilesToStaging(e.target.files);
          e.target.value = "";
        }}
        className="sr-only"
      />

      {/* Undo Banner when staged list became empty right after clearing/removing */}
      {staged.length === 0 && lastRemoved && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-xs">
          <span className="text-[var(--text-secondary)]">
            นำรูปออกจากรายการรออัปโหลดแล้ว {lastRemoved.items.length} รูป
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndoRemove}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple)] hover:text-white"
            >
              <Undo2 className="h-3.5 w-3.5" />
              เลิกทำ (กู้คืน)
            </button>
            <button
              type="button"
              onClick={() => replaceLastRemoved(null)}
              aria-label="ปิดแถบเลิกทำ"
              className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Empty State: Full Drag & Drop + Mobile Picker Zone */}
      {staged.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFilesToStaging(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-8 text-center transition-colors sm:p-12",
            dragging
              ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
              : "border-[var(--hairline)] bg-[var(--surface)] hover:border-[var(--accent-purple)]/60"
          )}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
            <UploadCloud className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
            ลากไฟล์รูปมาวางที่นี่ หรือคลิกเพื่อเลือกหลายรูปพร้อมกัน
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
            {isSuperAdmin
              ? "สิทธิ์แอดมินระดับสูง: อัปโหลดได้ไม่จำกัดจำนวนต่อครั้ง (ไม่เกิน 95 MB ต่อไฟล์) ระบบจะแสดงภาพตัวอย่างให้ตรวจสอบและลบออกก่อนกดยืนยันอัปโหลด"
              : `อัปโหลดได้ไม่เกินครั้งละ ${standardMaxBatch} รูป (ไม่เกิน 95 MB ต่อไฟล์) ระบบจะแสดงภาพตัวอย่างให้ตรวจสอบและลบออกก่อนกดยืนยันอัปโหลด`}
          </p>
          <label
            htmlFor="scphoto-batch-photo-input"
            onClick={(e) => e.stopPropagation()}
            className="mt-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>เลือกรูปภาพเพื่อตรวจสอบก่อนอัปโหลด</span>
          </label>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 font-medium text-[var(--text-secondary)]">
              ดูภาพตัวอย่างเต็มจอ + ลบออกก่อนส่ง
            </span>
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 font-medium text-[var(--text-secondary)]">
              ตรวจ Magic Bytes, ตัดซ้ำ SHA-256 และล้าง GPS อัตโนมัติ
            </span>
            {!isSuperAdmin && (
              <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 font-semibold text-[var(--accent-purple-text)]">
                {activeQueueCount > 0
                  ? `กำลังส่งในคิว ${activeQueueCount}/${standardMaxBatch} รูป (เพิ่มได้อีก ${remainingQuota} รูป)`
                  : `จำกัดสูงสุด ${standardMaxBatch} รูปต่อครั้ง`}
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Staged Review & Editing Area */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFilesToStaging(e.dataTransfer.files);
          }}
          className={cn(
            "space-y-4 rounded-3xl border p-4 transition-colors sm:p-5",
            dragging
              ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]/30"
              : "border-[var(--hairline)] bg-[var(--surface)]"
          )}
        >
          {/* Staging Header & Primary Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                  <Layers className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  ตรวจสอบภาพตัวอย่างก่อนอัปโหลด
                </h2>
                <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                  พร้อมอัปโหลด {validItems.length.toLocaleString("th-TH")} รูป
                </span>
                {issueItems.length > 0 && (
                  <span className="tabular-nums rounded-full bg-[var(--accent-rose-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-rose)]">
                    มีปัญหา {issueItems.length} ไฟล์
                  </span>
                )}
              </div>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                ขนาดรวมที่พร้อมส่ง {formatBytes(totalValidBytes)} • คลิกที่รูปเพื่อขยายเต็มจอ หรือกดปุ่มกากบาทเพื่อนำออกก่อนกดยืนยัน (ลากรูปมาวางเพิ่มได้ตลอด)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="scphoto-batch-photo-input"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-purple)]/60 hover:bg-[var(--surface-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มรูปเพิ่ม
              </label>

              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirm}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white shadow-sm transition-all",
                  canConfirm
                    ? "bg-[var(--accent-purple)] hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
                    : "cursor-not-allowed bg-[var(--surface-subtle)] text-[var(--text-muted)] shadow-none"
                )}
              >
                <Send className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  ยืนยันอัปโหลด {validItems.length > 0 ? `${validItems.length} รูป` : ""}
                </span>
              </button>
            </div>
          </div>

          {/* Validation / Quota Warnings */}
          {(!eventId || !albumId) && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>กรุณาเลือกอีเวนต์และอัลบั้มด้านบนให้ครบก่อนกดยืนยันอัปโหลด</span>
            </div>
          )}

          {overQuotaBy > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="tabular-nums">
                  เลือกไว้ {validItems.length} รูป เกินโควตาปัจจุบันอยู่ {overQuotaBy} รูป
                  {remainingQuota > 0
                    ? ` (สิทธิ์ปัจจุบันอัปโหลดเพิ่มได้อีก ${remainingQuota} รูป) กรุณาลบออกอย่างน้อย ${overQuotaBy} รูปก่อนยืนยัน`
                    : ` (กำลังส่งค้างในคิวครบ ${standardMaxBatch} รูปแล้ว) กรุณารอคิวเดิมเสร็จก่อน`}
                </span>
              </div>
            </div>
          )}

          {issueItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  พบ {issueItems.length} ไฟล์ที่ไม่รองรับหรือมีขนาดเกิน 95 MB (ไฟล์เหล่านี้จะไม่ถูกอัปโหลด)
                </span>
              </div>
              <button
                type="button"
                onClick={handleRemoveIssues}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-rose-500/20 px-3 text-[11px] font-semibold text-rose-300 transition-colors hover:bg-rose-500/30"
              >
                <Trash2 className="h-3 w-3" />
                ลบไฟล์ที่มีปัญหาทั้งหมด
              </button>
            </div>
          )}

          {/* Undo Bar (inline when items still exist) */}
          {lastRemoved && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                นำรูปออกแล้ว {lastRemoved.items.length} รูป
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndoRemove}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-3 text-[11px] font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple)] hover:text-white"
                >
                  <Undo2 className="h-3 w-3" />
                  เลิกทำ (กู้คืน)
                </button>
                <button
                  type="button"
                  onClick={() => replaceLastRemoved(null)}
                  aria-label="ปิดแจ้งเตือนเลิกทำ"
                  className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Selection & Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <span
                  className={cn(
                    "flex h-3.5 w-3.5 items-center justify-center rounded border",
                    allFilteredSelected
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                      : "border-[var(--text-muted)]"
                  )}
                >
                  {allFilteredSelected && <Check className="h-2.5 w-2.5" />}
                </span>
                <span>{allFilteredSelected ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}</span>
              </button>

              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 text-[11px] font-semibold text-[var(--accent-rose)] transition-colors hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="tabular-nums">ลบที่เลือก ({selectedIds.size})</span>
                </button>
              )}

              {issueItems.length > 0 && (
                <div className="inline-flex rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
                  {(
                    [
                      { key: "all", label: `ทั้งหมด (${staged.length})` },
                      { key: "valid", label: `พร้อมส่ง (${validItems.length})` },
                      { key: "issues", label: `มีปัญหา (${issueItems.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setFilterMode(tab.key);
                        setPage(1);
                      }}
                      className={cn(
                        "rounded-full px-2.5 py-1 font-medium transition-colors",
                        filterMode === tab.key
                          ? "bg-[var(--accent-purple)] text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-rose-soft)] hover:text-[var(--accent-rose)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              ล้างทั้งหมด
            </button>
          </div>

          {/* Thumbnail Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleItems.map((item) => {
              const globalIdx = stagedIndexMap.get(item.id) ?? 0;
              const isSelected = selectedIds.has(item.id);
              const heic = isHeicFile(item.file);

              return (
                <div
                  key={item.id}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-2xl border bg-[var(--surface-subtle)] transition-all",
                    item.issue
                      ? "border-rose-500/60 ring-1 ring-rose-500/30"
                      : isSelected
                        ? "border-[var(--accent-purple)] ring-2 ring-[var(--accent-purple)]/40"
                        : "border-[var(--hairline)] hover:border-[var(--accent-purple)]/50"
                  )}
                >
                  {/* Thumbnail Viewport */}
                  <div className="relative aspect-square w-full overflow-hidden bg-black/30">
                    {item.previewUrl && !item.previewFailed ? (
                      <button
                        type="button"
                        onClick={() => setPreviewId(item.id)}
                        className="block h-full w-full focus:outline-none"
                        aria-label={`ดูภาพตัวอย่าง ${item.file.name}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          loading="lazy"
                          decoding="async"
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            handleImageLoaded(item.id, img.naturalWidth, img.naturalHeight);
                          }}
                          onError={() => handleImageError(item.id)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewId(item.id)}
                        className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-[var(--text-secondary)]"
                        aria-label={`ดูรายละเอียดไฟล์ ${item.file.name}`}
                      >
                        <ImageIcon className="h-7 w-7 text-[var(--text-muted)]" />
                        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-primary)]">
                          {heic
                            ? "HEIC"
                            : item.issue === "unsupported"
                              ? "ไม่รองรับ"
                              : getFileExtension(item.file.name).replace(".", "") || "IMAGE"}
                        </span>
                        <span className="text-[10px] leading-tight text-[var(--text-muted)]">
                          {heic
                            ? "แปลง WebP อัตโนมัติตอนส่ง"
                            : item.issue === "unsupported"
                              ? "รูปแบบไฟล์ไม่รองรับ"
                              : "แสดงตัวอย่างไม่ได้"}
                        </span>
                      </button>
                    )}

                    {/* Top-Left: Select Checkbox + Index */}
                    <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelect(item.id);
                        }}
                        aria-label={isSelected ? `ยกเลิกเลือก ${item.file.name}` : `เลือก ${item.file.name}`}
                        className={cn(
                          "pointer-events-auto flex h-6 w-6 items-center justify-center rounded-lg border shadow-sm transition-colors",
                          isSelected
                            ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                            : "border-white/30 bg-black/55 text-white/90 hover:border-white/70 hover:bg-black/75"
                        )}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </button>
                      <span className="tabular-nums rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        #{globalIdx + 1}
                      </span>
                    </div>

                    {/* Top-Right: 1-Click Remove Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveOne(item.id);
                      }}
                      aria-label={`นำรูป ${item.file.name} ออก`}
                      title="เอารูปนี้ออก"
                      className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-sm transition-colors hover:bg-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>

                    {/* Bottom-Right: Hover Zoom Hint (Desktop) */}
                    {!item.issue && (
                      <button
                        type="button"
                        onClick={() => setPreviewId(item.id)}
                        aria-label={`ขยายดู ${item.file.name}`}
                        className="absolute right-2 bottom-2 hidden items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 sm:inline-flex"
                      >
                        <ZoomIn className="h-3 w-3" />
                        ขยาย
                      </button>
                    )}

                    {/* Issue Overlay Pill */}
                    {item.issue && (
                      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow">
                          <AlertTriangle className="h-3 w-3" />
                          {item.issue === "oversized" ? "เกิน 95 MB" : "ไม่รองรับ"}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Meta */}
                  <div className="space-y-0.5 px-2.5 py-2">
                    <p
                      className="truncate text-[11px] font-medium text-[var(--text-primary)]"
                      title={item.file.name}
                    >
                      {item.file.name}
                    </p>
                    <div className="tabular-nums flex items-center justify-between gap-1 text-[10px] text-[var(--text-secondary)]">
                      <span>{formatBytes(item.file.size)}</span>
                      {item.width && item.height ? (
                        <span className="truncate text-[var(--text-muted)]">
                          {item.width}×{item.height}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls (only when large batch > PAGE_SIZE) */}
          {filteredItems.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3 text-xs">
              <span className="tabular-nums text-[var(--text-secondary)]">
                {showAll
                  ? `กำลังแสดงทั้งหมด ${filteredItems.length.toLocaleString("th-TH")} รูป`
                  : `แสดงรูปที่ ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                      safePage * PAGE_SIZE,
                      filteredItems.length
                    )} จาก ${filteredItems.length.toLocaleString("th-TH")} รูป`}
              </span>
              <div className="flex items-center gap-1.5">
                {!showAll && (
                  <>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      ก่อนหน้า
                    </button>
                    <span className="tabular-nums px-2 text-[11px] text-[var(--text-secondary)]">
                      หน้า {safePage}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-40"
                    >
                      ถัดไป
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="inline-flex h-8 items-center rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--accent-purple-text)] hover:bg-[var(--surface-hover)]"
                >
                  {showAll ? `แบ่งหน้าละ ${PAGE_SIZE}` : "แสดงทั้งหมด"}
                </button>
              </div>
            </div>
          )}

          {/* Sticky Confirm Summary Bar */}
          <div className="liquid-glass-strong sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                <span className="tabular-nums">
                  พร้อมยืนยันอัปโหลด {validItems.length.toLocaleString("th-TH")} รูป (
                  {formatBytes(totalValidBytes)})
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                ปลายทาง: {eventTitle || "ยังไม่เลือกอีเวนต์"} / {albumTitle || "ยังไม่เลือกอัลบั้ม"}
                {photographerLabel ? ` • เครดิต: ${photographerLabel}` : ""}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="scphoto-batch-photo-input"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มรูป
              </label>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirm}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white shadow-sm transition-all",
                  canConfirm
                    ? "bg-[var(--accent-purple)] hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
                    : "cursor-not-allowed bg-[var(--surface-subtle)] text-[var(--text-muted)] shadow-none"
                )}
              >
                <Send className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  ยืนยันอัปโหลด {validItems.length > 0 ? `${validItems.length} รูป` : ""}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Size Pre-Upload Preview Lightbox (z-[90]) */}
      <AnimatePresence>
        {previewItem && (
          <motion.div
            key="staging-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setPreviewId(null)}
            className="sc-modal-backdrop fixed inset-0 z-[90] flex flex-col justify-between p-3 sm:p-6"
          >
            {/* Lightbox Top Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/70 px-4 py-2.5 text-white backdrop-blur-md"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="tabular-nums rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
                    {previewIndex + 1} / {filteredItems.length}
                  </span>
                  <p className="truncate text-xs font-semibold sm:text-sm">
                    {previewItem.file.name}
                  </p>
                </div>
                <p className="tabular-nums mt-0.5 text-[11px] text-white/70">
                  {formatBytes(previewItem.file.size)}
                  {previewItem.width && previewItem.height
                    ? ` • ${previewItem.width} × ${previewItem.height} px`
                    : ""}
                  {previewItem.issue === "oversized"
                    ? " • เกินขนาด 95 MB"
                    : previewItem.issue === "unsupported"
                      ? " • รูปแบบไฟล์ไม่รองรับ"
                      : ""}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRemoveOne(previewItem.id, true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>เอารูปนี้ออก</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewId(null)}
                  aria-label="ปิดหน้าต่างดูภาพตัวอย่าง"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Lightbox Center Image */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative mx-auto my-3 flex min-h-0 w-full max-w-5xl flex-1 items-center justify-center"
            >
              {previewIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setPreviewId(filteredItems[previewIndex - 1].id)}
                  aria-label="รูปก่อนหน้า"
                  className="absolute left-1 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white transition-colors hover:bg-black/85 sm:left-3"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {previewItem.previewUrl && !previewItem.previewFailed ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewItem.previewUrl}
                  alt={previewItem.file.name}
                  className="max-h-[76vh] max-w-full rounded-xl object-contain shadow-2xl"
                />
              ) : (
                <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-white/10 bg-black/75 p-8 text-center text-white">
                  <ImageIcon className="h-12 w-12 text-white/50" />
                  <p className="text-sm font-semibold">{previewItem.file.name}</p>
                  <p className="text-xs leading-relaxed text-white/70">
                    {isHeicFile(previewItem.file)
                      ? "เบราว์เซอร์นี้ยังไม่รองรับการแสดงพรีวิวไฟล์ HEIC โดยตรง แต่เมื่อกดยืนยันอัปโหลด ระบบจะแปลงเป็น WebP และเก็บต้นฉบับให้อัตโนมัติ"
                      : previewItem.issue === "unsupported"
                        ? "ไฟล์นี้ไม่ได้อยู่ในรูปแบบ JPEG, PNG หรือ HEIC ที่ระบบรองรับ กรุณานำออกจากรายการ"
                        : "ไม่สามารถแสดงตัวอย่างภาพในเบราว์เซอร์ได้"}
                  </p>
                </div>
              )}

              {previewIndex < filteredItems.length - 1 && (
                <button
                  type="button"
                  onClick={() => setPreviewId(filteredItems[previewIndex + 1].id)}
                  aria-label="รูปถัดไป"
                  className="absolute right-1 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white transition-colors hover:bg-black/85 sm:right-3"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Lightbox Bottom Hint */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-auto hidden rounded-full bg-black/65 px-4 py-1.5 text-[11px] text-white/75 backdrop-blur-md sm:block"
            >
              ใช้ปุ่มลูกศรซ้าย/ขวา เพื่อเลื่อนดูภาพ • กด Delete เพื่อนำภาพนี้ออก • กด Esc เพื่อปิด
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
