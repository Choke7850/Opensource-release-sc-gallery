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
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  Loader2,
  MoreHorizontal,
  MousePointerClick,
  RefreshCw,
  RotateCw,
  Search,
  Trash2,
  X,
  AlertTriangle,
  Cpu,
  Camera,
  Calendar,
  Hash,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useDragSelect } from "@/hooks/use-drag-select";
import { useToast } from "@/components/ui/toast-provider";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { formatBytes, cn } from "@/lib/utils";
import {
  isAdminRole,
  type AlbumSummary,
  type EventSummary,
  type PhotoAdminDetail,
  type PhotoCard,
} from "@/types/api";

interface ContextMenuState {
  x: number;
  y: number;
  photo: PhotoCard;
}

export default function AdminPhotosPage() {
  const { user, config } = useAuth();
  const { pushToast } = useToast();

  const [photos, setPhotos] = useState<PhotoCard[]>([]);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [eventFilterSlug, setEventFilterSlug] = useState("");
  const [albumFilterSlug, setAlbumFilterSlug] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);

  // Multi-select + Desktop Marquee + Mobile Samsung Slide-to-Select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastSelectIdx = useRef<number | null>(null);
  const dragAreaRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const requestVersionRef = useRef(0);

  // Right-click Context Menu
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);

  // Deep Inspector Drawer
  const [inspectPhotoId, setInspectPhotoId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PhotoAdminDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Permanent Delete Confirm Modal
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isSuperAdmin = user?.role === "super_admin";
  const isAdmin = isAdminRole(user?.role);
  const canManagePhoto = useCallback(
    (p: PhotoCard) => isSuperAdmin || (Boolean(user?.id) && p.uploaded_by === user?.id),
    [isSuperAdmin, user?.id]
  );
  const publicOrigin = config?.gallery_public_host
    ? `https://${config.gallery_public_host}`
    : "";

  // Debounce search query
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 280);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Load events for filter dropdown
  useEffect(() => {
    if (!user) return;
    apiFetch<EventSummary[]>("/api/v1/admin/events")
      .then((res) => setEvents(res.data ?? []))
      .catch(() => {});
  }, [user]);

  const selectedEventObj = useMemo(
    () => events.find((e) => e.slug === eventFilterSlug) ?? null,
    [events, eventFilterSlug]
  );

  // Load albums whenever selected event changes
  useEffect(() => {
    if (!selectedEventObj) {
      setAlbums([]);
      setAlbumFilterSlug("");
      return;
    }
    apiFetch<AlbumSummary[]>(`/api/v1/admin/events/${selectedEventObj.id}/albums`)
      .then((res) => setAlbums(res.data ?? []))
      .catch(() => setAlbums([]));
  }, [selectedEventObj]);

  const buildQueryString = useCallback(
    (cursor?: string) => {
      const sp = new URLSearchParams();
      sp.set("limit", "60");
      if (statusFilter) sp.set("status", statusFilter);
      if (eventFilterSlug) sp.set("event", eventFilterSlug);
      if (albumFilterSlug) sp.set("album", albumFilterSlug);
      if (debouncedQuery) sp.set("q", debouncedQuery);
      if (cursor) sp.set("cursor", cursor);
      return sp.toString();
    },
    [statusFilter, eventFilterSlug, albumFilterSlug, debouncedQuery]
  );

  const load = useCallback(() => {
    if (!user) return;
    const reqId = ++requestVersionRef.current;
    setLoading(true);
    setNextCursor(undefined);
    setHasMore(false);
    setSelectedIds(new Set());
    lastSelectIdx.current = null;

    apiFetch<PhotoCard[]>(`/api/v1/admin/photos?${buildQueryString()}`)
      .then((res) => {
        if (requestVersionRef.current !== reqId) return;
        setPhotos(res.data ?? []);
        setNextCursor(res.pagination?.next_cursor);
        setHasMore(Boolean(res.pagination?.has_more));
      })
      .catch(() => {})
      .finally(() => {
        if (requestVersionRef.current === reqId) setLoading(false);
      });
  }, [user, buildQueryString]);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = useCallback(() => {
    if (!user || loading || loadingMore || !hasMore || !nextCursor) return;
    const reqId = requestVersionRef.current;
    setLoadingMore(true);
    apiFetch<PhotoCard[]>(`/api/v1/admin/photos?${buildQueryString(nextCursor)}`)
      .then((res) => {
        if (requestVersionRef.current !== reqId) return;
        const incoming = res.data ?? [];
        setPhotos((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((p) => !seen.has(p.id))];
        });
        setNextCursor(res.pagination?.next_cursor);
        setHasMore(Boolean(res.pagination?.has_more));
      })
      .catch(() => {})
      .finally(() => {
        if (requestVersionRef.current === reqId) setLoadingMore(false);
      });
  }, [user, loading, loadingMore, hasMore, nextCursor, buildQueryString]);

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin: "650px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadMore]);

  // Unified Desktop Marquee + Mobile Samsung Slide-to-Select
  const { marqueeRect, isTouchSliding, shouldSuppressClick } = useDragSelect({
    containerRef: dragAreaRef,
    items: photos,
    selectedIds,
    selectMode: selectMode || selectedIds.size > 0,
    canSelect: canManagePhoto,
    onChangeSelected: (next) => setSelectedIds(next),
    onEnterSelectMode: () => setSelectMode(true),
    enabled: !loading && !inspectPhotoId && !confirmDeleteIds && !ctxMenu,
  });

  // Dismiss context menu on outside click / Escape / scroll
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);

  // Load Deep Inspector detail when opened
  const openInspector = useCallback(
    async (photoId: string) => {
      setInspectPhotoId(photoId);
      setDetail(null);
      setDetailLoading(true);
      try {
        const res = await apiFetch<PhotoAdminDetail>(`/api/v1/admin/photos/${photoId}/detail`);
        setDetail(res.data);
      } catch (err) {
        pushToast({
          title: "โหลดข้อมูลเชิงลึกไม่สำเร็จ",
          description: err instanceof ApiError ? err.message : undefined,
          tone: "error",
        });
      } finally {
        setDetailLoading(false);
      }
    },
    [pushToast]
  );

  const openContextMenu = (e: React.MouseEvent, photo: PhotoCard) => {
    if (isTouchSliding || shouldSuppressClick()) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const menuW = 240;
    const menuH = 340;
    const x = Math.min(e.clientX, window.innerWidth - menuW - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 12);
    setCtxMenu({ x: Math.max(12, x), y: Math.max(12, y), photo });
  };

  const toggleSelect = (id: string, idx: number, shiftKey: boolean) => {
    const targetPhoto = photos[idx];
    if (targetPhoto && !canManagePhoto(targetPhoto)) {
      pushToast({
        title: "ไม่สามารถเลือกรูปนี้เพื่อลบได้",
        description: "คุณสามารถลบหรือซ่อนได้เฉพาะรูปที่คุณเป็นผู้อัปโหลดเท่านั้น",
        tone: "warning",
      });
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectIdx.current !== null) {
        const [start, end] =
          lastSelectIdx.current < idx ? [lastSelectIdx.current, idx] : [idx, lastSelectIdx.current];
        for (let i = start; i <= end; i++) {
          if (photos[i] && canManagePhoto(photos[i])) next.add(photos[i].id);
        }
        return next;
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lastSelectIdx.current = idx;
      return next;
    });
  };

  const toggleVisibility = async (p: PhotoCard) => {
    const nextVis = p.visibility === "hidden" ? "public" : "hidden";
    try {
      await apiFetch(`/api/v1/admin/photos/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ visibility: nextVis }),
      });
      pushToast({
        title:
          nextVis === "hidden"
            ? `ซ่อนรูป #${p.short_code} และย้ายเข้า Quarantine แล้ว`
            : `กู้คืนรูป #${p.short_code} กลับสู่แกลเลอรี่แล้ว`,
        tone: "success",
      });
      setPhotos((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, visibility: nextVis } : item))
      );
      if (inspectPhotoId === p.id) void openInspector(p.id);
    } catch (err) {
      pushToast({
        title: "เปลี่ยนสถานะรูปไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  const reprocessPhoto = async (photoId: string, shortCode: string) => {
    try {
      await apiFetch(`/api/v1/admin/photos/${photoId}/reprocess`, { method: "POST" });
      pushToast({
        title: `ส่ง #${shortCode} กลับเข้าคิว Worker (libvips) แล้ว`,
        tone: "success",
      });
      load();
      if (inspectPhotoId === photoId) void openInspector(photoId);
    } catch (err) {
      pushToast({
        title: "สั่งแปลงใหม่ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  const runBulkAction = async (action: "hide" | "restore" | "delete", ids: string[]) => {
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      if (action === "delete" && ids.length === 1) {
        await apiFetch(`/api/v1/admin/photos/${ids[0]}`, { method: "DELETE" });
      } else {
        await apiFetch("/api/v1/admin/photos/bulk-action", {
          method: "POST",
          body: JSON.stringify({ action, photo_ids: ids }),
        });
      }
      const label =
        action === "delete"
          ? `ลบถาวร ${ids.length} รูป (SSD + HDD + DB) เรียบร้อย`
          : action === "hide"
            ? `ซ่อน ${ids.length} รูปเข้า Quarantine แล้ว`
            : `กู้คืน ${ids.length} รูปเรียบร้อย`;
      pushToast({ title: label, tone: "success" });
      const idSet = new Set(ids);
      setPhotos((prev) => {
        if (action === "delete") return prev.filter((item) => !idSet.has(item.id));
        const nextVis = action === "hide" ? "hidden" : "public";
        return prev.map((item) => (idSet.has(item.id) ? { ...item, visibility: nextVis } : item));
      });
      setSelectedIds(new Set());
      setSelectMode(false);
      setConfirmDeleteIds(null);
      if (inspectPhotoId && ids.includes(inspectPhotoId) && action === "delete") {
        setInspectPhotoId(null);
        setDetail(null);
      }
    } catch (err) {
      pushToast({
        title: "ดำเนินการไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ title: `คัดลอก${label}แล้ว`, description: text, tone: "success" });
    } catch {
      pushToast({ title: "คัดลอกไม่สำเร็จ", tone: "error" });
    }
  };

  const manageablePhotos = photos.filter((p) => canManagePhoto(p));
  const selectedArray = Array.from(selectedIds);
  const allSelected =
    manageablePhotos.length > 0 && selectedIds.size === manageablePhotos.length;
  const inSelectMode = selectMode || selectedIds.size > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-28">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">จัดการรูปภาพทั้งหมด</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            <span className="hidden md:inline">
              ลากเมาส์คลุมเพื่อเลือกหลายรูป • Shift+คลิกเลือกเป็นช่วง • คลิกขวาเปิดเมนูด่วน •{" "}
            </span>
            <span className="md:hidden">
              กดค้างแล้วลากนิ้วผ่านรูปเพื่อติ๊กอัตโนมัติ (แบบ Samsung Gallery) •{" "}
            </span>
            {isSuperAdmin
              ? "สิทธิ์ผู้ดูแลระดับสูง: จัดการและลบรูปได้ทุกคน"
              : "สิทธิ์สมาชิก: ลบหรือซ่อนได้เฉพาะรูปที่คุณเป็นผู้อัปโหลด"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {manageablePhotos.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (inSelectMode) {
                    setSelectMode(false);
                    setSelectedIds(new Set());
                    lastSelectIdx.current = null;
                  } else {
                    setSelectMode(true);
                  }
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium ring-1 transition-colors",
                  inSelectMode
                    ? "bg-[var(--accent-purple)] text-white ring-[var(--accent-purple)]"
                    : "bg-[var(--surface)] text-[var(--text-primary)] ring-[var(--hairline)]"
                )}
              >
                <MousePointerClick className="h-3.5 w-3.5" />
                {inSelectMode ? `โหมดเลือก (${selectedIds.size})` : "โหมดเลือก / ลากติ๊ก"}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (allSelected) {
                    setSelectedIds(new Set());
                    setSelectMode(false);
                  } else {
                    setSelectMode(true);
                    setSelectedIds(new Set(manageablePhotos.map((p) => p.id)));
                  }
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)]"
              >
                <CheckSquare className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                {allSelected ? "ยกเลิกทั้งหมด" : `เลือกที่โหลดแล้ว (${manageablePhotos.length})`}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={load}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </button>
        </div>
      </div>

      {/* Filter Bar: Event / Album / Status / Search */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="ค้นหา #IMG-..., อัลบั้ม, ช่างภาพ..."
            className="h-9 w-full rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
          />
        </div>

        <select
          value={eventFilterSlug}
          onChange={(e) => {
            setEventFilterSlug(e.target.value);
            setAlbumFilterSlug("");
          }}
          className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
        >
          <option value="">ทุกอีเวนต์</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.slug}>
              {ev.title} ({ev.photo_count})
            </option>
          ))}
        </select>

        {albums.length > 0 && (
          <select
            value={albumFilterSlug}
            onChange={(e) => setAlbumFilterSlug(e.target.value)}
            className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          >
            <option value="">ทุกอัลบั้ม</option>
            {albums.map((al) => (
              <option key={al.id} value={al.slug}>
                {al.title} ({al.photo_count})
              </option>
            ))}
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
        >
          <option value="">ทุกสถานะ</option>
          <option value="ready">พร้อมเผยแพร่ (ready)</option>
          <option value="pending">กำลังย่อไฟล์ (pending)</option>
          <option value="failed">ล้มเหลว (failed)</option>
        </select>

        <span className="tabular-nums ml-auto rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
          โหลดแล้ว {photos.length} รูป{hasMore ? "+" : " (ครบทั้งหมด)"}
        </span>
      </div>

      {inSelectMode && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-purple)]/30 bg-[var(--accent-purple-soft)]/50 px-3.5 py-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            <strong className="text-[var(--text-primary)]">โหมดเลือกหลายรูป:</strong>{" "}
            <span className="hidden md:inline">
              ลากเมาส์คลุมหลายรูปได้เลย (กด Shift/Ctrl ค้างเพื่อเลือกเพิ่ม)
            </span>
            <span className="md:hidden">
              แตะทีละรูป หรือกดค้าง/ปัดแนวนอนแล้วลากนิ้วผ่านรูปเพื่อติ๊กอัตโนมัติ
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectMode(false);
              setSelectedIds(new Set());
            }}
            className="shrink-0 font-semibold text-[var(--accent-purple)]"
          >
            ออก
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer aspect-[4/3] rounded-2xl" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-muted)]">
          ไม่พบรูปภาพในเงื่อนไขนี้
        </div>
      ) : (
        <div ref={dragAreaRef} className="-mx-2 px-2 py-1 select-none">
          <div className="relative grid grid-cols-2 gap-3 select-none md:grid-cols-4 lg:grid-cols-5">
            {photos.map((p, idx) => {
              const isSelected = selectedIds.has(p.id);
              const manageable = canManagePhoto(p);
              return (
                <div
                  key={p.id}
                  data-select-id={p.id}
                  data-select-index={idx}
                  style={{ WebkitTouchCallout: "none" }}
                  onContextMenu={(e) => openContextMenu(e, p)}
                  onClick={(e) => {
                    if (shouldSuppressClick()) return;
                    if (inSelectMode || e.shiftKey) {
                      toggleSelect(p.id, idx, e.shiftKey);
                    } else {
                      void openInspector(p.id);
                    }
                  }}
                  className={cn(
                    "group relative cursor-pointer overflow-hidden rounded-2xl border bg-[var(--surface)] transition-all select-none",
                    isSelected
                      ? "border-[var(--accent-purple)] ring-2 ring-[var(--accent-purple)]"
                      : "border-[var(--hairline)] hover:border-[var(--text-muted)]/40"
                  )}
                >
                  <div className="relative aspect-[4/3] bg-[var(--surface-subtle)]">
                    {p.processing_status === "ready" && p.thumb_url ? (
                      <img
                        src={p.thumb_url}
                        alt={p.short_code}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className={cn(
                          "h-full w-full object-cover",
                          p.visibility === "hidden" && "opacity-40"
                        )}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-[11px] font-medium text-[var(--text-secondary)]">
                        <span>
                          {p.processing_status === "pending"
                            ? "กำลังย่อไฟล์..."
                            : "ประมวลผลไม่สำเร็จ"}
                        </span>
                        {p.processing_status === "failed" && isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void reprocessPhoto(p.id, p.short_code);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple)] px-2.5 py-1 text-[10px] font-semibold text-white"
                          >
                            <RotateCw className="h-3 w-3" />
                            แปลงใหม่
                          </button>
                        )}
                      </div>
                    )}

                    {/* Multi-select Checkbox (only for photos the user can manage) */}
                    {manageable && (
                      <button
                        type="button"
                        aria-label="เลือกรูปนี้"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectMode(true);
                          toggleSelect(p.id, idx, e.shiftKey);
                        }}
                        className={cn(
                          "absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full border transition-opacity",
                          isSelected
                            ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white opacity-100"
                            : inSelectMode
                              ? "border-white/70 bg-black/55 text-white opacity-100"
                              : "border-white/70 bg-black/55 text-white opacity-0 group-hover:opacity-100"
                        )}
                      >
                        {isSelected && <Check className="h-4 w-4" strokeWidth={2.5} />}
                      </button>
                    )}

                    {/* Quick Menu Trigger Button (for Touch/iPad + Desktop convenience) */}
                    <button
                      type="button"
                      aria-label="เปิดเมนูด่วน"
                      onClick={(e) => openContextMenu(e, p)}
                      className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white opacity-85 transition-opacity hover:bg-black/85 md:opacity-0 md:group-hover:opacity-100"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    <span className="tabular-nums absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                      #{p.short_code}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--text-primary)]">{p.album.title}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {p.visibility} • {p.processing_status}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {manageable ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleVisibility(p);
                          }}
                          title={
                            p.visibility === "hidden"
                              ? "รูปถูกซ่อนอยู่ — คลิกเพื่อเผยแพร่"
                              : "กำลังเผยแพร่สาธารณะ — คลิกเพื่อซ่อน"
                          }
                          className={cn(
                            "inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors",
                            p.visibility === "hidden"
                              ? "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                              : "bg-[var(--surface-subtle)] text-[var(--status-ok)]"
                          )}
                        >
                          {p.visibility === "hidden" ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>ซ่อนอยู่</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>เผยแพร่</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span
                          title="รูปนี้ถูกอัปโหลดโดยสมาชิกท่านอื่น"
                          className="inline-flex h-7 shrink-0 items-center rounded-full bg-[var(--surface-subtle)] px-2.5 text-[10px] font-medium text-[var(--text-muted)]"
                        >
                          {p.visibility === "hidden" ? "ซ่อนอยู่" : "เผยแพร่"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Infinite Scroll Sentinel + Manual Load More Fallback */}
          <div ref={loadMoreSentinelRef} className="mt-6 flex flex-col items-center gap-2 py-4">
            {loadingMore ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2 text-xs text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-purple)]" />
                กำลังโหลดรูปเพิ่มเติม...
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={loadMore}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-5 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle)]"
              >
                โหลดรูปเพิ่ม (โหลดแล้ว {photos.length} รูป)
              </button>
            ) : (
              <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                แสดงครบทั้งหมด {photos.length} รูปแล้ว
              </p>
            )}
          </div>
        </div>
      )}

      {/* Visual Marquee Rubber-Band Selection Box */}
      {marqueeRect && (
        <div
          aria-hidden="true"
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
          }}
          className="pointer-events-none fixed z-[75] rounded-lg border-[1.5px] border-[var(--accent-purple)] bg-[var(--accent-purple)]/20 shadow-[0_0_0_1px_rgba(255,255,255,0.12)_inset]"
        />
      )}

      {/* Mobile Samsung-style Slide-to-Select Active Badge */}
      {isTouchSliding && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[80] flex justify-center px-4">
          <div className="liquid-glass-strong inline-flex items-center gap-2 rounded-full border border-[var(--accent-purple)]/50 px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-purple)]" />
            <span>กำลังลากเลือก ({selectedIds.size} รูป)</span>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Dock when >= 1 photo selected (positioned cleanly above Mobile Bottom Nav Dock) */}
      <AnimatePresence>
        {selectedArray.length > 0 && (
          <motion.div
            key="admin-bulk-dock"
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 flex justify-center px-3 lg:bottom-5 lg:pb-[env(safe-area-inset-bottom)]"
          >
            <div className="liquid-glass-strong pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full px-3 py-1.5 sm:gap-2 sm:px-4 sm:py-2">
              <span className="tabular-nums px-1 text-xs font-semibold text-[var(--text-primary)]">
                เลือกแล้ว{" "}
                <span className="text-[var(--accent-purple)]">{selectedArray.length}</span> รูป
              </span>

              <button
                type="button"
                disabled={deleting}
                onClick={() => void runBulkAction("hide", selectedArray)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-transform hover:bg-[var(--surface-hover)] active:scale-95 sm:px-3.5"
              >
                <EyeOff className="h-3.5 w-3.5" />
                ซ่อน
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => void runBulkAction("restore", selectedArray)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--status-ok)] transition-transform hover:bg-[var(--surface-hover)] active:scale-95 sm:px-3.5"
              >
                <Eye className="h-3.5 w-3.5" />
                กู้คืน
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteIds(selectedArray)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-rose)] px-3.5 text-xs font-semibold text-white transition-transform active:scale-95 sm:px-4"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ลบถาวร
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedIds(new Set());
                  setSelectMode(false);
                }}
                aria-label="ยกเลิกการเลือก"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-transform active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Apple-Style Liquid Glass Right-Click Context Menu */}
      <AnimatePresence>
        {ctxMenu && (
          <motion.div
            key="admin-ctx-menu"
            initial={{ opacity: 0, scale: 0.92, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -4 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            style={{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }}
            onClick={(e) => e.stopPropagation()}
            role="menu"
            className="liquid-glass-strong fixed z-[85] w-60 origin-top-left overflow-hidden rounded-2xl p-1.5 text-xs"
          >
          <div className="px-2.5 py-1.5">
            <p className="tabular-nums font-semibold text-[var(--text-primary)]">
              #{ctxMenu.photo.short_code}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {ctxMenu.photo.event.title} • {ctxMenu.photo.album.title}
            </p>
          </div>

          <div className="my-1 h-px bg-[var(--hairline)]" />

          <button
            type="button"
            onClick={() => {
              const pid = ctxMenu.photo.id;
              setCtxMenu(null);
              void openInspector(pid);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
          >
            <Info className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>ดูข้อมูลรายละเอียดเชิงลึก</span>
          </button>

          {ctxMenu.photo.processing_status === "ready" && (
            <a
              href={`${publicOrigin}/p/${ctxMenu.photo.short_code}`}
              target="_blank"
              rel="noreferrer"
              onClick={() => setCtxMenu(null)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>เปิดดูหน้าภาพสาธารณะ</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              const code = `#${ctxMenu.photo.short_code}`;
              setCtxMenu(null);
              void copyText(code, "รหัสรูป");
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
          >
            <Copy className="h-4 w-4 text-[var(--text-secondary)]" />
            <span>คัดลอกรหัสรูป</span>
          </button>

          {ctxMenu.photo.processing_status === "ready" && (
            <a
              href={ctxMenu.photo.download_url}
              onClick={() => setCtxMenu(null)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <Download className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>ดาวน์โหลดไฟล์ต้นฉบับ</span>
            </a>
          )}

          <div className="my-1 h-px bg-[var(--hairline)]" />

          {canManagePhoto(ctxMenu.photo) && (
            <button
              type="button"
              onClick={() => {
                const p = ctxMenu.photo;
                setCtxMenu(null);
                void toggleVisibility(p);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              {ctxMenu.photo.visibility === "hidden" ? (
                <>
                  <Eye className="h-4 w-4 text-[var(--status-ok)]" />
                  <span>กู้คืนรูปสู่แกลเลอรี่</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4 text-[var(--status-warning)]" />
                  <span>ซ่อนรูป (Quarantine)</span>
                </>
              )}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                const p = ctxMenu.photo;
                setCtxMenu(null);
                void reprocessPhoto(p.id, p.short_code);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <RotateCw className="h-4 w-4 text-[var(--status-info)]" />
              <span>สั่ง Worker แปลงใหม่</span>
            </button>
          )}

          {canManagePhoto(ctxMenu.photo) && (
            <>
              <button
                type="button"
                onClick={() => {
                  const p = ctxMenu.photo;
                  const idx = photos.findIndex((x) => x.id === p.id);
                  setCtxMenu(null);
                  toggleSelect(p.id, idx >= 0 ? idx : 0, false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <CheckSquare className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>{selectedIds.has(ctxMenu.photo.id) ? "ยกเลิกเลือกรูปนี้" : "เลือกรูปนี้"}</span>
              </button>

              <div className="my-1 h-px bg-[var(--hairline)]" />

              <button
                type="button"
                onClick={() => {
                  const id = ctxMenu.photo.id;
                  setCtxMenu(null);
                  setConfirmDeleteIds([id]);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
              >
                <Trash2 className="h-4 w-4" />
                <span>ลบรูปถาวร</span>
              </button>
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Deep Photo Inspector Drawer */}
      <AdaptiveSheet
        open={Boolean(inspectPhotoId)}
        onClose={() => {
          setInspectPhotoId(null);
          setDetail(null);
        }}
        title={detail ? `ข้อมูลเชิงลึก #${detail.short_code}` : "ข้อมูลรายละเอียดเชิงลึก"}
        subtitle={detail ? `${detail.event.title} • ${detail.album.title}` : "กำลังโหลด..."}
        widthClass="md:w-[460px] xl:w-[520px]"
        footer={
          detail && (
            <div className="flex flex-wrap items-center gap-2">
              {detail.processing_status === "ready" && (
                <a
                  href={detail.download_url}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white"
                >
                  <Download className="h-4 w-4" />
                  โหลดต้นฉบับ
                </a>
              )}
              {canManagePhoto(detail) && (
                <>
                  <button
                    type="button"
                    onClick={() => void toggleVisibility(detail)}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {detail.visibility === "hidden" ? (
                      <>
                        <Eye className="h-4 w-4 text-[var(--status-ok)]" />
                        กู้คืน
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-4 w-4" />
                        ซ่อน
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteIds([detail.id])}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-4 text-xs font-semibold text-[var(--accent-rose)]"
                  >
                    <Trash2 className="h-4 w-4" />
                    ลบถาวร
                  </button>
                </>
              )}
            </div>
          )
        }
      >
        {detailLoading || !detail ? (
          <div className="space-y-3">
            <div className="skeleton-shimmer aspect-[16/10] rounded-2xl" />
            <div className="skeleton-shimmer h-24 rounded-2xl" />
            <div className="skeleton-shimmer h-28 rounded-2xl" />
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Preview */}
            <div className="overflow-hidden rounded-2xl bg-black">
              {detail.preview_url && detail.processing_status === "ready" ? (
                <img
                  src={detail.preview_url}
                  alt={detail.short_code}
                  className="max-h-64 w-full object-contain"
                />
              ) : (
                <div className="flex h-44 items-center justify-center text-white/60">
                  ยังไม่มีภาพ Preview ({detail.processing_status})
                </div>
              )}
            </div>

            {/* Status Badges */}
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                สถานะไฟล์: {detail.processing_status}
              </span>
              <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                การมองเห็น: {detail.visibility}
              </span>
              <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                ดาวน์โหลด {detail.download_count} ครั้ง
              </span>
              <span className="tabular-nums rounded-full bg-[var(--accent-rose-soft)] px-2.5 py-1 font-medium text-[var(--accent-rose)]">
                ถูกใจ {detail.like_count ?? 0}
              </span>
              <span className="tabular-nums rounded-full bg-amber-500/15 px-2.5 py-1 font-medium text-amber-500">
                รายการโปรด {detail.favorite_count ?? 0}
              </span>
              <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                คำร้อง PDPA: {detail.takedown_count}
              </span>
            </div>

            {/* Metadata & EXIF */}
            <div className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
              <h3 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Camera className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                ข้อมูลภาพและ EXIF
              </h3>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">ชื่อไฟล์ต้นฉบับ</dt>
                  <dd className="truncate font-medium text-[var(--text-primary)]">
                    {detail.original_filename}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">ขนาดและชนิด</dt>
                  <dd className="tabular-nums font-medium text-[var(--text-primary)]">
                    {formatBytes(detail.file_size)} ({detail.mime_type})
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">ความละเอียด</dt>
                  <dd className="tabular-nums font-medium text-[var(--text-primary)]">
                    {detail.width} × {detail.height} px ({detail.orientation || "-"})
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">กล้อง / เลนส์</dt>
                  <dd className="truncate font-medium text-[var(--text-primary)]">
                    {detail.camera_model || "-"} {detail.lens_model ? `• ${detail.lens_model}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">เครดิตช่างภาพ</dt>
                  <dd className="truncate font-medium text-[var(--text-primary)]">
                    {detail.photographer.display_name}
                  </dd>
                  <dd className="truncate text-[10px] text-[var(--text-muted)]">
                    {detail.photographer_email}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">ผู้อัปโหลด</dt>
                  <dd className="truncate font-medium text-[var(--text-primary)]">
                    {detail.uploaded_by_name}
                  </dd>
                  <dd className="truncate text-[10px] text-[var(--text-muted)]">
                    {detail.uploaded_by_email}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-4 border-t border-[var(--hairline)] pt-2 text-[11px] text-[var(--text-secondary)]">
                <span className="tabular-nums inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  ถ่ายเมื่อ: {formatThaiDateTime(detail.taken_at)}
                </span>
                <span className="tabular-nums inline-flex items-center gap-1">
                  อัปโหลดเมื่อ: {formatThaiDateTime(detail.uploaded_at)}
                </span>
              </div>
            </div>

            {/* Technical Storage Paths & SHA-256 */}
            <div className="space-y-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
              <h3 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <HardDrive className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                ตำแหน่งไฟล์บน SSD / HDD และ SHA-256
              </h3>
              <div className="space-y-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <Hash className="h-3 w-3 shrink-0" />
                    <span className="truncate">{detail.file_hash_sha256 || "ยังไม่ได้คำนวณ"}</span>
                  </span>
                  {detail.file_hash_sha256 && (
                    <button
                      type="button"
                      onClick={() => void copyText(detail.file_hash_sha256, "SHA-256")}
                      className="shrink-0 text-[var(--accent-purple)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="truncate">
                  <span className="text-[var(--text-muted)]">SSD Thumb: </span>
                  {detail.thumb_path || "-"}
                </p>
                <p className="truncate">
                  <span className="text-[var(--text-muted)]">SSD Preview: </span>
                  {detail.preview_path || "-"}
                </p>
                <p className="truncate">
                  <span className="text-[var(--text-muted)]">HDD Original: </span>
                  {detail.original_path || "-"}
                </p>
                <p className="truncate">
                  <span className="text-[var(--text-muted)]">BlurHash: </span>
                  {detail.blurhash || "-"}
                </p>
              </div>
            </div>

            {/* Latest Worker Job Diagnostic */}
            {detail.latest_job && (
              <div className="space-y-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <Cpu className="h-3.5 w-3.5 text-[var(--status-info)]" />
                    Worker Job #{detail.latest_job.id}
                  </h3>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void reprocessPhoto(detail.id, detail.short_code)}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-purple)]"
                    >
                      <RotateCw className="h-3 w-3" />
                      แปลงใหม่
                    </button>
                  )}
                </div>
                <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  สถานะ: <strong>{detail.latest_job.status}</strong> • รอบลอง:{" "}
                  {detail.latest_job.attempts}/{detail.latest_job.max_attempts}
                </p>
                {detail.latest_job.last_error && (
                  <p className="rounded-xl bg-[var(--accent-rose-soft)] p-2.5 font-mono text-[11px] break-all text-[var(--accent-rose)]">
                    {detail.latest_job.last_error}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </AdaptiveSheet>

      {/* Permanent Delete Confirmation Modal */}
      <AnimatePresence>
        {confirmDeleteIds && confirmDeleteIds.length > 0 && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
            <motion.div
              key="del-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
              onClick={() => !deleting && setConfirmDeleteIds(null)}
            />
            <motion.div
              key="del-card"
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 8 }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="liquid-glass-strong relative z-10 w-full max-w-sm rounded-3xl p-6 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                ยืนยันการลบถาวร {confirmDeleteIds.length} รูป?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                ระบบจะลบข้อมูลในฐานข้อมูล ไฟล์ WebP บน SSD, ไฟล์ต้นฉบับบน HDD และล้าง Cloudflare Cache โดยไม่สามารถกู้คืนได้
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteIds(null)}
                  className="h-10 flex-1 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-95"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void runBulkAction("delete", confirmDeleteIds)}
                  className="h-10 flex-1 rounded-full bg-[var(--accent-rose)] text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-50"
                >
                  {deleting ? "กำลังลบ..." : "ลบถาวรทันที"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
