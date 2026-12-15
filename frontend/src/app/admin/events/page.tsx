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

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Eye,
  EyeOff,
  FolderPlus,
  Trash2,
  Pencil,
  Save,
  AlertTriangle,
  Star,
  ArrowUp,
  Sparkles,
  Calendar,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import {
  generateSmartEnglishSlugs,
  isValidEnglishSlug,
  makeThaiDateAlbumPreset,
  sanitizeEnglishSlug,
  sanitizeSlugWhileTyping,
} from "@/lib/english-slug";
import { cn } from "@/lib/utils";
import { isAdminRole, type AlbumSummary, type EventSummary } from "@/types/api";

const PRIORITY_OPTIONS = [
  { value: 2, label: "สำคัญมาก (ปักหมุดบนสุด)", shortLabel: "สำคัญมาก" },
  { value: 1, label: "สำคัญ (แสดงก่อนปกติ)", shortLabel: "สำคัญ" },
  { value: 0, label: "ปกติ", shortLabel: "ปกติ" },
  { value: -1, label: "รองลงมา", shortLabel: "รองลงมา" },
] as const;

const ALBUM_TOPIC_PRESETS = [
  { label: "พิธีเปิด", title: "พิธีเปิดกิจกรรม", slug: "opening" },
  { label: "ขบวนพาเหรด", title: "ขบวนพาเหรด", slug: "parade" },
  { label: "เชียร์ลีดเดอร์", title: "เชียร์ลีดเดอร์และสแตนด์เชียร์", slug: "cheerleader" },
  { label: "มอบรางวัล", title: "พิธีมอบรางวัล", slug: "awards" },
  { label: "ไฮไลต์", title: "ภาพไฮไลต์ประทับใจ", slug: "highlights" },
] as const;

function PriorityBadge({ priority }: { priority?: number }) {
  const p = priority ?? 0;
  if (p >= 2) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-rose)]">
        <Star className="h-2.5 w-2.5 fill-current" />
        สำคัญมาก
      </span>
    );
  }
  if (p === 1) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
        <ArrowUp className="h-2.5 w-2.5" />
        สำคัญ
      </span>
    );
  }
  if (p < 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
        รองลงมา
      </span>
    );
  }
  return null;
}

type DeleteTarget =
  | { kind: "event"; item: EventSummary }
  | { kind: "album"; item: AlbumSummary };

export default function AdminEventsPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canDelete = isAdminRole(user?.role);
  const isSuperAdmin = user?.role === "super_admin";

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);

  // Create Event form state
  const [evTitle, setEvTitle] = useState("");
  const [evSlug, setEvSlug] = useState("");
  const [evSlugTouched, setEvSlugTouched] = useState(false);
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evDesc, setEvDesc] = useState("");
  const [evPriority, setEvPriority] = useState<number>(0);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Create Album form state
  const [alTitle, setAlTitle] = useState("");
  const [alSlug, setAlSlug] = useState("");
  const [alSlugTouched, setAlSlugTouched] = useState(false);
  const [alDesc, setAlDesc] = useState("");
  const [alOrder, setAlOrder] = useState(0);
  const [alPriority, setAlPriority] = useState<number>(0);
  const [creatingAlbum, setCreatingAlbum] = useState(false);

  // Edit Event sheet state
  const [editingEvent, setEditingEvent] = useState<EventSummary | null>(null);
  const [editEvTitle, setEditEvTitle] = useState("");
  const [editEvSlug, setEditEvSlug] = useState("");
  const [editEvDate, setEditEvDate] = useState("");
  const [editEvDesc, setEditEvDesc] = useState("");
  const [editEvPriority, setEditEvPriority] = useState<number>(0);
  const [editEvPublished, setEditEvPublished] = useState(true);
  const [savingEvent, setSavingEvent] = useState(false);

  // Edit Album sheet state
  const [editingAlbum, setEditingAlbum] = useState<AlbumSummary | null>(null);
  const [editAlTitle, setEditAlTitle] = useState("");
  const [editAlSlug, setEditAlSlug] = useState("");
  const [editAlDesc, setEditAlDesc] = useState("");
  const [editAlOrder, setEditAlOrder] = useState<number>(0);
  const [editAlPriority, setEditAlPriority] = useState<number>(0);
  const [editAlPublished, setEditAlPublished] = useState(true);
  const [savingAlbum, setSavingAlbum] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deletePhotoCount, setDeletePhotoCount] = useState<number>(0);
  const [forceDeleteChecked, setForceDeleteChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // AI English Slug Suggester state
  const [evAiSuggestions, setEvAiSuggestions] = useState<string[]>([]);
  const [evAiLoading, setEvAiLoading] = useState(false);
  const [alAiSuggestions, setAlAiSuggestions] = useState<string[]>([]);
  const [alAiLoading, setAlAiLoading] = useState(false);
  const [editEvAiSuggestions, setEditEvAiSuggestions] = useState<string[]>([]);
  const [editEvAiLoading, setEditEvAiLoading] = useState(false);
  const [editAlAiSuggestions, setEditAlAiSuggestions] = useState<string[]>([]);
  const [editAlAiLoading, setEditAlAiLoading] = useState(false);

  const loadEvents = (preferEventId?: string) => {
    apiFetch<EventSummary[]>("/api/v1/admin/events")
      .then((res) => {
        const list = res.data ?? [];
        setEvents(list);
        const targetId = preferEventId ?? selectedEventId;
        if (targetId && list.some((e) => e.id === targetId)) {
          setSelectedEventId(targetId);
        } else {
          setSelectedEventId(list[0]?.id ?? "");
        }
      })
      .catch(() => {});
  };

  const loadAlbums = (eventId: string) => {
    if (!eventId) {
      setAlbums([]);
      return;
    }
    apiFetch<AlbumSummary[]>(`/api/v1/admin/events/${eventId}/albums`)
      .then((res) => setAlbums(res.data ?? []))
      .catch(() => {});
  };

  useEffect(() => {
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadAlbums(selectedEventId);
  }, [selectedEventId]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const eventSlugs = useMemo(() => events.map((e) => e.slug), [events]);
  const albumSlugs = useMemo(() => albums.map((a) => a.slug), [albums]);

  const requestAiSlugs = async (
    title: string,
    kind: "event" | "album",
    existing: string[],
    setLoading: (v: boolean) => void,
    setSuggestions: (v: string[]) => void,
    applyFirst: (slug: string) => void
  ) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      pushToast({ title: "กรุณาพิมพ์ชื่อกิจกรรมหรืออัลบั้มก่อนให้ AI ช่วยคิด", tone: "warning" });
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ concepts?: string[]; ai_powered?: boolean }>(
        "/api/v1/admin/ai/suggest-slug",
        {
          method: "POST",
          body: JSON.stringify({ title: cleanTitle, kind }),
        }
      );
      const concepts = res.data?.concepts ?? [];
      const suggestions = generateSmartEnglishSlugs(cleanTitle, kind, existing, concepts);
      setSuggestions(suggestions);
      if (suggestions[0]) {
        applyFirst(suggestions[0]);
      }
      pushToast({
        title: res.data?.ai_powered
          ? "AI สร้างรหัสลิงก์ภาษาอังกฤษให้แล้ว"
          : "สร้างรหัสลิงก์ภาษาอังกฤษอัตโนมัติแล้ว",
        description: suggestions[0] ? `แนะนำ: /${suggestions[0]}` : undefined,
        tone: "success",
      });
    } catch {
      const fallback = generateSmartEnglishSlugs(cleanTitle, kind, existing, []);
      setSuggestions(fallback);
      if (fallback[0]) applyFirst(fallback[0]);
    } finally {
      setLoading(false);
    }
  };

  const evInstantSuggestions = useMemo(
    () => (evAiSuggestions.length > 0 ? evAiSuggestions : generateSmartEnglishSlugs(evTitle, "event", eventSlugs)),
    [evAiSuggestions, evTitle, eventSlugs]
  );

  const alInstantSuggestions = useMemo(
    () => (alAiSuggestions.length > 0 ? alAiSuggestions : generateSmartEnglishSlugs(alTitle, "album", albumSlugs)),
    [alAiSuggestions, alTitle, albumSlugs]
  );

  const dupEventSlug = useMemo(() => {
    const clean = sanitizeEnglishSlug(evSlug);
    return clean.length > 0 && events.some((e) => e.slug.toLowerCase() === clean);
  }, [evSlug, events]);

  const dupAlbumSlug = useMemo(() => {
    const clean = sanitizeEnglishSlug(alSlug);
    return clean.length > 0 && albums.some((a) => a.slug.toLowerCase() === clean);
  }, [alSlug, albums]);

  // --- Create Event ---
  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const generated = generateSmartEnglishSlugs(evTitle, "event", eventSlugs)[0] ?? "";
    const cleanSlug = sanitizeEnglishSlug(evSlug || generated);
    if (!evTitle.trim() || !isValidEnglishSlug(cleanSlug)) {
      pushToast({
        title: "รหัสลิงก์ต้องเป็นภาษาอังกฤษเท่านั้น",
        description: "ใช้ตัวอักษรภาษาอังกฤษตัวพิมพ์เล็ก (a-z), ตัวเลข (0-9) และขีดกลาง (-) เท่านั้น เช่น sports-69",
        tone: "error",
      });
      return;
    }
    setCreatingEvent(true);
    try {
      const res = await apiFetch<EventSummary>("/api/v1/admin/events", {
        method: "POST",
        body: JSON.stringify({
          slug: cleanSlug,
          title: evTitle.trim(),
          description: evDesc.trim(),
          event_date: evDate,
          priority: evPriority,
          is_published: true,
        }),
      });
      setEvTitle("");
      setEvSlug("");
      setEvSlugTouched(false);
      setEvAiSuggestions([]);
      setEvDesc("");
      setEvPriority(0);
      loadEvents(res.data.id);
      pushToast({ title: "สร้างอีเวนต์เรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      pushToast({
        title: "สร้างอีเวนต์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : "กรุณาลองใหม่อีกครั้ง",
        tone: "error",
      });
    } finally {
      setCreatingEvent(false);
    }
  };

  // --- Toggle Publish Event ---
  const togglePublishEvent = async (ev: EventSummary) => {
    try {
      await apiFetch(`/api/v1/admin/events/${ev.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_published: !ev.is_published }),
      });
      loadEvents(selectedEventId);
      pushToast({
        title: ev.is_published ? `ซ่อนอีเวนต์ "${ev.title}" แล้ว` : `เผยแพร่อีเวนต์ "${ev.title}" แล้ว`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "เปลี่ยนสถานะอีเวนต์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  // --- Open Edit Event ---
  const openEditEvent = (ev: EventSummary) => {
    setEditingEvent(ev);
    setEditEvTitle(ev.title);
    setEditEvSlug(ev.slug);
    setEditEvDate(ev.event_date);
    setEditEvDesc(ev.description ?? "");
    setEditEvPriority(ev.priority ?? 0);
    setEditEvPublished(ev.is_published);
    setEditEvAiSuggestions([]);
  };

  const saveEditEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    const cleanSlug = sanitizeEnglishSlug(editEvSlug);
    if (!isValidEnglishSlug(cleanSlug)) {
      pushToast({
        title: "รหัสลิงก์ต้องเป็นภาษาอังกฤษเท่านั้น",
        description: "กดปุ่ม 'AI ช่วยคิด' เพื่อให้ระบบแปลงเป็นรหัสภาษาอังกฤษให้อัตโนมัติ",
        tone: "error",
      });
      return;
    }
    setSavingEvent(true);
    try {
      await apiFetch(`/api/v1/admin/events/${editingEvent.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          slug: cleanSlug,
          title: editEvTitle.trim(),
          description: editEvDesc.trim(),
          event_date: editEvDate,
          priority: editEvPriority,
          is_published: editEvPublished,
        }),
      });
      setEditingEvent(null);
      loadEvents(selectedEventId);
      pushToast({ title: "บันทึกการแก้ไขอีเวนต์เรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      pushToast({
        title: "บันทึกการแก้ไขอีเวนต์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setSavingEvent(false);
    }
  };

  // --- Create Album ---
  const createAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    const generated = generateSmartEnglishSlugs(alTitle, "album", albumSlugs)[0] ?? "";
    const cleanSlug = sanitizeEnglishSlug(alSlug || generated);
    if (!alTitle.trim() || !isValidEnglishSlug(cleanSlug)) {
      pushToast({
        title: "รหัสลิงก์อัลบั้มต้องเป็นภาษาอังกฤษเท่านั้น",
        description: "ใช้ตัวอักษรภาษาอังกฤษตัวพิมพ์เล็ก (a-z), ตัวเลข (0-9) และขีดกลาง (-) เท่านั้น เช่น day-11-dec-69",
        tone: "error",
      });
      return;
    }
    setCreatingAlbum(true);
    try {
      await apiFetch(`/api/v1/admin/events/${selectedEventId}/albums`, {
        method: "POST",
        body: JSON.stringify({
          slug: cleanSlug,
          title: alTitle.trim(),
          description: alDesc.trim(),
          sort_order: Number(alOrder) || 0,
          priority: alPriority,
          is_published: true,
        }),
      });
      setAlTitle("");
      setAlSlug("");
      setAlSlugTouched(false);
      setAlAiSuggestions([]);
      setAlDesc("");
      setAlOrder(albums.length + 1);
      setAlPriority(0);
      loadAlbums(selectedEventId);
      pushToast({ title: "เพิ่มอัลบั้มเรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      pushToast({
        title: "เพิ่มอัลบั้มไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : "กรุณาตรวจสอบว่า slug ไม่ซ้ำกับอัลบั้มเดิม",
        tone: "error",
      });
    } finally {
      setCreatingAlbum(false);
    }
  };

  // --- Toggle Publish Album ---
  const togglePublishAlbum = async (al: AlbumSummary) => {
    try {
      await apiFetch(`/api/v1/admin/albums/${al.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_published: !al.is_published }),
      });
      loadAlbums(selectedEventId);
      pushToast({
        title: al.is_published ? `ซ่อนอัลบั้ม "${al.title}" แล้ว` : `เผยแพร่อัลบั้ม "${al.title}" แล้ว`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "เปลี่ยนสถานะอัลบั้มไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  // --- Open Edit Album ---
  const openEditAlbum = (al: AlbumSummary) => {
    setEditingAlbum(al);
    setEditAlTitle(al.title);
    setEditAlSlug(al.slug);
    setEditAlDesc(al.description ?? "");
    setEditAlOrder(al.sort_order ?? 0);
    setEditAlPriority(al.priority ?? 0);
    setEditAlPublished(al.is_published);
    setEditAlAiSuggestions([]);
  };

  const saveEditAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlbum) return;
    const cleanSlug = sanitizeEnglishSlug(editAlSlug);
    if (!isValidEnglishSlug(cleanSlug)) {
      pushToast({
        title: "รหัสลิงก์อัลบั้มต้องเป็นภาษาอังกฤษเท่านั้น",
        description: "กดปุ่ม 'AI ช่วยคิด' เพื่อให้ระบบแปลงเป็นรหัสภาษาอังกฤษให้อัตโนมัติ",
        tone: "error",
      });
      return;
    }
    setSavingAlbum(true);
    try {
      await apiFetch(`/api/v1/admin/albums/${editingAlbum.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          slug: cleanSlug,
          title: editAlTitle.trim(),
          description: editAlDesc.trim(),
          sort_order: Number(editAlOrder) || 0,
          priority: editAlPriority,
          is_published: editAlPublished,
        }),
      });
      setEditingAlbum(null);
      loadAlbums(selectedEventId);
      pushToast({ title: "บันทึกการแก้ไขอัลบั้มเรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      pushToast({
        title: "บันทึกการแก้ไขอัลบั้มไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setSavingAlbum(false);
    }
  };

  // --- Confirm Delete Event / Album ---
  const openDeleteDialog = (target: DeleteTarget) => {
    setDeleteTarget(target);
    setDeletePhotoCount(target.item.photo_count ?? 0);
    setForceDeleteChecked(false);
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    const isEvent = deleteTarget.kind === "event";
    const id = deleteTarget.item.id;
    const forceQS = forceDeleteChecked && isSuperAdmin ? "?force=true" : "";
    const endpoint = isEvent
      ? `/api/v1/admin/events/${id}${forceQS}`
      : `/api/v1/admin/albums/${id}${forceQS}`;

    setDeleting(true);
    try {
      const res = await apiFetch<{ deleted: boolean; deleted_photos?: number }>(endpoint, {
        method: "DELETE",
      });
      const removedPhotos = res.data?.deleted_photos ?? 0;
      setDeleteTarget(null);
      setForceDeleteChecked(false);
      if (isEvent) {
        const nextEvent = events.find((ev) => ev.id !== id);
        loadEvents(nextEvent?.id ?? "");
      } else {
        loadAlbums(selectedEventId);
        loadEvents(selectedEventId);
      }
      pushToast({
        title: isEvent
          ? `ลบอีเวนต์ "${deleteTarget.item.title}" แล้ว`
          : `ลบอัลบั้ม "${deleteTarget.item.title}" แล้ว`,
        description:
          removedPhotos > 0
            ? `ลบไฟล์รูปภาพที่เกี่ยวข้องทั้งหมด ${removedPhotos.toLocaleString("th-TH")} รูปเรียบร้อยแล้ว`
            : undefined,
        tone: "success",
      });
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === "ALBUM_HAS_PHOTOS" || err.code === "EVENT_HAS_PHOTOS")
      ) {
        const backendCount = Number(
          (err.details as { photo_count?: number } | undefined)?.photo_count ?? 0
        );
        if (backendCount > 0) setDeletePhotoCount(backendCount);
        pushToast({
          title: "ยังมีรูปภาพอยู่ภายในรายการนี้",
          description: err.message,
          tone: "error",
        });
      } else {
        pushToast({
          title: isEvent ? "ลบอีเวนต์ไม่สำเร็จ" : "ลบอัลบั้มไม่สำเร็จ",
          description: err instanceof ApiError ? err.message : "กรุณาลองใหม่อีกครั้ง",
          tone: "error",
        });
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          จัดการอีเวนต์และอัลบั้มย่อย
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          สร้าง แก้ไข ตั้งระดับความสำคัญ เปิด-ปิดการเผยแพร่ และลบกิจกรรมหรืออัลบั้มย่อยได้ครบทุกส่วน
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ================= EVENTS COLUMN ================= */}
        <section className="space-y-4">
          <form
            onSubmit={createEvent}
            className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
          >
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">สร้างอีเวนต์ใหม่</h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="text-[11px] text-[var(--text-secondary)]">
                ชื่อกิจกรรม
                <input
                  required
                  value={evTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setEvTitle(nextTitle);
                    setEvAiSuggestions([]);
                    if (!evSlugTouched) {
                      const auto = generateSmartEnglishSlugs(nextTitle, "event", eventSlugs)[0] ?? "";
                      setEvSlug(auto);
                    }
                  }}
                  placeholder="เช่น กีฬาสี 2569"
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </label>
              <div className="text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center justify-between gap-1">
                  <span>รหัสลิงก์ (อังกฤษเท่านั้น a-z, 0-9, -)</span>
                  <button
                    type="button"
                    disabled={evAiLoading || !evTitle.trim()}
                    onClick={() =>
                      void requestAiSlugs(
                        evTitle,
                        "event",
                        eventSlugs,
                        setEvAiLoading,
                        setEvAiSuggestions,
                        (s) => {
                          setEvSlugTouched(false);
                          setEvSlug(s);
                        }
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)] hover:opacity-85 disabled:opacity-40"
                  >
                    <Sparkles className={cn("h-3 w-3", evAiLoading && "animate-spin")} />
                    <span>{evAiLoading ? "กำลังคิด..." : "AI ช่วยคิด"}</span>
                  </button>
                </div>
                <input
                  required
                  value={evSlug}
                  onChange={(e) => {
                    setEvSlugTouched(true);
                    setEvSlug(sanitizeSlugWhileTyping(e.target.value));
                  }}
                  placeholder="เช่น sports-69"
                  className={cn(
                    "mt-1 h-10 w-full rounded-xl border bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]",
                    dupEventSlug ? "border-red-500" : "border-[var(--hairline)]"
                  )}
                />
              </div>
            </div>
            {evInstantSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-[var(--text-muted)]">รหัสแนะนำ:</span>
                {evInstantSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setEvSlugTouched(true);
                      setEvSlug(s);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono transition-colors",
                      evSlug === s
                        ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] font-semibold text-[var(--accent-purple)]"
                        : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    /{s}
                  </button>
                ))}
              </div>
            )}
            {dupEventSlug && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-[11px] text-red-500">
                <span>รหัสลิงก์ &quot;/{evSlug.trim()}&quot; ซ้ำกับอีเวนต์ที่มีอยู่แล้ว</span>
                <button
                  type="button"
                  onClick={() => {
                    setEvSlugTouched(true);
                    setEvSlug(`${evSlug.trim()}-${events.length + 1}`);
                  }}
                  className="shrink-0 rounded-full bg-red-500/20 px-2.5 py-0.5 font-semibold hover:bg-red-500/30"
                >
                  เติมเลขต่อท้าย
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="text-[11px] text-[var(--text-secondary)]">
                วันที่จัดกิจกรรม
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="text-[11px] text-[var(--text-secondary)]">
                ระดับความสำคัญ
                <select
                  value={evPriority}
                  onChange={(e) => setEvPriority(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <input
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="คำอธิบายสั้น (ไม่บังคับ)"
              className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />

            <button
              type="submit"
              disabled={creatingEvent || dupEventSlug}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              {creatingEvent ? "กำลังสร้าง..." : "สร้างอีเวนต์"}
            </button>
          </form>

          <div className="space-y-2">
            {events.map((ev) => (
              <div
                key={ev.id}
                onClick={() => setSelectedEventId(ev.id)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-2xl border p-4 transition-colors",
                  selectedEventId === ev.id
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
                    : "border-[var(--hairline)] bg-[var(--surface)]"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {ev.title}
                    </p>
                    <PriorityBadge priority={ev.priority} />
                  </div>
                  <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    /{ev.slug} • {ev.event_date} • {ev.photo_count.toLocaleString("th-TH")} รูป
                  </p>
                  {ev.description && (
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {ev.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditEvent(ev);
                    }}
                    aria-label="แก้ไขอีเวนต์"
                    title="แก้ไขข้อมูลอีเวนต์"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void togglePublishEvent(ev);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    {ev.is_published ? (
                      <Eye className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                    )}
                    <span className="hidden sm:inline">{ev.is_published ? "เผยแพร่" : "ซ่อน"}</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteDialog({ kind: "event", item: ev });
                      }}
                      aria-label="ลบอีเวนต์"
                      title="ลบอีเวนต์"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] hover:opacity-85"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================= ALBUMS COLUMN ================= */}
        <section className="space-y-4">
          <form
            onSubmit={createAlbum}
            className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                เพิ่มอัลบั้มย่อยในอีเวนต์ที่เลือก
              </h2>
              {selectedEvent && (
                <p className="text-[11px] text-[var(--accent-purple-text)]">
                  กำลังจัดการอัลบั้มของ: {selectedEvent.title}
                </p>
              )}
            </div>

            {/* 1-Click Quick-Fill Album Name & English Slug Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <Calendar className="h-3 w-3" />
                ตั้งชื่อด่วน:
              </span>
              {[
                { label: "วันนี้", offset: 0 },
                { label: "เมื่อวาน", offset: -1 },
              ].map((dp) => (
                <button
                  key={dp.label}
                  type="button"
                  onClick={() => {
                    const p = makeThaiDateAlbumPreset(dp.offset);
                    setAlTitle(p.title);
                    setAlSlugTouched(false);
                    setAlAiSuggestions([]);
                    const unique = generateSmartEnglishSlugs(p.title, "album", albumSlugs)[0] || p.slug;
                    setAlSlug(unique);
                  }}
                  className="rounded-full border border-[var(--accent-purple)]/35 bg-[var(--accent-purple-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-purple)] hover:opacity-85"
                >
                  {dp.label}
                </button>
              ))}
              {ALBUM_TOPIC_PRESETS.map((tp) => (
                <button
                  key={tp.slug}
                  type="button"
                  onClick={() => {
                    setAlTitle(tp.title);
                    setAlSlugTouched(false);
                    setAlAiSuggestions([]);
                    const unique = generateSmartEnglishSlugs(tp.title, "album", albumSlugs, [tp.slug])[0] || tp.slug;
                    setAlSlug(unique);
                  }}
                  className="rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {tp.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="text-[11px] text-[var(--text-secondary)]">
                ชื่ออัลบั้ม
                <input
                  required
                  value={alTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setAlTitle(nextTitle);
                    setAlAiSuggestions([]);
                    if (!alSlugTouched) {
                      const auto = generateSmartEnglishSlugs(nextTitle, "album", albumSlugs)[0] ?? "";
                      setAlSlug(auto);
                    }
                  }}
                  placeholder="เช่น วันที่ 15 ธันวาคม 2569"
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </label>
              <div className="text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center justify-between gap-1">
                  <span>รหัสลิงก์ (อังกฤษเท่านั้น a-z, 0-9, -)</span>
                  <button
                    type="button"
                    disabled={alAiLoading || !alTitle.trim()}
                    onClick={() =>
                      void requestAiSlugs(
                        alTitle,
                        "album",
                        albumSlugs,
                        setAlAiLoading,
                        setAlAiSuggestions,
                        (s) => {
                          setAlSlugTouched(false);
                          setAlSlug(s);
                        }
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)] hover:opacity-85 disabled:opacity-40"
                  >
                    <Sparkles className={cn("h-3 w-3", alAiLoading && "animate-spin")} />
                    <span>{alAiLoading ? "กำลังคิด..." : "AI ช่วยคิด"}</span>
                  </button>
                </div>
                <input
                  required
                  value={alSlug}
                  onChange={(e) => {
                    setAlSlugTouched(true);
                    setAlSlug(sanitizeSlugWhileTyping(e.target.value));
                  }}
                  placeholder="เช่น day-15-dec-69 หรือ parade"
                  className={cn(
                    "mt-1 h-10 w-full rounded-xl border bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]",
                    dupAlbumSlug ? "border-red-500" : "border-[var(--hairline)]"
                  )}
                />
              </div>
            </div>
            {alInstantSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-[var(--text-muted)]">รหัสแนะนำ:</span>
                {alInstantSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setAlSlugTouched(true);
                      setAlSlug(s);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono transition-colors",
                      alSlug === s
                        ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] font-semibold text-[var(--accent-purple)]"
                        : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    /{s}
                  </button>
                ))}
              </div>
            )}

            {dupAlbumSlug && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-[11px] text-red-500">
                <span>รหัสลิงก์ &quot;/{alSlug.trim()}&quot; ซ้ำกับอัลบั้มเดิมในอีเวนต์นี้</span>
                <button
                  type="button"
                  onClick={() => {
                    setAlSlugTouched(true);
                    setAlSlug(`${alSlug.trim()}-${albums.length + 1}`);
                  }}
                  className="shrink-0 rounded-full bg-red-500/20 px-2.5 py-0.5 font-semibold hover:bg-red-500/30"
                >
                  เติมเลขต่อท้าย
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="text-[11px] text-[var(--text-secondary)]">
                ระดับความสำคัญ
                <select
                  value={alPriority}
                  onChange={(e) => setAlPriority(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-[var(--text-secondary)]">
                ลำดับย่อย (เลขน้อยขึ้นก่อน)
                <input
                  type="number"
                  value={alOrder}
                  onChange={(e) => setAlOrder(Number(e.target.value))}
                  placeholder="0"
                  className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <input
              value={alDesc}
              onChange={(e) => setAlDesc(e.target.value)}
              placeholder="คำอธิบายอัลบั้มสั้น ๆ (ไม่บังคับ)"
              className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />

            <button
              type="submit"
              disabled={!selectedEventId || creatingAlbum || dupAlbumSlug}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-45"
            >
              <FolderPlus className="h-4 w-4" />
              {creatingAlbum ? "กำลังเพิ่ม..." : "เพิ่มอัลบั้ม"}
            </button>
          </form>

          <div className="space-y-2">
            {albums.length === 0 ? (
              <p className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-muted)]">
                ยังไม่มีอัลบั้มในอีเวนต์นี้
              </p>
            ) : (
              albums.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {al.title}
                      </p>
                      <PriorityBadge priority={al.priority} />
                      {!isValidEnglishSlug(al.slug) && (
                        <button
                          type="button"
                          onClick={() => openEditAlbum(al)}
                          className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500 hover:bg-amber-500/25"
                          title="คลิกเพื่อแก้เป็นรหัสภาษาอังกฤษ"
                        >
                          แก้รหัสเป็นอังกฤษ
                        </button>
                      )}
                      {!al.is_published && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                          ซ่อนอยู่
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      /{al.slug} • ลำดับ {al.sort_order} • {al.photo_count.toLocaleString("th-TH")} รูป
                    </p>
                    {al.description && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        {al.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditAlbum(al)}
                      aria-label="แก้ไขอัลบั้ม"
                      title="แก้ไขข้อมูลอัลบั้ม"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePublishAlbum(al)}
                      aria-label={al.is_published ? "ซ่อนอัลบั้ม" : "เผยแพร่อัลบั้ม"}
                      title={al.is_published ? "กำลังเผยแพร่ (กดเพื่อซ่อน)" : "ซ่อนอยู่ (กดเพื่อเผยแพร่)"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      {al.is_published ? (
                        <Eye className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                      )}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => openDeleteDialog({ kind: "album", item: al })}
                        aria-label="ลบอัลบั้ม"
                        title="ลบอัลบั้ม"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] hover:opacity-85"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* ================= EDIT EVENT SHEET ================= */}
      <AdaptiveSheet
        open={Boolean(editingEvent)}
        onClose={() => setEditingEvent(null)}
        title="แก้ไขข้อมูลอีเวนต์"
        subtitle={editingEvent ? `/${editingEvent.slug}` : undefined}
      >
        <form onSubmit={saveEditEvent} className="space-y-4 text-xs">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
            ชื่อกิจกรรม
            <input
              required
              value={editEvTitle}
              onChange={(e) => setEditEvTitle(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <div className="block text-[11px] font-medium text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <span>รหัสลิงก์ (อังกฤษเท่านั้น a-z, 0-9, -)</span>
              <button
                type="button"
                disabled={editEvAiLoading || !editEvTitle.trim()}
                onClick={() =>
                  void requestAiSlugs(
                    editEvTitle,
                    "event",
                    eventSlugs.filter((s) => s !== editingEvent?.slug),
                    setEditEvAiLoading,
                    setEditEvAiSuggestions,
                    (s) => setEditEvSlug(s)
                  )
                }
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)] hover:opacity-85 disabled:opacity-40"
              >
                <Sparkles className={cn("h-3 w-3", editEvAiLoading && "animate-spin")} />
                <span>{editEvAiLoading ? "กำลังคิด..." : "AI ช่วยคิดรหัสอังกฤษ"}</span>
              </button>
            </div>
            <input
              required
              value={editEvSlug}
              onChange={(e) => setEditEvSlug(sanitizeSlugWhileTyping(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]"
            />
            {editEvAiSuggestions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {editEvAiSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEditEvSlug(s)}
                    className="rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)] hover:border-[var(--accent-purple)]"
                  >
                    /{s}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
              วันที่จัดกิจกรรม
              <input
                type="date"
                required
                value={editEvDate}
                onChange={(e) => setEditEvDate(e.target.value)}
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
              ระดับความสำคัญ
              <select
                value={editEvPriority}
                onChange={(e) => setEditEvPriority(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
            คำอธิบายกิจกรรม
            <textarea
              rows={3}
              value={editEvDesc}
              onChange={(e) => setEditEvDesc(e.target.value)}
              placeholder="คำอธิบายสั้น ๆ ของกิจกรรม..."
              className="mt-1 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="flex items-center gap-2.5 rounded-xl bg-[var(--surface-subtle)]/70 px-3 py-2.5 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={editEvPublished}
              onChange={(e) => setEditEvPublished(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-purple)]"
            />
            <span>เผยแพร่อีเวนต์นี้บนหน้าแกลเลอรี่สาธารณะ</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingEvent(null)}
              className="h-10 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={savingEvent}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingEvent ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
            </button>
          </div>
        </form>
      </AdaptiveSheet>

      {/* ================= EDIT ALBUM SHEET ================= */}
      <AdaptiveSheet
        open={Boolean(editingAlbum)}
        onClose={() => setEditingAlbum(null)}
        title="แก้ไขข้อมูลอัลบั้มย่อย"
        subtitle={editingAlbum ? `/${editingAlbum.slug}` : undefined}
      >
        <form onSubmit={saveEditAlbum} className="space-y-4 text-xs">
          <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
            ชื่ออัลบั้ม
            <input
              required
              value={editAlTitle}
              onChange={(e) => setEditAlTitle(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <div className="block text-[11px] font-medium text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <span>รหัสลิงก์ (อังกฤษเท่านั้น a-z, 0-9, -)</span>
              <button
                type="button"
                disabled={editAlAiLoading || !editAlTitle.trim()}
                onClick={() =>
                  void requestAiSlugs(
                    editAlTitle,
                    "album",
                    albumSlugs.filter((s) => s !== editingAlbum?.slug),
                    setEditAlAiLoading,
                    setEditAlAiSuggestions,
                    (s) => setEditAlSlug(s)
                  )
                }
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)] hover:opacity-85 disabled:opacity-40"
              >
                <Sparkles className={cn("h-3 w-3", editAlAiLoading && "animate-spin")} />
                <span>{editAlAiLoading ? "กำลังคิด..." : "AI ช่วยคิดรหัสอังกฤษ"}</span>
              </button>
            </div>
            <input
              required
              value={editAlSlug}
              onChange={(e) => setEditAlSlug(sanitizeSlugWhileTyping(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]"
            />
            {editAlAiSuggestions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {editAlAiSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEditAlSlug(s)}
                    className="rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)] hover:border-[var(--accent-purple)]"
                  >
                    /{s}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
              ระดับความสำคัญ
              <select
                value={editAlPriority}
                onChange={(e) => setEditAlPriority(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
              ลำดับย่อย (เลขน้อยขึ้นก่อน)
              <input
                type="number"
                value={editAlOrder}
                onChange={(e) => setEditAlOrder(Number(e.target.value))}
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
          <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
            คำอธิบายอัลบั้ม
            <textarea
              rows={3}
              value={editAlDesc}
              onChange={(e) => setEditAlDesc(e.target.value)}
              placeholder="คำอธิบายสั้น ๆ ของอัลบั้ม..."
              className="mt-1 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="flex items-center gap-2.5 rounded-xl bg-[var(--surface-subtle)]/70 px-3 py-2.5 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={editAlPublished}
              onChange={(e) => setEditAlPublished(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-purple)]"
            />
            <span>เผยแพร่อัลบั้มนี้บนหน้าแกลเลอรี่สาธารณะ</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingAlbum(null)}
              className="h-10 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={savingAlbum}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAlbum ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
            </button>
          </div>
        </form>
      </AdaptiveSheet>

      {/* ================= DELETE CONFIRMATION SHEET ================= */}
      <AdaptiveSheet
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title={deleteTarget?.kind === "event" ? "ยืนยันการลบอีเวนต์" : "ยืนยันการลบอัลบั้ม"}
        subtitle={deleteTarget?.item.title}
      >
        {deleteTarget && (
          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <div className="space-y-1">
                <p className="font-semibold">
                  ต้องการลบ{deleteTarget.kind === "event" ? "อีเวนต์" : "อัลบั้ม"} &quot;
                  {deleteTarget.item.title}&quot; ใช่หรือไม่?
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  รหัสลิงก์ /{deleteTarget.item.slug} • รูปภาพที่เผยแพร่ในรายการนี้:{" "}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {deleteTarget.item.photo_count.toLocaleString("th-TH")} รูป
                  </strong>
                </p>
              </div>
            </div>

            {deletePhotoCount > 0 && (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-3.5">
                {isSuperAdmin ? (
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={forceDeleteChecked}
                      onChange={(e) => setForceDeleteChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-red-600"
                    />
                    <span>
                      <strong className="text-red-500">
                        ยืนยันลบถาวรพร้อมรูปภาพทั้งหมดภายใน ({deletePhotoCount.toLocaleString("th-TH")} รูป)
                      </strong>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                        จะลบไฟล์ WebP บน SSD, ไฟล์ต้นฉบับบน HDD, ล้างแคช CDN และข้อมูลในฐานข้อมูลทั้งหมดอย่างถาวร
                      </span>
                    </span>
                  </label>
                ) : (
                  <p className="text-[11px] text-red-500">
                    รายการนี้ยังมีรูปภาพอยู่ {deletePhotoCount.toLocaleString("th-TH")} รูป กรุณาลบรูปภาพในหน้าจัดการรูปภาพก่อน หรือติดต่อแอดมินระดับสูงเพื่อลบพร้อมรูปทั้งหมด
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-10 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  (deletePhotoCount > 0 && (!isSuperAdmin || !forceDeleteChecked))
                }
                onClick={() => void executeDelete()}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-red-600 px-5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting
                  ? "กำลังลบ..."
                  : deletePhotoCount > 0
                    ? "ลบถาวรพร้อมรูปทั้งหมด"
                    : "ยืนยันการลบ"}
              </button>
            </div>
          </div>
        )}
      </AdaptiveSheet>
    </div>
  );
}
