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

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bug,
  CheckCircle2,
  Clock,
  Copy,
  Film,
  ImagePlus,
  KeyRound,
  LogIn,
  Radar,
  Search,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { PublicFooter } from "@/components/layout/software-info";
import { apiFetch, ApiError, readCSRFCookie } from "@/lib/api-client";
import { validateReasonFast } from "@/lib/content-filter";
import type { IssueReport, IssueReportStatus, IssueReportTrackingView } from "@/types/api";
import { cn } from "@/lib/utils";

const TRACK_STATUS_META: Record<
  IssueReportStatus,
  { label: string; desc: string; badgeClass: string }
> = {
  open: {
    label: "รอดำเนินการ",
    desc: "ระบบได้รับรายงานแล้ว กำลังรอทีมผู้ดูแลตรวจสอบ",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
  investigating: {
    label: "กำลังตรวจสอบและแก้ไข",
    desc: "ทีมผู้ดูแลระบบ กำลังตรวจสอบสาเหตุและดำเนินการแก้ไข",
    badgeClass: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  },
  resolved: {
    label: "แก้ไขเรียบร้อยแล้ว",
    desc: "ทีมงานได้ดำเนินการแก้ไขปัญหาเรียบร้อยแล้ว",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  dismissed: {
    label: "ปิดเรื่อง",
    desc: "ปิดเรื่องรายงานนี้เรียบร้อยแล้ว",
    badgeClass: "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--hairline)]",
  },
};

const CATEGORIES = [
  { id: "bug", label: "บัคหน้าเว็บ / ปุ่มกดไม่ติด" },
  { id: "loading", label: "รูปโหลดไม่ขึ้น / เว็บช้า" },
  { id: "download", label: "ดาวน์โหลดรูป / ZIP ไม่ได้" },
  { id: "ai_face", label: "ระบบ AI ค้นหารูปตัวเอง" },
  { id: "auth", label: "การเข้าสู่ระบบ / บัญชี" },
  { id: "ui_ux", label: "หน้าตาเว็บ / การแสดงผลมือถือ" },
  { id: "other", label: "ปัญหาหรือข้อเสนอแนะอื่น ๆ" },
];

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
const MAX_VIDEO_DURATION_SEC = 420;

function formatDurationSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    const cleanup = () => {
      URL.revokeObjectURL(url);
      el.removeAttribute("src");
      el.load();
    };
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      cleanup();
      resolve(dur);
    };
    el.onerror = () => {
      cleanup();
      resolve(0);
    };
    el.src = url;
  });
}

function formatBytes(b: number): string {
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024)} KB`;
  return `${b} B`;
}

function ReportPageContent() {
  const searchParams = useSearchParams();
  const { user, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<"submit" | "track">(
    searchParams.get("tab") === "track" ? "track" : "submit"
  );
  const [urgency, setUrgency] = useState<"normal" | "urgent">(
    searchParams.get("urgent") === "1" ? "urgent" : "normal"
  );
  const [category, setCategory] = useState("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [technicalDetails, setTechnicalDetails] = useState("");
  const [attachmentNote, setAttachmentNote] = useState("");
  const [pageUrl, setPageUrl] = useState("");
  const [guestName, setGuestName] = useState("");

  // Guest / Reporter Ticket Tracking state
  const [trackTicketCode, setTrackTicketCode] = useState("");
  const [trackToken, setTrackToken] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedView, setTrackedView] = useState<IssueReportTrackingView | null>(null);
  const [trackError, setTrackError] = useState<string>("");

  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [uploadProgressText, setUploadProgressText] = useState<string>("");
  const [uploadProgressPct, setUploadProgressPct] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<IssueReport | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sanitizeSameOriginPrefill = (raw: string): string => {
      const trimmed = raw.trim();
      if (!trimmed) return "";
      if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
        return trimmed.slice(0, 500);
      }
      try {
        const u = new URL(trimmed);
        if (
          (u.protocol === "https:" || u.protocol === "http:") &&
          typeof window !== "undefined" &&
          u.origin === window.location.origin
        ) {
          u.hash = "";
          return u.toString().slice(0, 500);
        }
      } catch {
        // ignore invalid URL
      }
      return "";
    };
    const fromParam = searchParams.get("from");
    if (fromParam) {
      const safe = sanitizeSameOriginPrefill(fromParam);
      if (safe) setPageUrl(safe);
    } else if (typeof document !== "undefined" && document.referrer) {
      const safe = sanitizeSameOriginPrefill(document.referrer);
      if (safe) setPageUrl(safe);
    }
    if (searchParams.get("urgent") === "1") {
      setUrgency("urgent");
    }
  }, [searchParams]);

  // Clean up object URLs on unmount / file list changes
  useEffect(() => {
    const urls = images.map((f) => URL.createObjectURL(f));
    setImagePreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [images]);

  useEffect(() => {
    if (!video) {
      setVideoPreview(null);
      return;
    }
    const url = URL.createObjectURL(video);
    setVideoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [video]);

  // Live Layer-1 Frontend Content Validation
  const titleCheck = useMemo(() => {
    if (!title.trim()) return { valid: true };
    return validateReasonFast(title, 4);
  }, [title]);

  const descCheck = useMemo(() => {
    if (!description.trim()) return { valid: true };
    return validateReasonFast(description, 10);
  }, [description]);

  const attNoteCheck = useMemo(() => {
    if (!attachmentNote.trim()) return { valid: true };
    return validateReasonFast(attachmentNote, 4);
  }, [attachmentNote]);

  const guestNameCheck = useMemo(() => {
    if (user || !guestName.trim()) return { valid: true };
    return validateReasonFast(guestName, 2);
  }, [user, guestName]);

  const handleAddImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    if (!user) {
      pushToast({
        title: "กรุณาเข้าสู่ระบบก่อนแนบรูปภาพ",
        description: "การส่งรูปภาพหรือวิดีโอจำเป็นต้องยืนยันตัวตนก่อนใช้งาน",
        tone: "error",
      });
      return;
    }

    const accepted: File[] = [...images];
    for (const f of files) {
      if (accepted.length >= MAX_IMAGES) {
        pushToast({
          title: `แนบรูปได้สูงสุด ${MAX_IMAGES} รูป`,
          description: "ไม่สามารถเพิ่มรูปเกิน 5 รูปต่อ 1 รายงานได้",
          tone: "error",
        });
        break;
      }
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(f.type)) {
        pushToast({
          title: "ชนิดไฟล์ไม่รองรับ",
          description: `${f.name} — รองรับเฉพาะ JPEG, PNG, WebP หรือ GIF`,
          tone: "error",
        });
        continue;
      }
      if (f.size > MAX_IMAGE_BYTES) {
        pushToast({
          title: "ไฟล์รูปภาพใหญ่เกินกำหนด",
          description: `${f.name} มีขนาดเกิน 10 MB`,
          tone: "error",
        });
        continue;
      }
      accepted.push(f);
    }
    setImages(accepted);
  };

  const handleAddVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!user) {
      pushToast({
        title: "กรุณาเข้าสู่ระบบก่อนแนบวิดีโอ",
        description: "การส่งวิดีโอจำเป็นต้องยืนยันตัวตนก่อนใช้งาน",
        tone: "error",
      });
      return;
    }
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      pushToast({
        title: "ชนิดไฟล์วิดีโอไม่รองรับ",
        description: "รองรับเฉพาะไฟล์วิดีโอ MP4, WebM หรือ MOV เท่านั้น",
        tone: "error",
      });
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      pushToast({
        title: "ไฟล์วิดีโอใหญ่เกินกำหนด",
        description: "ไฟล์วิดีโอต้องมีขนาดไม่เกิน 300 MB",
        tone: "error",
      });
      return;
    }
    const dur = await readVideoDuration(file);
    if (dur > MAX_VIDEO_DURATION_SEC) {
      pushToast({
        title: "คลิปวิดีโอยาวเกิน 7 นาที",
        description: `วิดีโอนี้ยาว ${formatDurationSec(dur)} (กำหนดสูงสุด 7:00 นาที) กรุณาตัดคลิปให้สั้นลงแล้วลองใหม่`,
        tone: "error",
      });
      return;
    }
    setVideoDurationSec(dur);
    setVideo(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const tRes = validateReasonFast(title, 4);
    if (!tRes.valid) {
      pushToast({
        title: "หัวข้อปัญหาไม่ผ่านการตรวจสอบ",
        description: tRes.error || "กรุณาระบุหัวข้อปัญหาอย่างน้อย 4 ตัวอักษร",
        tone: "error",
      });
      return;
    }

    const dRes = validateReasonFast(description, 10);
    if (!dRes.valid) {
      pushToast({
        title: "รายละเอียดปัญหาไม่ผ่านการตรวจสอบ",
        description: dRes.error || "กรุณาอธิบายปัญหาอย่างน้อย 10 ตัวอักษร",
        tone: "error",
      });
      return;
    }

    if (attachmentNote.trim()) {
      const aRes = validateReasonFast(attachmentNote, 4);
      if (!aRes.valid) {
        pushToast({
          title: "คำอธิบายไฟล์แนบไม่ผ่านการตรวจสอบ",
          description: aRes.error,
          tone: "error",
        });
        return;
      }
    }

    if (!user && guestName.trim()) {
      const gRes = validateReasonFast(guestName, 2);
      if (!gRes.valid) {
        pushToast({
          title: "ชื่อผู้แจ้งไม่ผ่านการตรวจสอบ",
          description: gRes.error,
          tone: "error",
        });
        return;
      }
    }

    const hasMedia = images.length > 0 || video !== null;
    if (hasMedia && !user) {
      pushToast({
        title: "กรุณาเข้าสู่ระบบก่อนส่งไฟล์แนบ",
        description: "หากต้องการส่งรูปภาพหรือวิดีโอ กรุณาเข้าสู่ระบบด้วยบัญชีก่อน",
        tone: "error",
      });
      return;
    }

    setSubmitting(true);
    setUploadProgressPct(0);
    setUploadProgressText("");
    try {
      let videoSessionId = "";
      if (video) {
        // Chunked video upload (16 MB per chunk -> supports up to 300 MB / 7 min through Cloudflare)
        setUploadProgressText("กำลังเตรียมเซสชันอัปโหลดวิดีโอ...");
        const initRes = await apiFetch<{
          session_id: string;
          chunk_size: number;
          total_chunks: number;
        }>("/api/v1/reports/video/init", {
          method: "POST",
          body: JSON.stringify({
            filename: video.name,
            mime_type: video.type || "video/mp4",
            total_size: video.size,
            duration_seconds: videoDurationSec,
          }),
        });
        const { session_id, chunk_size, total_chunks } = initRes.data;
        const csrf = readCSRFCookie();

        for (let idx = 0; idx < total_chunks; idx++) {
          const start = idx * chunk_size;
          const end = Math.min(video.size, start + chunk_size);
          const slice = video.slice(start, end);
          setUploadProgressText(
            `กำลังส่งคลิปวิดีโอเป็นชิ้น (${idx + 1}/${total_chunks}) • ${Math.round(((idx) / total_chunks) * 100)}%`
          );

          let uploaded = false;
          for (let attempt = 0; attempt < 2 && !uploaded; attempt++) {
            const putRes = await fetch(
              `/api/v1/reports/video/${session_id}/chunks/${idx}`,
              {
                method: "PUT",
                credentials: "include",
                headers: {
                  "Content-Type": "application/octet-stream",
                  ...(csrf ? { "X-CSRF-Token": csrf } : {}),
                },
                body: slice,
              }
            );
            if (putRes.ok) {
              uploaded = true;
            } else if (attempt === 1) {
              let errMsg = `อัปโหลดวิดีโอชิ้นที่ ${idx + 1} ไม่สำเร็จ (${putRes.status})`;
              try {
                const j = await putRes.json();
                if (j?.error?.message) errMsg = j.error.message;
              } catch {
                // ignore
              }
              throw new ApiError(putRes.status, "CHUNK_UPLOAD_FAILED", errMsg);
            }
          }
          const pct = Math.round(((idx + 1) / total_chunks) * 92);
          setUploadProgressPct(pct);
          setUploadProgressText(
            `กำลังส่งคลิปวิดีโอเป็นชิ้น (${idx + 1}/${total_chunks}) • ${pct}%`
          );
        }

        setUploadProgressText("กำลังรวมไฟล์และตรวจสอบความถูกต้องของวิดีโอ...");
        setUploadProgressPct(95);
        const compRes = await apiFetch<{ video_session_id: string }>(
          `/api/v1/reports/video/${session_id}/complete`,
          { method: "POST" }
        );
        videoSessionId = compRes.data.video_session_id;
        setUploadProgressPct(98);
      }

      setUploadProgressText("กำลังบันทึกรายงานปัญหา...");
      let res;
      if (images.length > 0) {
        const fd = new FormData();
        fd.append("urgency", urgency);
        fd.append("category", category);
        fd.append("title", title.trim());
        fd.append("description", description.trim());
        if (technicalDetails.trim()) fd.append("technical_details", technicalDetails.trim());
        fd.append("attachment_note", attachmentNote.trim());
        fd.append("page_url", pageUrl.trim());
        if (videoSessionId) fd.append("video_session_id", videoSessionId);
        images.forEach((img) => fd.append("images", img));

        res = await apiFetch<IssueReport>("/api/v1/reports", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await apiFetch<IssueReport>("/api/v1/reports", {
          method: "POST",
          body: JSON.stringify({
            urgency,
            category,
            title: title.trim(),
            description: description.trim(),
            technical_details: technicalDetails.trim(),
            attachment_note: attachmentNote.trim(),
            page_url: pageUrl.trim(),
            guest_name: !user ? guestName.trim() : "",
            video_session_id: videoSessionId,
          }),
        });
      }
      setUploadProgressPct(100);

      setSubmitted(res.data);
      pushToast({
        title:
          urgency === "urgent"
            ? `ส่งรายงานปัญหาด่วนสำเร็จ (${res.data.ticket_code})`
            : `ส่งรายงานปัญหาเรียบร้อยแล้ว (${res.data.ticket_code})`,
        description: "ทีมผู้ดูแลผู้ดูแลระบบ ได้รับเรื่องแล้วและจะเร่งตรวจสอบให้เร็วที่สุด",
        tone: "success",
      });
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "ส่งรายงานปัญหาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
      pushToast({ title: "ส่งรายงานไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setSubmitting(false);
      setUploadProgressText("");
      setUploadProgressPct(0);
    }
  };

  const resetForm = () => {
    setSubmitted(null);
    setTitle("");
    setDescription("");
    setTechnicalDetails("");
    setAttachmentNote("");
    setImages([]);
    setVideo(null);
  };

  const handleCopyCredentials = async (ticket: string, token?: string) => {
    const text = token ? `Ticket: ${ticket}\nรหัสติดตามลับ: ${token}` : ticket;
    try {
      await navigator.clipboard.writeText(text);
      pushToast({
        title: "คัดลอกหมายเลขติดตามแล้ว",
        description: token ? "เก็บทั้งหมายเลข Ticket และรหัสติดตามลับไว้สำหรับตรวจสถานะภายหลัง" : ticket,
        tone: "success",
      });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกอัตโนมัติได้", description: text, tone: "info" });
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trackingLoading) return;
    setTrackError("");
    setTrackedView(null);
    const tc = trackTicketCode.trim();
    const tk = trackToken.trim();
    if (!tc || !tk) {
      setTrackError("กรุณากรอกหมายเลข Ticket และรหัสติดตามลับให้ครบถ้วน");
      return;
    }
    setTrackingLoading(true);
    try {
      const res = await apiFetch<IssueReportTrackingView>("/api/v1/reports/track", {
        method: "POST",
        body: JSON.stringify({ ticket_code: tc, tracking_token: tk }),
      });
      setTrackedView(res.data);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "ไม่พบรายงานที่ตรงกับหมายเลข Ticket และรหัสติดตามนี้";
      setTrackError(msg);
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="min-h-dvh pb-28 md:pb-24">
      {/* Top Bar */}
      <header className="sticky top-[3px] z-40 px-3 pt-2.5 md:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="liquid-glass flex h-13 items-center justify-between gap-3 rounded-full px-3 md:h-14 md:px-4">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>กลับแกลเลอรี่</span>
            </Link>

            <div className="flex min-w-0 items-center gap-2">
              <Bug className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                ศูนย์รายงานปัญหาระบบ
              </span>
            </div>

            <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
          </div>
        </div>
      </header>

      <main className="mx-auto mt-6 max-w-4xl space-y-6 px-4 md:px-6">
        {/* Hero Intro */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                <Radar className="h-3.5 w-3.5" />
                <span>ระบบตรวจจับข้อผิดพลาดอัตโนมัติทำงานตลอด 24 ชม.</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] md:text-2xl">
                รายงานปัญหาการใช้งานและแจ้งบัคเร่งด่วน
              </h1>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
                พบหน้าเว็บค้าง โหลดรูปไม่ได้ ปุ่มกดไม่ติด หรืออยากให้ปรับปรุงส่วนไหน แจ้งทีมผู้ดูแลระบบ
                ได้ทันที ข้อความรายงานทั่วไปส่งได้โดยไม่ต้องเข้าสู่ระบบ และหากเข้าสู่ระบบแล้วสามารถแนบรูปภาพได้สูงสุด{" "}
                <strong className="text-[var(--text-primary)]">5 รูป</strong> พร้อมวิดีโอได้{" "}
                <strong className="text-[var(--text-primary)]">1 คลิป</strong>
              </p>
            </div>

            {user ? (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-emerald-400">เข้าสู่ระบบแล้ว — แนบรูปและวิดีโอได้เต็มรูปแบบ</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {user.display_name} ({user.email})
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => loginWithGoogle("/report")}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
              >
                <LogIn className="h-4 w-4" />
                <span>เข้าสู่ระบบเพื่อแนบรูป/วิดีโอ</span>
              </button>
            )}
          </div>
        </section>

        {/* Mode Switcher: Submit New Report vs Track Existing Ticket */}
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("submit")}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all",
              activeTab === "submit"
                ? "bg-[var(--accent-purple)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            )}
          >
            <Bug className="h-4 w-4" />
            <span>ส่งรายงานปัญหาใหม่</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("track")}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all",
              activeTab === "track"
                ? "bg-[var(--accent-purple)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            )}
          >
            <Search className="h-4 w-4" />
            <span>ติดตามสถานะรายงาน (Track Ticket)</span>
          </button>
        </div>

        {activeTab === "track" ? (
          <section className="space-y-5 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-7">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <KeyRound className="h-4 w-4 text-[var(--accent-purple)]" />
                <span>ตรวจสอบสถานะรายงานด้วย Ticket Code</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                กรอกหมายเลข Ticket และรหัสยืนยันลับที่ได้รับหลังส่งรายงาน (รองรับทั้งผู้ที่ไม่ได้เข้าสู่ระบบและผู้ที่เข้าสู่ระบบ)
              </p>
            </div>

            <form onSubmit={handleTrackSubmit} className="grid grid-cols-1 gap-3.5 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  หมายเลข Ticket
                </label>
                <input
                  type="text"
                  required
                  value={trackTicketCode}
                  onChange={(e) => setTrackTicketCode(e.target.value.toUpperCase())}
                  placeholder="เช่น REP-A1B2C3D4E5F6"
                  className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 font-mono text-xs uppercase text-[var(--text-primary)] placeholder:font-sans placeholder:normal-case placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  รหัสยืนยันลับ (Tracking Token)
                </label>
                <input
                  type="text"
                  required
                  value={trackToken}
                  onChange={(e) => setTrackToken(e.target.value.toUpperCase())}
                  placeholder="เช่น ABCD-EFGH-2345"
                  className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 font-mono text-xs uppercase text-[var(--text-primary)] placeholder:font-sans placeholder:normal-case placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={trackingLoading}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                <span>{trackingLoading ? "กำลังค้นหา..." : "ตรวจสอบสถานะ"}</span>
              </button>
            </form>

            {trackError && (
              <div className="flex items-center gap-2 rounded-2xl border border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)]/50 px-4 py-3 text-xs font-medium text-[var(--accent-rose)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {trackedView && (() => {
              const st = TRACK_STATUS_META[trackedView.status] ?? TRACK_STATUS_META.open;
              return (
                <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums rounded-full bg-[var(--surface)] px-3 py-1 font-mono text-xs font-bold text-[var(--text-primary)] ring-1 ring-[var(--hairline)]">
                        #{trackedView.ticket_code}
                      </span>
                      <span className={cn("rounded-full border px-3 py-1 text-xs font-semibold", st.badgeClass)}>
                        {st.label}
                      </span>
                      {trackedView.urgency === "urgent" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-rose)]">
                          <Zap className="h-3 w-3" />
                          <span>เร่งด่วน</span>
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        อัปเดตล่าสุด:{" "}
                        {new Date(trackedView.updated_at).toLocaleString("th-TH", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {trackedView.title}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{st.desc}</p>
                  </div>

                  {trackedView.admin_note && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs">
                      <p className="font-semibold text-emerald-400">
                        ข้อความตอบกลับจากทีมผู้ดูแลผู้ดูแลระบบ:
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-[var(--text-primary)]">
                        {trackedView.admin_note}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)]">
                    <span>
                      ส่งเมื่อ:{" "}
                      {new Date(trackedView.created_at).toLocaleString("th-TH", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                    {trackedView.attachment_count > 0 && (
                      <span>หลักฐานที่แนบ: {trackedView.attachment_count} ไฟล์</span>
                    )}
                    {trackedView.resolved_at && (
                      <span>
                        ปิดเรื่องเมื่อ:{" "}
                        {new Date(trackedView.resolved_at).toLocaleString("th-TH", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
          </section>
        ) : submitted ? (
          <section className="rounded-3xl border border-emerald-500/30 bg-[var(--surface)] p-6 text-center md:p-10">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
              รับเรื่องรายงานปัญหาเรียบร้อยแล้ว
            </h2>

            <div className="mx-auto mt-4 max-w-md space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/60 p-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]">หมายเลข Ticket:</span>
                <span className="tabular-nums font-mono text-xs font-bold text-[var(--accent-purple-text)]">
                  {submitted.ticket_code}
                </span>
              </div>
              {submitted.tracking_token && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">รหัสยืนยันลับ (แสดงครั้งเดียว):</span>
                  <span className="tabular-nums font-mono text-xs font-bold text-emerald-400">
                    {submitted.tracking_token}
                  </span>
                </div>
              )}
              {submitted.tracking_token && (
                <p className="pt-1 text-[11px] leading-relaxed text-amber-400">
                  กรุณาคัดลอกหรือบันทึก 2 รหัสนี้ไว้ เพื่อใช้ตรวจสอบสถานะการแก้ไขในแท็บ &quot;ติดตามสถานะรายงาน&quot; (รหัสยืนยันลับจะไม่แสดงซ้ำอีกเพื่อความปลอดภัย)
                </p>
              )}
            </div>

            <p className="mx-auto mt-3 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
              {submitted.urgency === "urgent"
                ? "รายงานด่วนของคุณถูกส่งแจ้งเตือนไปยังแอดมินผู้ดูแลระบบ ทั้งในหน้าเว็บและอีเมลทันทีแล้ว"
                : "รายงานของคุณถูกบันทึกลงในระบบหลังบ้านเรียบร้อยแล้ว ทีมผู้ดูแลจะตรวจสอบและแก้ไขให้โดยเร็ว"}
              {submitted.attachments && submitted.attachments.length > 0
                ? ` (แนบหลักฐานทั้งหมด ${submitted.attachments.length} ไฟล์)`
                : ""}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyCredentials(submitted.ticket_code, submitted.tracking_token)}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Copy className="h-4 w-4" />
                <span>คัดลอก Ticket & รหัสติดตาม</span>
              </button>
              {submitted.tracking_token && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackTicketCode(submitted.ticket_code);
                    setTrackToken(submitted.tracking_token || "");
                    setActiveTab("track");
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple-soft)] px-5 text-xs font-semibold text-[var(--accent-purple-text)] hover:opacity-90"
                >
                  <Search className="h-4 w-4" />
                  <span>ไปหน้าติดตามสถานะ</span>
                </button>
              )}
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <Bug className="h-4 w-4" />
                <span>แจ้งปัญหาเรื่องอื่นเพิ่มเติม</span>
              </button>
              <Link
                href="/"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--surface-subtle)] px-5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <span>กลับหน้าแรกแกลเลอรี่</span>
              </Link>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Urgency Mode Switcher */}
            <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <label className="text-xs font-semibold text-[var(--text-primary)]">
                1. เลือกระดับความเร่งด่วน
              </label>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setUrgency("normal")}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 text-left transition-all",
                    urgency === "normal"
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]/50"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)]/50 hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <Bug className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      รายงานปัญหาทั่วไป
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      แจ้งบัคทั่วไป ปรับปรุงหน้าตา ข้อเสนอแนะ หรือความผิดพลาดเล็กน้อย
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setUrgency("urgent")}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 text-left transition-all",
                    urgency === "urgent"
                      ? "border-[var(--accent-rose)] bg-[var(--accent-rose-soft)]/70"
                      : "border-[var(--hairline)] bg-[var(--surface-subtle)]/50 hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <Zap className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-rose)]" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--accent-rose)]">
                      รายงานด่วน (Urgent Report)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      เว็บล่ม โหลดไม่ได้ทั้งหน้า ช่องโหว่ความปลอดภัย — ยิงแจ้งเตือนและอีเมลถึงแอดมินทันที
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* Category & Details */}
            <section className="space-y-4 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  2. หมวดหมู่ปัญหา
                </label>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                        category === c.id
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    หัวข้อปัญหา <span className="text-[var(--accent-rose)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="เช่น กดปุ่มดาวน์โหลดรูปบนมือถือแล้วหน้าจาค้าง"
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                  />
                  {!titleCheck.valid && (
                    <p className="mt-1 text-[11px] font-medium text-[var(--accent-rose)]">
                      {titleCheck.error}
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    ลิงก์หน้าที่พบปัญหา (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={pageUrl}
                    onChange={(e) => setPageUrl(e.target.value)}
                    placeholder="https://gallery.example.org/..."
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                  />
                </div>
              </div>

              {!user && (
                <div>
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    ชื่อหรือช่องทางติดต่อกลับ (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="เช่น นักเรียน ม.5/2 หรือปล่อยว่างไว้เพื่อส่งแบบไม่ระบุตัวตน"
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                  />
                  {!guestNameCheck.valid && (
                    <p className="mt-1 text-[11px] font-medium text-[var(--accent-rose)]">
                      {guestNameCheck.error}
                    </p>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    อธิบายรายละเอียดปัญหา <span className="text-[var(--accent-rose)]">*</span>
                  </label>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {description.trim().length} / 4,000 ตัวอักษร (ขั้นต่ำ 10)
                  </span>
                </div>
                <textarea
                  rows={5}
                  required
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="อธิบายขั้นตอนก่อนเกิดปัญหา อุปกรณ์/เบราว์เซอร์ที่ใช้ และอาการที่พบ เพื่อให้ทีมงานเข้าใจและแก้ไขได้ตรงจุดที่สุด..."
                  className="mt-1.5 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-3.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
                {!descCheck.valid ? (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-rose)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{descCheck.error}</span>
                  </p>
                ) : (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>
                      ระบบมีตัวกรองคำหยาบ สแปม และโค้ด/สคริปต์อัตโนมัติทั้งหน้าเว็บและหลังบ้าน (Dual-Layer Filter) — หากต้องการวางข้อความ Error/Log ให้ใช้ช่องด้านล่าง
                    </span>
                  </p>
                )}
              </div>

              {/* Optional Technical Diagnostics / Error Logs Field (bypasses code-syntax filter safely) */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <Terminal className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                    <span>รายละเอียดเชิงเทคนิค / ข้อความ Error / Console Log (ไม่บังคับ)</span>
                  </label>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {technicalDetails.length} / 4,000 ตัวอักษร
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={technicalDetails}
                  onChange={(e) => setTechnicalDetails(e.target.value)}
                  placeholder="วางข้อความ Error, HTTP Status, Request ID หรือ Stack Trace ได้ที่นี่โดยไม่ติดตัวกรองโค้ด (เข้าถึงได้เฉพาะแอดมินผู้ดูแลระบบ)..."
                  className="mt-1.5 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
              </div>
            </section>

            {/* Attachments Section (Login required for images/video) */}
            <section className="space-y-4 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                    3. แนบหลักฐานภาพหน้าจอและวิดีโอ (สูงสุด 5 รูป + 1 วิดีโอ)
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    ไม่บังคับสำหรับการส่งข้อความรายงานทั่วไป — บังคับเข้าสู่ระบบเฉพาะกรณีต้องการแนบรูปหรือวิดีโอ
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-primary)]">
                    รูปภาพ {images.length}/{MAX_IMAGES}
                  </span>
                  <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-primary)]">
                    วิดีโอ {video ? 1 : 0}/1
                  </span>
                </div>
              </div>

              {!user ? (
                <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)]/50 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-[var(--text-primary)]">
                      ต้องการแนบรูปภาพ (สูงสุด 5 รูป) หรือคลิปวิดีโอ (1 คลิป)?
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนเพื่อยืนยันตัวตนในการอัปโหลดไฟล์สื่อ หากไม่แนบไฟล์สามารถกดส่งข้อความรายงานด้านล่างได้เลยทันที
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loginWithGoogle("/report")}
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>เข้าสู่ระบบเพื่อแนบไฟล์</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Picker buttons */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        multiple
                        onChange={handleAddImages}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={images.length >= MAX_IMAGES}
                        onClick={() => imageInputRef.current?.click()}
                        className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)]/50 px-4 text-center transition-colors hover:border-[var(--accent-purple)] hover:bg-[var(--surface-subtle)] disabled:opacity-45"
                      >
                        <ImagePlus className="h-5 w-5 text-[var(--accent-purple)]" />
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          เพิ่มรูปภาพ ({images.length}/{MAX_IMAGES})
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          JPEG, PNG, WebP, GIF • ไม่เกิน 10 MB/รูป
                        </span>
                      </button>
                    </div>

                    <div>
                      <input
                        ref={videoInputRef}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        onChange={handleAddVideo}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)]/50 px-4 text-center transition-colors hover:border-[var(--accent-purple)] hover:bg-[var(--surface-subtle)]"
                      >
                        <Film className="h-5 w-5 text-[var(--accent-purple)]" />
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {video ? "เปลี่ยนคลิปวิดีโอ (1/1)" : "เพิ่มคลิปวิดีโอหน้าจอ (สูงสุด 1 คลิป)"}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          MP4, WebM, MOV • ยาวไม่เกิน 7 นาที • สูงสุด 300 MB (แบ่งส่งเป็นชิ้นอัตโนมัติ)
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Image Previews */}
                  {images.length > 0 && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      {images.map((file, idx) => (
                        <div
                          key={`${file.name}-${idx}`}
                          className="group relative overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]"
                        >
                          {imagePreviews[idx] && (
                            <img
                              src={imagePreviews[idx]}
                              alt={file.name}
                              className="aspect-square w-full object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="ลบรูปนี้"
                            className="absolute top-1.5 right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-[var(--accent-rose)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <div className="truncate px-2 py-1 text-[10px] text-[var(--text-secondary)]">
                            {formatBytes(file.size)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Video Preview */}
                  {video && videoPreview && (
                    <div className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {video.name}
                          </p>
                          <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                            {formatBytes(video.size)}
                            {videoDurationSec > 0
                              ? ` • ความยาว ${formatDurationSec(videoDurationSec)} / สูงสุด 7:00`
                              : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setVideo(null)}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-3 text-[11px] font-semibold text-[var(--accent-rose)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>ลบวิดีโอ</span>
                        </button>
                      </div>
                      <video
                        src={videoPreview}
                        controls
                        playsInline
                        className="max-h-64 w-full rounded-xl bg-black"
                      />
                    </div>
                  )}

                  {/* Attachment Explanation */}
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-primary)]">
                      คำอธิบายรูปภาพ / วิดีโอที่แนบ (ช่วยให้ทีมงานเข้าใจจุดที่เป็นปัญหาได้เร็วขึ้น)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={attachmentNote}
                      onChange={(e) => setAttachmentNote(e.target.value)}
                      placeholder="เช่น รูปที่ 1 แสดงปุ่มที่กดไม่ติด, วิดีโอนาทีที่ 0:08 หน้าจอโหลดค้างหลังกดดาวน์โหลด..."
                      className="mt-1.5 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                    />
                    {!attNoteCheck.valid && (
                      <p className="mt-1 text-[11px] font-medium text-[var(--accent-rose)]">
                        {attNoteCheck.error}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Chunked Upload Progress Bar */}
            {submitting && uploadProgressText && (
              <div className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <span>{uploadProgressText}</span>
                  <span className="tabular-nums font-bold text-[var(--accent-purple)]">
                    {uploadProgressPct}%
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-purple)] transition-all duration-200"
                    style={{ width: `${Math.max(4, uploadProgressPct)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Submit Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
              <p className="text-[11px] text-[var(--text-secondary)]">
                ไฟล์ภาพและวิดีโอที่แนบจะถูกเก็บรักษาเป็นความลับและเข้าถึงได้เฉพาะแอดมินผู้ดูแลระบบ เท่านั้น
              </p>
              <button
                type="submit"
                disabled={
                  submitting ||
                  !titleCheck.valid ||
                  !descCheck.valid ||
                  !attNoteCheck.valid ||
                  !guestNameCheck.valid
                }
                className={cn(
                  "inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold text-white transition-all disabled:opacity-50",
                  urgency === "urgent"
                    ? "bg-[var(--accent-rose)] hover:opacity-90"
                    : "bg-[var(--accent-purple)] hover:bg-[var(--accent-purple-hover)]"
                )}
              >
                <Send className="h-4 w-4" />
                <span>
                  {submitting
                    ? "กำลังส่งรายงาน..."
                    : urgency === "urgent"
                      ? "ส่งรายงานปัญหาด่วนทันที"
                      : "ส่งรายงานปัญหา"}
                </span>
              </button>
            </div>
          </form>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <div className="skeleton-shimmer h-16 w-64 rounded-2xl" />
        </div>
      }
    >
      <ReportPageContent />
    </Suspense>
  );
}
