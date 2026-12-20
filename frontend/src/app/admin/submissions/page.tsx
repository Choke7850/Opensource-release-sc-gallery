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
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Filter,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast-provider";
import { useConfirm } from "@/components/ui/confirm-dialog-provider";
import { UploadLinkQrModal } from "@/components/admin/upload-link-qr-modal";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { sanitizeEnglishSlug } from "@/lib/english-slug";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { cn, formatBytes } from "@/lib/utils";
import {
  isAdminRole,
  type AlbumSummary,
  type ApproveSubmissionsResult,
  type EventSummary,
  type ExternalSubmission,
  type ExternalSubmissionStats,
  type ExternalUploadLink,
  type NSFWStatus,
  type PhotographerBrief,
} from "@/types/api";

type ActiveTab = "queue" | "links";

function nsfwBadgeMeta(status: NSFWStatus, score: number) {
  const pct = Math.round((score || 0) * 100);
  switch (status) {
    case "nsfw":
      return {
        label: `AI แจ้งเตือนโป๊เปลือย (${pct}%)`,
        cls: "bg-rose-500/20 text-rose-300 border-rose-500/40",
        blurDefault: true,
      };
    case "warning":
      return {
        label: `AI เตือนให้ตรวจสอบ (${pct}%)`,
        cls: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        blurDefault: true,
      };
    case "safe":
      return {
        label: "AI ตรวจผ่าน (ปกติ)",
        cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
        blurDefault: false,
      };
    case "manual_review":
      return {
        label: "รอตรวจด้วยสายตา",
        cls: "bg-sky-500/15 text-sky-300 border-sky-500/30",
        blurDefault: false,
      };
    default:
      return {
        label: "กำลังสแกน AI...",
        cls: "bg-zinc-500/20 text-zinc-300 border-zinc-500/30",
        blurDefault: false,
      };
  }
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminSubmissionsPage() {
  const { user, config } = useAuth();
  const { pushToast } = useToast();
  const { confirm } = useConfirm();

  const [tab, setTab] = useState<ActiveTab>("queue");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<ExternalSubmissionStats | null>(null);
  const [links, setLinks] = useState<ExternalUploadLink[]>([]);
  const [submissions, setSubmissions] = useState<ExternalSubmission[]>([]);
  const [submissionsTotal, setSubmissionsTotal] = useState(0);

  // Events, Albums & Photographers for approval / link defaults
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [eventAlbumsMap, setEventAlbumsMap] = useState<Record<string, AlbumSummary[]>>({});
  const [photographers, setPhotographers] = useState<PhotographerBrief[]>([]);

  // Queue filters
  const [filterLinkId, setFilterLinkId] = useState("");
  const [filterStatus, setFilterStatus] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [filterNsfw, setFilterNsfw] = useState<"all" | "flagged" | "nsfw" | "warning" | "safe" | "manual_review">("all");
  const [queueLoading, setQueueLoading] = useState(false);

  // Selection & moderation controls
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [inspectItem, setInspectItem] = useState<ExternalSubmission | null>(null);
  const [qrModalLink, setQrModalLink] = useState<ExternalUploadLink | null>(null);

  // Approval destination controls
  const [approveEventId, setApproveEventId] = useState("");
  const [approveAlbumId, setApproveAlbumId] = useState("");
  const [approveAutoCat, setApproveAutoCat] = useState(true);
  const [approveCreditMode, setApproveCreditMode] = useState<"external" | "staff">("external");
  const [approvePhotographerId, setApprovePhotographerId] = useState("");
  const [moderating, setModerating] = useState(false);
  const [rescanningId, setRescanningId] = useState<string | null>(null);

  // Reject reason modal
  const [rejectTargetIds, setRejectTargetIds] = useState<string[] | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Create link form
  const [createOpen, setCreateOpen] = useState(true);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [slugSuggestions, setSlugSuggestions] = useState<string[]>([]);
  const [suggestingSlug, setSuggestingSlug] = useState(false);
  const [newDesc, setNewDesc] = useState("");
  const [newRequireLogin, setNewRequireLogin] = useState(false);
  const [newMaxPhotos, setNewMaxPhotos] = useState("");
  const [newMaxPerUploader, setNewMaxPerUploader] = useState("");
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newExpiresAt, setNewExpiresAt] = useState("");
  const [newDefaultEventId, setNewDefaultEventId] = useState("");
  const [newDefaultAlbumId, setNewDefaultAlbumId] = useState("");
  const [newNsfwMode, setNewNsfwMode] = useState<"quarantine" | "auto_reject">("quarantine");
  const [creatingLink, setCreatingLink] = useState(false);

  // Edit link modal
  const [editingLink, setEditingLink] = useState<ExternalUploadLink | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editRequireLogin, setEditRequireLogin] = useState(false);
  const [editMaxPhotos, setEditMaxPhotos] = useState("");
  const [editMaxPerUploader, setEditMaxPerUploader] = useState("");
  const [editStartsAt, setEditStartsAt] = useState("");
  const [editExpiresAt, setEditExpiresAt] = useState("");
  const [editNsfwMode, setEditNsfwMode] = useState<"quarantine" | "auto_reject">("quarantine");
  const [savingEdit, setSavingEdit] = useState(false);

  const publicHost = config?.gallery_public_host || "gallery.example.org";

  const ensureAlbumsLoaded = useCallback(
    async (eventId: string) => {
      if (!eventId || eventAlbumsMap[eventId]) return;
      try {
        const res = await apiFetch<AlbumSummary[]>(`/api/v1/admin/events/${eventId}/albums`);
        setEventAlbumsMap((prev) => ({ ...prev, [eventId]: res.data ?? [] }));
      } catch {
        // ignore
      }
    },
    [eventAlbumsMap]
  );

  const loadCoreData = useCallback(async () => {
    try {
      const [statsRes, linksRes, eventsRes, photogsRes] = await Promise.all([
        apiFetch<ExternalSubmissionStats>("/api/v1/admin/submissions/stats"),
        apiFetch<ExternalUploadLink[]>("/api/v1/admin/submissions/links"),
        apiFetch<EventSummary[]>("/api/v1/admin/events"),
        apiFetch<PhotographerBrief[]>("/api/v1/admin/photographers"),
      ]);
      setStats(statsRes.data);
      setLinks(linksRes.data ?? []);
      const evs = eventsRes.data ?? [];
      setEvents(evs);
      setPhotographers(photogsRes.data ?? []);
      if (evs.length > 0 && !approveEventId) {
        setApproveEventId(evs[0].id);
      }
    } catch (err) {
      pushToast({
        title: "โหลดข้อมูลระบบรับรูปภายนอกไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [approveEventId, pushToast]);

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("status", filterStatus);
      qs.set("nsfw_status", filterNsfw);
      qs.set("limit", "100");
      if (filterLinkId) qs.set("link_id", filterLinkId);
      const res = await apiFetch<{ items: ExternalSubmission[]; total: number }>(
        `/api/v1/admin/submissions?${qs.toString()}`
      );
      setSubmissions(res.data?.items ?? []);
      setSubmissionsTotal(res.data?.total ?? 0);
      setSelectedIds(new Set());
    } catch (err) {
      pushToast({
        title: "โหลดรายการในคลังตรวจสอบไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setQueueLoading(false);
    }
  }, [filterLinkId, filterNsfw, filterStatus, pushToast]);

  useEffect(() => {
    if (!user || !isAdminRole(user.role)) return;
    void loadCoreData();
  }, [user, loadCoreData]);

  useEffect(() => {
    if (!user || !isAdminRole(user.role)) return;
    void loadQueue();
  }, [user, loadQueue]);

  useEffect(() => {
    if (approveEventId) void ensureAlbumsLoaded(approveEventId);
  }, [approveEventId, ensureAlbumsLoaded]);

  useEffect(() => {
    if (newDefaultEventId) void ensureAlbumsLoaded(newDefaultEventId);
  }, [newDefaultEventId, ensureAlbumsLoaded]);

  // Auto-select link default event/album when filtering by a specific link
  useEffect(() => {
    if (!filterLinkId) return;
    const found = links.find((l) => l.id === filterLinkId);
    if (found?.default_event_id) {
      setApproveEventId(found.default_event_id);
      if (found.default_album_id) {
        setApproveAlbumId(found.default_album_id);
        setApproveAutoCat(false);
      }
    }
  }, [filterLinkId, links]);

  const pendingItemsInView = useMemo(
    () => submissions.filter((s) => s.status === "pending"),
    [submissions]
  );

  const selectedPendingItems = useMemo(
    () => pendingItemsInView.filter((s) => selectedIds.has(s.id)),
    [pendingItemsInView, selectedIds]
  );

  const aiCategorySummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of selectedPendingItems) {
      const cat = s.ai_suggested_category || "ภาพจากผู้ส่งภายนอก";
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [selectedPendingItems]);

  if (!user || !isAdminRole(user.role)) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[var(--accent-rose)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          จำกัดสิทธิ์เฉพาะแอดมินสภาและแอดมินระดับสูง
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          ระบบสร้างลิงก์รับรูปภาพจากภายนอกและคลังตรวจสอบความปลอดภัยเปิดให้ใช้งานเฉพาะผู้มีสิทธิ์แอดมินสภาขึ้นไปเท่านั้น
        </p>
      </div>
    );
  }

  const handleSuggestSlug = async () => {
    const t = newTitle.trim();
    if (!t) {
      pushToast({ title: "กรุณากรอกชื่อกิจกรรมหรือชื่อลิงก์ก่อน", tone: "info" });
      return;
    }
    setSuggestingSlug(true);
    try {
      const res = await apiFetch<{ primary: string; suggestions: string[] }>("/api/v1/admin/ai/suggest-slug", {
        method: "POST",
        body: JSON.stringify({ title: t, kind: "event" }),
      });
      const list = res.data?.suggestions ?? [];
      setSlugSuggestions(list);
      if (res.data?.primary) {
        setNewSlug(res.data.primary);
      }
    } catch {
      const fallback = sanitizeEnglishSlug(t);
      if (fallback) setNewSlug(fallback);
    } finally {
      setSuggestingSlug(false);
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      pushToast({ title: "กรุณาระบุชื่อลิงก์หรือกิจกรรม", tone: "error" });
      return;
    }
    setCreatingLink(true);
    try {
      const cleanSlug = newSlug.trim() ? sanitizeEnglishSlug(newSlug) : "";
      const payload = {
        title: newTitle.trim(),
        slug: cleanSlug,
        description: newDesc.trim(),
        require_login: newRequireLogin,
        max_photos: newMaxPhotos.trim() ? Number(newMaxPhotos) : null,
        max_per_uploader: newMaxPerUploader.trim() ? Number(newMaxPerUploader) : null,
        starts_at: newStartsAt ? new Date(newStartsAt).toISOString() : null,
        expires_at: newExpiresAt ? new Date(newExpiresAt).toISOString() : null,
        default_event_id: newDefaultEventId || null,
        default_album_id: newDefaultEventId && newDefaultAlbumId ? newDefaultAlbumId : null,
        ai_nsfw_mode: newNsfwMode,
        is_active: true,
      };
      const res = await apiFetch<ExternalUploadLink>("/api/v1/admin/submissions/links", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      pushToast({
        title: "สร้างลิงก์รับรูปภาพสำเร็จ",
        description: res.data.is_random_token
          ? `สร้างโทเค็นสุ่ม 16 ตัวอัตโนมัติ: /submit/${res.data.slug}`
          : `สร้างลิงก์: /submit/${res.data.slug}`,
        tone: "success",
      });
      setNewTitle("");
      setNewSlug("");
      setSlugSuggestions([]);
      setNewDesc("");
      setNewMaxPhotos("");
      setNewMaxPerUploader("");
      setNewStartsAt("");
      setNewExpiresAt("");
      setNewDefaultEventId("");
      setNewDefaultAlbumId("");
      setNewRequireLogin(false);
      setNewNsfwMode("quarantine");
      setQrModalLink(res.data);
      await loadCoreData();
    } catch (err) {
      pushToast({
        title: "สร้างลิงก์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : "กรุณาตรวจสอบข้อมูลอีกครั้ง",
        tone: "error",
      });
    } finally {
      setCreatingLink(false);
    }
  };

  const handleToggleLinkActive = async (link: ExternalUploadLink) => {
    try {
      await apiFetch(`/api/v1/admin/submissions/links/${link.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !link.is_active }),
      });
      pushToast({
        title: !link.is_active ? "เปิดใช้งานลิงก์แล้ว" : "ปิดรับชั่วคราวแล้ว",
        tone: "success",
      });
      await loadCoreData();
    } catch (err) {
      pushToast({
        title: "เปลี่ยนสถานะลิงก์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  const handleDeleteLink = async (link: ExternalUploadLink) => {
    const ok = await confirm({
      title: `ยืนยันลบลิงก์ "${link.title}"`,
      description: `ต้องการลบลิงก์รับรูป /submit/${link.slug} ออกจากระบบใช่หรือไม่?`,
      detail: `รูปภาพที่ยังรอตรวจสอบในลิงก์นี้ (${link.pending_count.toLocaleString("th-TH")} รูป) จะถูกลบออกจากคลังตรวจสอบทั้งหมด ส่วนรูปภาพที่อนุมัติเข้าแกลเลอรี่หลักแล้วจะไม่ถูกลบ`,
      confirmLabel: "ยืนยันลบลิงก์",
      cancelLabel: "ยกเลิก",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/v1/admin/submissions/links/${link.id}`, { method: "DELETE" });
      pushToast({ title: "ลบลิงก์เรียบร้อยแล้ว", tone: "success" });
      if (filterLinkId === link.id) setFilterLinkId("");
      await Promise.all([loadCoreData(), loadQueue()]);
    } catch (err) {
      pushToast({
        title: "ลบลิงก์ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    }
  };

  const openEditLink = (link: ExternalUploadLink) => {
    setEditingLink(link);
    setEditTitle(link.title);
    setEditDesc(link.description || "");
    setEditRequireLogin(link.require_login);
    setEditMaxPhotos(link.max_photos ? String(link.max_photos) : "");
    setEditMaxPerUploader(link.max_per_uploader ? String(link.max_per_uploader) : "");
    setEditStartsAt(toLocalDatetimeInput(link.starts_at));
    setEditExpiresAt(toLocalDatetimeInput(link.expires_at));
    setEditNsfwMode(link.ai_nsfw_mode);
  };

  const handleSaveEditLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLink) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/v1/admin/submissions/links/${editingLink.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc.trim(),
          require_login: editRequireLogin,
          max_photos: editMaxPhotos.trim() ? Number(editMaxPhotos) : null,
          clear_max_photos: !editMaxPhotos.trim(),
          max_per_uploader: editMaxPerUploader.trim() ? Number(editMaxPerUploader) : null,
          clear_max_per_uploader: !editMaxPerUploader.trim(),
          starts_at: editStartsAt ? new Date(editStartsAt).toISOString() : "",
          expires_at: editExpiresAt ? new Date(editExpiresAt).toISOString() : "",
          ai_nsfw_mode: editNsfwMode,
        }),
      });
      pushToast({ title: "บันทึกการแก้ไขลิงก์แล้ว", tone: "success" });
      setEditingLink(null);
      await loadCoreData();
    } catch (err) {
      pushToast({
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const copyShareUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      pushToast({ title: "คัดลอกลิงก์แล้ว", description: url, tone: "success" });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกลิงก์ได้", tone: "error" });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApprove = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (!approveEventId) {
      pushToast({ title: "กรุณาเลือกอีเวนต์ปลายทางก่อนอนุมัติ", tone: "error" });
      return;
    }
    if (!approveAutoCat && !approveAlbumId) {
      pushToast({ title: "กรุณาเลือกอัลบั้มปลายทาง หรือเปิดโหมดให้ AI จัดหมวดอัตโนมัติ", tone: "error" });
      return;
    }
    setModerating(true);
    try {
      const res = await apiFetch<ApproveSubmissionsResult>("/api/v1/admin/submissions/approve", {
        method: "POST",
        body: JSON.stringify({
          submission_ids: ids,
          event_id: approveEventId,
          album_id: approveAutoCat ? null : approveAlbumId,
          auto_categorize: approveAutoCat,
          credit_mode: approveCreditMode,
          photographer_id: approveCreditMode === "staff" && approvePhotographerId ? approvePhotographerId : null,
        }),
      });
      const r = res.data;
      pushToast({
        title: `อนุมัติเข้าคลังหลักแล้ว ${r.approved_count} รูป`,
        description:
          r.failed_count > 0
            ? `ไม่สำเร็จ ${r.failed_count} รูป: ${r.errors?.[0] ?? ""}`
            : approveAutoCat
              ? "ระบบส่งเข้าคิวประมวลผลและแยกอัลบั้มตามหมวดหมู่ AI เรียบร้อยแล้ว"
              : "ระบบส่งเข้าคิวประมวลผลไปยังอีเวนต์และอัลบั้มที่เลือกเรียบร้อยแล้ว",
        tone: r.failed_count > 0 ? "info" : "success",
      });
      setInspectItem(null);
      await Promise.all([loadCoreData(), loadQueue()]);
    } catch (err) {
      pushToast({
        title: "อนุมัติรูปภาพไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setModerating(false);
    }
  };

  const confirmReject = async () => {
    if (!rejectTargetIds || rejectTargetIds.length === 0) return;
    setModerating(true);
    try {
      const res = await apiFetch<{ rejected_count: number }>("/api/v1/admin/submissions/reject", {
        method: "POST",
        body: JSON.stringify({
          submission_ids: rejectTargetIds,
          reason: rejectReason.trim(),
        }),
      });
      pushToast({
        title: `คัดทิ้งและลบไฟล์แล้ว ${res.data.rejected_count} รูป`,
        tone: "success",
      });
      setRejectTargetIds(null);
      setRejectReason("");
      setInspectItem(null);
      await Promise.all([loadCoreData(), loadQueue()]);
    } catch (err) {
      pushToast({
        title: "คัดทิ้งรูปภาพไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setModerating(false);
    }
  };

  const handleRescan = async (id: string) => {
    setRescanningId(id);
    try {
      const res = await apiFetch<ExternalSubmission>(`/api/v1/admin/submissions/${id}/rescan`, {
        method: "POST",
      });
      setSubmissions((prev) => prev.map((s) => (s.id === id ? res.data : s)));
      if (inspectItem?.id === id) setInspectItem(res.data);
      pushToast({ title: "สแกน AI ใหม่เรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      pushToast({
        title: "สแกน AI ไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setRescanningId(null);
    }
  };

  const approveAlbums = eventAlbumsMap[approveEventId] ?? [];
  const defaultAlbums = eventAlbumsMap[newDefaultEventId] ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            ลิงก์รับรูปภาพภายนอก & คลังตรวจสอบโดยสภา
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            สร้างลิงก์หรือ QR Code ให้บุคคลภายนอกส่งรูปเข้ามาพักไว้ในคลังกักกัน พร้อมระบบ AI ตรวจจับภาพโป๊เปลือยและจัดหมวดหมู่ก่อนอนุมัติเข้าแกลเลอรี่หลัก
          </p>
        </div>
        <button
          type="button"
          onClick={() => void Promise.all([loadCoreData(), loadQueue()])}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", queueLoading && "animate-spin")} />
          <span>รีเฟรชข้อมูล</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">ลิงก์ที่เปิดรับอยู่</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {stats?.active_links ?? 0}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
              / {stats?.total_links ?? 0}
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">รอสภาตรวจสอบ</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--accent-purple)]">
            {stats?.pending_count ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
          <p className="text-[11px] text-rose-300">AI กักกัน / เตือน NSFW</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-rose-400">
            {stats?.flagged_pending_count ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <p className="text-[11px] text-[var(--text-muted)]">อนุมัติเข้าคลังหลักแล้ว</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-400">
            {stats?.approved_count ?? 0}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 sm:col-span-1">
          <p className="text-[11px] text-[var(--text-muted)]">คัดทิ้งแล้ว</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-secondary)]">
            {stats?.rejected_count ?? 0}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-1">
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors",
            tab === "queue"
              ? "bg-[var(--accent-purple)] text-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>คลังตรวจสอบรูปภาพ</span>
          {(stats?.pending_count ?? 0) > 0 && (
            <span className="tabular-nums rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
              {stats?.pending_count}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("links")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors",
            tab === "links"
              ? "bg-[var(--accent-purple)] text-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <Link2 className="h-4 w-4" />
          <span>จัดการลิงก์ & สร้าง QR Code</span>
          <span className="tabular-nums rounded-full bg-black/20 px-1.5 py-0.5 text-[10px]">
            {links.length}
          </span>
        </button>
      </div>

      {/* TAB 1: MODERATION QUEUE */}
      {tab === "queue" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Filter className="h-3.5 w-3.5" />
              <span>ตัวกรอง:</span>
            </div>

            <select
              value={filterLinkId}
              onChange={(e) => setFilterLinkId(e.target.value)}
              className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="">ทุกลิงก์รับรูป</option>
              {links.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} (รอตรวจ {l.pending_count})
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
              className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="pending">สถานะ: รอตรวจสอบ</option>
              <option value="approved">สถานะ: อนุมัติแล้ว</option>
              <option value="rejected">สถานะ: คัดทิ้งแล้ว</option>
              <option value="all">สถานะ: ทั้งหมด</option>
            </select>

            <select
              value={filterNsfw}
              onChange={(e) => setFilterNsfw(e.target.value as typeof filterNsfw)}
              className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="all">AI กรองภาพ: ทั้งหมด</option>
              <option value="flagged">AI เตือน / โป๊เปลือย</option>
              <option value="nsfw">เฉพาะเสี่ยงสูง (NSFW)</option>
              <option value="warning">เฉพาะควรตรวจสอบ (Warning)</option>
              <option value="safe">เฉพาะผ่านปกติ (Safe)</option>
              <option value="manual_review">รอตรวจด้วยสายตา</option>
            </select>

            {pendingItemsInView.length > 0 && (
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      new Set(pendingItemsInView.filter((s) => s.nsfw_status === "safe").map((s) => s.id))
                    )
                  }
                  className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                >
                  เลือกเฉพาะภาพปกติ (Safe)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set(pendingItemsInView.map((s) => s.id)))}
                  className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:opacity-85"
                >
                  เลือกทั้งหมด ({pendingItemsInView.length})
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    ล้างการเลือก
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Approval Destination Bar (shown when pending items exist) */}
          {pendingItemsInView.length > 0 && (
            <div className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--accent-purple)]" />
                  <h2 className="text-xs font-bold text-[var(--text-primary)]">
                    ตั้งค่าปลายทางเมื่อกดอนุมัติเข้าแกลเลอรี่หลัก
                  </h2>
                </div>
                <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  เลือกอยู่ {selectedPendingItems.length} จาก {pendingItemsInView.length} รูป
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {/* 1. Target Event */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    1. อีเวนต์ปลายทาง
                  </label>
                  <select
                    value={approveEventId}
                    onChange={(e) => {
                      setApproveEventId(e.target.value);
                      setApproveAlbumId("");
                    }}
                    className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                  >
                    <option value="">-- เลือกอีเวนต์ --</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Album / AI Auto-Categorize */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    2. การจัดอัลบั้มและหมวดหมู่
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setApproveAutoCat(true)}
                      className={cn(
                        "flex-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors",
                        approveAutoCat
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple)]/15 text-[var(--accent-purple)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                      )}
                    >
                      ให้ AI แยกอัลบั้มอัตโนมัติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setApproveAutoCat(false)}
                      className={cn(
                        "flex-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors",
                        !approveAutoCat
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple)]/15 text-[var(--accent-purple)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                      )}
                    >
                      เลือกอัลบั้มเอง
                    </button>
                  </div>
                  {!approveAutoCat && (
                    <select
                      value={approveAlbumId}
                      onChange={(e) => setApproveAlbumId(e.target.value)}
                      className="mt-2 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">-- เลือกอัลบั้มในอีเวนต์ --</option>
                      {approveAlbums.map((al) => (
                        <option key={al.id} value={al.id}>
                          {al.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* 3. Credit Attribution */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    3. การแสดงเครดิตภาพ
                  </label>
                  <select
                    value={approveCreditMode}
                    onChange={(e) => setApproveCreditMode(e.target.value as "external" | "staff")}
                    className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                  >
                    <option value="external">แสดงเครดิตผู้ส่งภายนอก (ชื่อ/IG ตามที่ผู้ส่งยินยอม)</option>
                    <option value="staff">ระบุเครดิตช่างภาพในระบบแทน</option>
                  </select>
                  {approveCreditMode === "staff" && (
                    <select
                      value={approvePhotographerId}
                      onChange={(e) => setApprovePhotographerId(e.target.value)}
                      className="mt-2 h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">ใช้ชื่อแอดมินผู้อนุมัติ ({user.display_name})</option>
                      {photographers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name} {p.instagram_handle ? `(${p.instagram_handle})` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {approveAutoCat && aiCategorySummary.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">AI จะแยกอัลบั้มให้อัตโนมัติ:</span>
                  {aiCategorySummary.map(([cat, cnt]) => (
                    <span
                      key={cat}
                      className="rounded-full bg-[var(--accent-purple)]/15 px-2 py-0.5 font-medium text-[var(--accent-purple)]"
                    >
                      {cat} ({cnt})
                    </span>
                  ))}
                </div>
              )}

              {selectedPendingItems.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--hairline)] pt-3">
                  <button
                    type="button"
                    disabled={moderating}
                    onClick={() => void handleApprove(selectedPendingItems.map((s) => s.id))}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {moderating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>อนุมัติเข้าคลังหลัก ({selectedPendingItems.length} รูป)</span>
                  </button>
                  <button
                    type="button"
                    disabled={moderating}
                    onClick={() => setRejectTargetIds(selectedPendingItems.map((s) => s.id))}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-600/90 px-4 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>คัดทิ้ง ({selectedPendingItems.length} รูป)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Queue Grid */}
          {loading || queueLoading ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-purple)]" />
            </div>
          ) : submissions.length === 0 ? (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-12 text-center">
              <ImageIcon className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                ไม่มีรูปภาพในตัวกรองนี้
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                เมื่อบุคคลภายนอกส่งรูปภาพผ่านลิงก์ที่สร้างไว้ รูปภาพจะถูกพักและสแกน AI ที่หน้านี้ก่อนเผยแพร่
              </p>
              {links.length === 0 && (
                <button
                  type="button"
                  onClick={() => setTab("links")}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>สร้างลิงก์รับรูปแรก</span>
                </button>
              )}
            </div>
          ) : (
            <div>
              <p className="mb-2 text-[11px] text-[var(--text-muted)]">
                แสดง {submissions.length} จาก {submissionsTotal} รายการ
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {submissions.map((item) => {
                  const badge = nsfwBadgeMeta(item.nsfw_status, item.nsfw_score);
                  const isBlurred = badge.blurDefault && !revealedIds.has(item.id);
                  const isSelected = selectedIds.has(item.id);
                  const isPending = item.status === "pending";

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "flex flex-col overflow-hidden rounded-2xl border bg-[var(--surface)] transition-all",
                        isSelected
                          ? "border-[var(--accent-purple)] ring-2 ring-[var(--accent-purple)]/40"
                          : item.nsfw_status === "nsfw"
                            ? "border-rose-500/45"
                            : "border-[var(--hairline)]"
                      )}
                    >
                      {/* Thumbnail area */}
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/50">
                        {isPending ? (
                          <img
                            src={item.preview_url}
                            alt={item.original_filename}
                            loading="lazy"
                            onClick={() => !isBlurred && setInspectItem(item)}
                            className={cn(
                              "h-full w-full object-cover transition-all duration-300",
                              isBlurred ? "scale-110 blur-2xl brightness-50" : "cursor-pointer hover:scale-[1.02]"
                            )}
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center">
                            {item.status === "approved" ? (
                              <>
                                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                                <p className="text-xs font-semibold text-emerald-300">
                                  อนุมัติเข้าแกลเลอรี่หลักแล้ว
                                </p>
                                {item.promoted_short_code && (
                                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                    #{item.promoted_short_code}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <XCircle className="h-8 w-8 text-rose-400" />
                                <p className="text-xs font-semibold text-rose-300">คัดทิ้งและลบไฟล์แล้ว</p>
                                {item.reject_reason && (
                                  <p className="line-clamp-2 text-[11px] text-[var(--text-muted)]">
                                    {item.reject_reason}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* Selection Checkbox */}
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(item.id)}
                            aria-label="เลือกรูปนี้"
                            className={cn(
                              "absolute top-2.5 left-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border transition-colors",
                              isSelected
                                ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                                : "border-white/70 bg-black/55 text-white hover:bg-black/80"
                            )}
                          >
                            {isSelected && <Check className="h-4 w-4" />}
                          </button>
                        )}

                        {/* NSFW Warning Blur Shield */}
                        {isPending && isBlurred && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-4 text-center">
                            <AlertTriangle className="h-7 w-7 text-rose-400" />
                            <p className="mt-1.5 text-xs font-bold text-white">
                              {item.nsfw_status === "nsfw"
                                ? "AI กักกันภาพเสี่ยงสูง (NSFW)"
                                : "AI เตือนให้ตรวจสอบเป็นพิเศษ"}
                            </p>
                            <p className="mt-0.5 text-[10px] text-white/75">
                              {item.nsfw_labels?.[0] ?? "ภาพถูกเบลอเพื่อความปลอดภัย"}
                            </p>
                            <button
                              type="button"
                              onClick={() => toggleReveal(item.id)}
                              className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-white/25"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>เปิดดูภาพชั่วคราว</span>
                            </button>
                          </div>
                        )}

                        {isPending && badge.blurDefault && !isBlurred && (
                          <button
                            type="button"
                            onClick={() => toggleReveal(item.id)}
                            className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-medium text-white hover:bg-black/90"
                          >
                            <EyeOff className="h-3 w-3" />
                            <span>ซ่อนเบลออีกครั้ง</span>
                          </button>
                        )}

                        {/* AI NSFW Status Pill */}
                        <span
                          className={cn(
                            "absolute top-2.5 right-2.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md",
                            badge.cls
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {/* Card Details */}
                      <div className="flex flex-1 flex-col gap-2 p-3.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {item.contributor_name || "ผู้ส่งภาพภายนอก"}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {item.contributor_instagram && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-rose)]">
                                <InstagramIcon className="h-2.5 w-2.5" />
                                <span>{item.contributor_instagram}</span>
                              </span>
                            )}
                            {item.show_credit_public ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                <UserCheck className="h-2.5 w-2.5" />
                                <span>ยินยอมเปิดเผยเครดิต</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-500/15 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                                <UserX className="h-2.5 w-2.5" />
                                <span>ไม่ประสงค์ออกนาม</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {item.ai_suggested_category && (
                          <div className="flex items-center gap-1 text-[11px] text-[var(--accent-purple)]">
                            <Sparkles className="h-3 w-3 shrink-0" />
                            <span className="truncate font-medium">AI: {item.ai_suggested_category}</span>
                          </div>
                        )}

                        {item.note && (
                          <p className="line-clamp-2 rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                            {item.note}
                          </p>
                        )}

                        <div className="mt-auto space-y-1 pt-1 text-[10px] text-[var(--text-muted)]">
                          <p className="truncate">ลิงก์: {item.link_title || item.link_slug}</p>
                          <p className="tabular-nums">
                            {formatBytes(item.file_size)}
                            {item.width > 0 ? ` • ${item.width}×${item.height}` : ""} • {formatThaiDateTime(item.created_at)}
                          </p>
                        </div>

                        {/* Quick Card Actions */}
                        {isPending && (
                          <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-[var(--hairline)] pt-2.5">
                            <button
                              type="button"
                              disabled={moderating}
                              onClick={() => void handleApprove([item.id])}
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-600/90 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>อนุมัติ</span>
                            </button>
                            <button
                              type="button"
                              disabled={moderating}
                              onClick={() => setRejectTargetIds([item.id])}
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-rose-600/85 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>คัดทิ้ง</span>
                            </button>
                            <button
                              type="button"
                              disabled={rescanningId === item.id}
                              onClick={() => void handleRescan(item.id)}
                              title="สแกน AI NSFW และหมวดหมู่ซ้ำ"
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[var(--surface-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                            >
                              <RefreshCw className={cn("h-3 w-3", rescanningId === item.id && "animate-spin")} />
                              <span>สแกน AI</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MANAGE EXTERNAL UPLOAD LINKS */}
      {tab === "links" && (
        <div className="space-y-6">
          {/* Create Link Card */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-[var(--accent-purple)]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  สร้างลิงก์รับรูปภาพสำหรับผู้ใช้งานภายนอก
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {createOpen ? "ซ่อนฟอร์ม" : "แสดงฟอร์ม"}
              </button>
            </div>

            {createOpen && (
              <form onSubmit={handleCreateLink} className="mt-4 space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      ชื่อลิงก์ / ชื่อกิจกรรมที่รับรูป *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="เช่น ส่งภาพบรรยากาศกีฬาสี 2569 จากนักเรียนและผู้ปกครอง"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-[var(--text-primary)]">
                        รหัสลิงก์ (ไม่บังคับ — เว้นว่างเพื่อสุ่มโทเค็น 16 ตัว)
                      </label>
                      <button
                        type="button"
                        disabled={suggestingSlug}
                        onClick={() => void handleSuggestSlug()}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple)] hover:bg-[var(--accent-purple)]/25 disabled:opacity-50"
                      >
                        {suggestingSlug ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                        <span>AI ช่วยคิดชื่ออังกฤษ</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={64}
                      value={newSlug}
                      onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                      placeholder="เว้นว่าง = สุ่มโทเค็น 16 ตัวอัตโนมัติ (หรือพิมพ์เช่น sports-day-69)"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 font-mono text-xs text-[var(--text-primary)]"
                    />
                    <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                      URL: https://{publicHost}/submit/{newSlug || "<สุ่มโทเค็น-16-ตัวอัตโนมัติ>"}
                    </p>
                    {slugSuggestions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {slugSuggestions.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setNewSlug(s)}
                            className="rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent-purple)] hover:text-[var(--text-primary)]"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                    คำอธิบาย / คำแนะนำสำหรับผู้ส่งรูป (ไม่บังคับ)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="เช่น สามารถส่งภาพถ่ายกิจกรรมได้ไม่จำกัด ภาพจะผ่านการตรวจสอบจากคณะกรรมการสภานักเรียนก่อนเผยแพร่"
                    className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      จำกัดจำนวนรูปรวม (เว้นว่าง = ไม่จำกัด)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={newMaxPhotos}
                      onChange={(e) => setNewMaxPhotos(e.target.value)}
                      placeholder="ไม่จำกัด"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      จำกัดรูปต่อ 1 ผู้ส่ง (เว้นว่าง = ไม่จำกัด)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={newMaxPerUploader}
                      onChange={(e) => setNewMaxPerUploader(e.target.value)}
                      placeholder="ไม่จำกัด"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      เวลาเริ่มเปิดรับ (เว้นว่าง = เปิดทันที)
                    </label>
                    <input
                      type="datetime-local"
                      value={newStartsAt}
                      onChange={(e) => setNewStartsAt(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      เวลาปิดรับรูป (เว้นว่าง = เปิดตลอด)
                    </label>
                    <input
                      type="datetime-local"
                      value={newExpiresAt}
                      onChange={(e) => setNewExpiresAt(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      สิทธิ์การเข้าอัปโหลด
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewRequireLogin(false)}
                        className={cn(
                          "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold",
                          !newRequireLogin
                            ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                            : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                        )}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>สาธารณะ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewRequireLogin(true)}
                        className={cn(
                          "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold",
                          newRequireLogin
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                            : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>ต้องล็อกอิน</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      การจัดการเมื่อ AI พบภาพโป๊เปลือย (NSFW)
                    </label>
                    <select
                      value={newNsfwMode}
                      onChange={(e) => setNewNsfwMode(e.target.value as "quarantine" | "auto_reject")}
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    >
                      <option value="quarantine">กักไว้เบลอในคลังตรวจสอบก่อน (แนะนำ)</option>
                      <option value="auto_reject">ปฏิเสธอัตโนมัติทันทีตอนอัปโหลด</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                      อีเวนต์ / อัลบั้มปลายทางเริ่มต้น (ไม่บังคับ)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={newDefaultEventId}
                        onChange={(e) => {
                          setNewDefaultEventId(e.target.value);
                          setNewDefaultAlbumId("");
                        }}
                        className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="">ไม่ระบุอีเวนต์</option>
                        {events.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newDefaultAlbumId}
                        disabled={!newDefaultEventId}
                        onChange={(e) => setNewDefaultAlbumId(e.target.value)}
                        className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <option value="">ให้ AI / เลือกภายหลัง</option>
                        {defaultAlbums.map((al) => (
                          <option key={al.id} value={al.id}>
                            {al.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={creatingLink}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50 sm:w-auto"
                  >
                    {creatingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    <span>สร้างลิงก์รับรูป & สร้าง QR Code</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Existing Links List */}
          <div className="space-y-3">
            {links.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
                ยังไม่มีลิงก์รับรูปภายนอก กดสร้างลิงก์ด้านบนเพื่อเริ่มต้น
              </div>
            ) : (
              links.map((link) => (
                <div
                  key={link.id}
                  className={cn(
                    "rounded-2xl border bg-[var(--surface)] p-4 transition-colors",
                    link.is_active ? "border-[var(--hairline)]" : "border-[var(--hairline)] opacity-70"
                  )}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">{link.title}</h3>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            link.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-zinc-500/20 text-zinc-400"
                          )}
                        >
                          {link.is_active ? "เปิดรับอยู่" : "ปิดรับแล้ว"}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {link.require_login ? <Lock className="h-2.5 w-2.5 text-amber-400" /> : <Globe className="h-2.5 w-2.5 text-emerald-400" />}
                          {link.require_login ? "เฉพาะล็อกอิน" : "สาธารณะ"}
                        </span>
                        {link.is_random_token && (
                          <span className="rounded-full bg-[var(--accent-purple)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--accent-purple)]">
                            โทเค็นสุ่ม 16 ตัว
                          </span>
                        )}
                      </div>

                      <p className="mt-1 break-all font-mono text-xs text-[var(--accent-purple)]">
                        {link.share_url}
                      </p>

                      {link.description && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">{link.description}</p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                        <span className="tabular-nums">
                          ส่งเข้ามาแล้ว <strong className="text-[var(--text-primary)]">{link.uploaded_count}</strong>
                          {link.max_photos ? ` / ${link.max_photos} รูป` : " รูป (ไม่จำกัด)"}
                        </span>
                        {link.max_per_uploader && (
                          <span className="tabular-nums">จำกัด {link.max_per_uploader} รูป/คน</span>
                        )}
                        <span className="tabular-nums text-[var(--accent-purple)]">
                          รอตรวจ {link.pending_count}
                        </span>
                        {link.flagged_count > 0 && (
                          <span className="tabular-nums font-semibold text-rose-400">
                            AI เตือน {link.flagged_count}
                          </span>
                        )}
                        <span className="tabular-nums text-emerald-400">อนุมัติ {link.approved_count}</span>
                        {link.expires_at && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            ปิดรับ {formatThaiDateTime(link.expires_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--hairline)] pt-3 lg:shrink-0 lg:border-t-0 lg:pt-0">
                      <button
                        type="button"
                        onClick={() => void copyShareUrl(link.share_url)}
                        className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:opacity-85"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>คัดลอก</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrModalLink(link)}
                        className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--accent-purple)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>QR Code</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFilterLinkId(link.id);
                          setFilterStatus("pending");
                          setTab("queue");
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--hairline)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                      >
                        <span>ดูคลังตรวจ ({link.pending_count})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditLink(link)}
                        className="inline-flex h-8 items-center rounded-xl border border-[var(--hairline)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleLinkActive(link)}
                        title={link.is_active ? "ปิดรับชั่วคราว" : "เปิดรับอีกครั้ง"}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLink(link)}
                        title="ลบลิงก์นี้"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      <UploadLinkQrModal link={qrModalLink} onClose={() => setQrModalLink(null)} />

      {/* Full Image Inspection Modal */}
      {inspectItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setInspectItem(null)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] md:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex flex-1 items-center justify-center bg-black p-4">
              <img
                src={inspectItem.original_url}
                alt={inspectItem.original_filename}
                className="max-h-[65dvh] max-w-full rounded-xl object-contain"
              />
            </div>
            <div className="flex w-full flex-col justify-between gap-4 overflow-y-auto p-5 md:w-80">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">รายละเอียดภาพรอตรวจสอบ</h3>
                  <button
                    type="button"
                    onClick={() => setInspectItem(null)}
                    className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">{inspectItem.contributor_name}</p>
                  {inspectItem.contributor_instagram && (
                    <p className="mt-0.5 text-[var(--accent-rose)]">IG: {inspectItem.contributor_instagram}</p>
                  )}
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    การเปิดเผยเครดิต:{" "}
                    <strong>
                      {inspectItem.show_credit_public
                        ? "ยินยอมเปิดเผยชื่อและ IG สาธารณะ"
                        : "ไม่ประสงค์ออกนาม (แสดงเฉพาะผู้ส่งภาพภายนอก)"}
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--hairline)] p-3 text-xs">
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">ผลการสแกน AI เบื้องต้น</p>
                  <p className="mt-1 font-semibold text-[var(--text-primary)]">
                    {nsfwBadgeMeta(inspectItem.nsfw_status, inspectItem.nsfw_score).label}
                  </p>
                  {inspectItem.nsfw_labels?.length > 0 && (
                    <p className="mt-1 text-[11px] text-rose-300">{inspectItem.nsfw_labels.join(" • ")}</p>
                  )}
                  {inspectItem.ai_suggested_category && (
                    <p className="mt-2 text-[11px] text-[var(--accent-purple)]">
                      หมวดหมู่แนะนำ: {inspectItem.ai_suggested_category}
                    </p>
                  )}
                  {inspectItem.ai_tags?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {inspectItem.ai_tags.map((t) => (
                        <span
                          key={t.tag}
                          className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                        >
                          {t.tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {inspectItem.note && (
                  <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs">
                    <p className="text-[10px] text-[var(--text-muted)]">หมายเหตุจากผู้ส่ง</p>
                    <p className="mt-0.5 text-[var(--text-primary)]">{inspectItem.note}</p>
                  </div>
                )}
              </div>

              {inspectItem.status === "pending" && (
                <div className="space-y-2 border-t border-[var(--hairline)] pt-3">
                  <button
                    type="button"
                    disabled={moderating}
                    onClick={() => void handleApprove([inspectItem.id])}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>อนุมัติรูปนี้เข้าคลังหลัก</span>
                  </button>
                  <button
                    type="button"
                    disabled={moderating}
                    onClick={() => setRejectTargetIds([inspectItem.id])}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600/90 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>คัดทิ้งและลบไฟล์</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTargetIds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setRejectTargetIds(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              ยืนยันคัดทิ้งรูปภาพ ({rejectTargetIds.length} รูป)
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              ไฟล์ต้นฉบับและภาพตัวอย่างในคลังตรวจสอบจะถูกลบออกจากเซิร์ฟเวอร์อย่างถาวรทันที
            </p>
            <input
              type="text"
              maxLength={300}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="เหตุผลในการคัดทิ้ง (ไม่บังคับ เช่น ภาพเบลอ / เนื้อหาไม่เหมาะสม)"
              className="mt-3 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetIds(null)}
                className="h-9 rounded-xl bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={moderating}
                onClick={() => void confirmReject()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {moderating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>ยืนยันคัดทิ้ง</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Link Modal */}
      {editingLink && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setEditingLink(null)}
        >
          <form
            onSubmit={handleSaveEditLink}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-3.5 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                แก้ไขลิงก์ (/submit/{editingLink.slug})
              </h3>
              <button type="button" onClick={() => setEditingLink(null)} className="p-1 text-[var(--text-secondary)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">ชื่อลิงก์</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">คำอธิบาย</label>
              <textarea
                rows={2}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  จำกัดรูปรวม (เว้นว่าง = ไม่จำกัด)
                </label>
                <input
                  type="number"
                  min={1}
                  value={editMaxPhotos}
                  onChange={(e) => setEditMaxPhotos(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  จำกัดต่อผู้ส่ง (เว้นว่าง = ไม่จำกัด)
                </label>
                <input
                  type="number"
                  min={1}
                  value={editMaxPerUploader}
                  onChange={(e) => setEditMaxPerUploader(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">เวลาเริ่มเปิดรับ</label>
                <input
                  type="datetime-local"
                  value={editStartsAt}
                  onChange={(e) => setEditStartsAt(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">เวลาปิดรับรูป</label>
                <input
                  type="datetime-local"
                  value={editExpiresAt}
                  onChange={(e) => setEditExpiresAt(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={editRequireLogin}
                  onChange={(e) => setEditRequireLogin(e.target.checked)}
                />
                <span>บังคับล็อกอินบัญชีโรงเรียน</span>
              </label>
              <select
                value={editNsfwMode}
                onChange={(e) => setEditNsfwMode(e.target.value as "quarantine" | "auto_reject")}
                className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="quarantine">AI กักไว้เบลอให้สภาตรวจ</option>
                <option value="auto_reject">AI ปฏิเสธทันทีตอนอัปโหลด</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="h-9 rounded-xl bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
              >
                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>บันทึกการเปลี่ยนแปลง</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
