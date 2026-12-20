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
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogIn,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  UserX,
  X,
  XCircle,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { cn, formatBytes } from "@/lib/utils";
import type { PublicUploadLinkInfo } from "@/types/api";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".heic", ".heif"];
const ALLOWED_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/heic", "image/heif"]);

interface LocalUploadItem {
  id: string;
  file: File;
  previewUrl: string;
  isHeic: boolean;
  status: "staged" | "uploading" | "done" | "error";
  errorMessage?: string;
}

function isAllowedFile(file: File): boolean {
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
  const mime = (file.type || "").toLowerCase();
  return (mime !== "" && ALLOWED_MIMES.has(mime)) || ALLOWED_EXTS.includes(ext);
}

function isHeicFile(file: File): boolean {
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
  const mime = (file.type || "").toLowerCase();
  return ext === ".heic" || ext === ".heif" || mime === "image/heic" || mime === "image/heif";
}

export default function ExternalSubmitPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : "";
  const { user, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const [info, setInfo] = useState<PublicUploadLinkInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Contributor credit & disclosure preferences
  const [contributorName, setContributorName] = useState("");
  const [contributorIG, setContributorIG] = useState("");
  const [showCreditPublic, setShowCreditPublic] = useState(true);
  const [note, setNote] = useState("");

  // Staged & uploading files
  const [items, setItems] = useState<LocalUploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewItem, setPreviewItem] = useState<LocalUploadItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<LocalUploadItem[]>([]);
  itemsRef.current = items;

  const loadInfo = useCallback(async () => {
    if (!slug) return;
    try {
      const res = await apiFetch<PublicUploadLinkInfo>(`/api/v1/submit/${encodeURIComponent(slug)}`);
      setInfo(res.data);
      setNotFound(false);
      if (res.data.logged_in_name && !contributorName) {
        setContributorName(res.data.logged_in_name);
      }
      if (res.data.logged_in_instagram && !contributorIG) {
        setContributorIG(res.data.logged_in_instagram);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        pushToast({
          title: "ไม่สามารถโหลดข้อมูลลิงก์รับรูปได้",
          description: err instanceof ApiError ? err.message : undefined,
          tone: "error",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [slug, contributorName, contributorIG, pushToast]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo, user?.id]);

  useEffect(() => {
    return () => {
      for (const it of itemsRef.current) {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      }
    };
  }, []);

  const maxFileBytes = info?.upload_max_file_bytes ?? 95 * 1024 * 1024;

  const effectiveRemaining = useMemo(() => {
    if (!info) return null;
    const nums = [info.remaining_photos, info.user_remaining_photos].filter(
      (v): v is number => typeof v === "number"
    );
    if (nums.length === 0) return null;
    return Math.min(...nums);
  }, [info]);

  const stagedItems = useMemo(() => items.filter((i) => i.status === "staged"), [items]);
  const doneCount = useMemo(() => items.filter((i) => i.status === "done").length, [items]);
  const errorCount = useMemo(() => items.filter((i) => i.status === "error").length, [items]);
  const totalStagedBytes = useMemo(
    () => stagedItems.reduce((sum, i) => sum + i.file.size, 0),
    [stagedItems]
  );

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const existingKeys = new Set(
        itemsRef.current.map((i) => `${i.file.name}|${i.file.size}|${i.file.lastModified}`)
      );

      const added: LocalUploadItem[] = [];
      let skippedType = 0;
      let skippedSize = 0;
      let skippedDup = 0;

      for (const file of incoming) {
        const key = `${file.name}|${file.size}|${file.lastModified}`;
        if (existingKeys.has(key)) {
          skippedDup++;
          continue;
        }
        if (!isAllowedFile(file)) {
          skippedType++;
          continue;
        }
        if (file.size > maxFileBytes) {
          skippedSize++;
          continue;
        }
        existingKeys.add(key);
        const heic = isHeicFile(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          previewUrl: heic ? "" : URL.createObjectURL(file),
          isHeic: heic,
          status: "staged",
        });
      }

      if (added.length > 0) {
        setItems((prev) => [...prev, ...added]);
      }
      if (skippedType > 0 || skippedSize > 0 || skippedDup > 0) {
        const parts: string[] = [];
        if (skippedType > 0) parts.push(`ไม่รองรับนามสกุล ${skippedType} ไฟล์`);
        if (skippedSize > 0) parts.push(`ขนาดเกิน ${formatBytes(maxFileBytes)} จำนวน ${skippedSize} ไฟล์`);
        if (skippedDup > 0) parts.push(`ซ้ำในรายการ ${skippedDup} ไฟล์`);
        pushToast({ title: "ข้ามบางไฟล์ที่ไม่เข้าเงื่อนไข", description: parts.join(" • "), tone: "info" });
      }
    },
    [maxFileBytes, pushToast]
  );

  const removeItem = (id: string) => {
    setItems((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearCompleted = () => {
    setItems((prev) => {
      for (const it of prev) {
        if (it.status === "done" && it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      }
      return prev.filter((i) => i.status !== "done");
    });
  };

  const handleSubmitAll = async () => {
    if (!info || !info.can_upload) return;
    const toUpload = items.filter((i) => i.status === "staged" || i.status === "error");
    if (toUpload.length === 0) return;

    if (showCreditPublic && !contributorName.trim()) {
      pushToast({
        title: "กรุณาระบุชื่อผู้ส่งภาพ",
        description: "หากเลือกเปิดเผยเครดิตสาธารณะ กรุณากรอกชื่อที่ต้องการแสดง หรือสลับเป็นไม่ประสงค์ออกนาม",
        tone: "error",
      });
      return;
    }

    if (effectiveRemaining !== null && toUpload.length > effectiveRemaining) {
      pushToast({
        title: `เลือกภาพเกินโควต้าคงเหลือ (${effectiveRemaining} รูป)`,
        description: "กรุณาลบภาพบางส่วนออกก่อนกดยืนยันส่ง",
        tone: "error",
      });
      return;
    }

    setUploading(true);
    let successTotal = 0;
    let failedTotal = 0;
    let cursor = 0;
    const concurrency = Math.min(3, toUpload.length);

    const runWorker = async () => {
      while (cursor < toUpload.length) {
        const current = toUpload[cursor++];
        setItems((prev) =>
          prev.map((it) => (it.id === current.id ? { ...it, status: "uploading", errorMessage: undefined } : it))
        );
        try {
          const fd = new FormData();
          fd.append("file", current.file, current.file.name);
          fd.append("contributor_name", contributorName.trim());
          fd.append("contributor_instagram", contributorIG.trim());
          fd.append("show_credit_public", showCreditPublic ? "true" : "false");
          fd.append("note", note.trim());

          await apiFetch(`/api/v1/submit/${encodeURIComponent(slug)}/upload`, {
            method: "POST",
            body: fd,
          });
          successTotal++;
          setItems((prev) =>
            prev.map((it) => (it.id === current.id ? { ...it, status: "done", errorMessage: undefined } : it))
          );
        } catch (err) {
          failedTotal++;
          const msg = err instanceof ApiError ? err.message : "อัปโหลดไม่สำเร็จ กรุณาลองใหม่";
          setItems((prev) =>
            prev.map((it) => (it.id === current.id ? { ...it, status: "error", errorMessage: msg } : it))
          );
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => runWorker()));
    setUploading(false);
    await loadInfo();

    if (successTotal > 0 && failedTotal === 0) {
      pushToast({
        title: `ส่งรูปภาพสำเร็จ ${successTotal} รูป`,
        description: "รูปภาพถูกส่งเข้าคลังตรวจสอบของคณะกรรมการสภานักเรียนเรียบร้อยแล้ว",
        tone: "success",
      });
    } else if (successTotal > 0) {
      pushToast({
        title: `ส่งสำเร็จ ${successTotal} รูป • ไม่สำเร็จ ${failedTotal} รูป`,
        description: "ตรวจสอบสาเหตุของไฟล์ที่ส่งไม่สำเร็จด้านล่าง",
        tone: "info",
      });
    } else if (failedTotal > 0) {
      pushToast({
        title: "ส่งรูปภาพไม่สำเร็จ",
        description: "ตรวจสอบข้อความแจ้งเตือนในแต่ละรูปด้านล่าง",
        tone: "error",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-5 py-3 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-purple)]" />
          <span>กำลังตรวจสอบลิงก์รับรูปภาพ...</span>
        </div>
      </div>
    );
  }

  if (notFound || !info) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--accent-rose)]" />
          <h1 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            ไม่พบลิงก์รับรูปภาพนี้
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            ลิงก์อาจถูกพิมพ์ผิด ปิดรับแล้ว หรือถูกลบโดยคณะกรรมการสภานักเรียน
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>กลับสู่แกลเลอรี่หลัก</span>
          </Link>
        </div>
      </div>
    );
  }

  const needsLogin = info.require_login && !info.logged_in;

  return (
    <div className="mx-auto min-h-dvh max-w-4xl px-4 py-6 pb-20 sm:px-6 sm:py-10">
      {/* Top bar */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>แกลเลอรี่หลัก</span>
        </Link>
        <div className="flex items-center gap-2">
          <img
            src="/logo-96.webp"
            alt="สภานักเรียนโรงเรียนของคุณ (Your School)"
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover ring-1 ring-[var(--hairline)]"
          />
          <span className="text-xs font-semibold text-[var(--text-secondary)]">SC Photo Gallery</span>
        </div>
      </div>

      {/* Main Header Card */}
      <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple)]/15 px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>ส่งเข้าคลังตรวจสอบโดยสภานักเรียน</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
            {info.require_login ? <Lock className="h-3 w-3 text-amber-400" /> : <Globe className="h-3 w-3 text-emerald-400" />}
            <span>{info.require_login ? "เฉพาะบัญชีโรงเรียน" : "เปิดรับสาธารณะ"}</span>
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">{info.title}</h1>
        {info.description && (
          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            {info.description}
          </p>
        )}

        {/* Quota & Window Info Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--text-secondary)]">
          <span className="tabular-nums rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5">
            ส่งเข้ามาแล้ว <strong className="text-[var(--text-primary)]">{info.uploaded_count}</strong>
            {info.max_photos ? ` / ${info.max_photos} รูป (เหลือ ${info.remaining_photos ?? 0} รูป)` : " รูป (ไม่จำกัดจำนวน)"}
          </span>
          {info.max_per_uploader && (
            <span className="tabular-nums rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5">
              สิทธิ์ของคุณ: เหลือ <strong className="text-[var(--text-primary)]">{info.user_remaining_photos ?? 0}</strong> / {info.max_per_uploader} รูป
            </span>
          )}
          {info.expires_at && (
            <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>ปิดรับ: {formatThaiDateTime(info.expires_at)}</span>
            </span>
          )}
        </div>
      </div>

      {/* Closed / Login Gate / Upload Form */}
      {!info.can_upload ? (
        <div className="mt-5 rounded-3xl border border-rose-500/30 bg-[var(--surface)] p-8 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-400" />
          <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">ไม่สามารถส่งรูปภาพได้ในขณะนี้</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{info.closed_reason}</p>
        </div>
      ) : needsLogin ? (
        <div className="mt-5 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-400" />
          <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อนอัปโหลด
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            ลิงก์นี้กำหนดให้เฉพาะผู้ที่เข้าสู่ระบบด้วยบัญชีโรงเรียนเท่านั้นจึงจะส่งรูปภาพได้
          </p>
          <button
            type="button"
            onClick={() => loginWithGoogle(`/submit/${encodeURIComponent(slug)}`)}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <LogIn className="h-4 w-4" />
            <span>เข้าสู่ระบบด้วย Google</span>
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* 1. Contributor Credit & Disclosure Card */}
          <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              1. ข้อมูลผู้ส่งภาพ & การเปิดเผยเครดิต
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              คุณสามารถเลือกได้ว่าจะให้แสดงชื่อและ Instagram ของคุณบนภาพเมื่อเผยแพร่สาธารณะหรือไม่
            </p>

            {/* Credit Visibility Choice */}
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setShowCreditPublic(true)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                  showCreditPublic
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple)]/10"
                    : "border-[var(--hairline)] bg-[var(--surface-subtle)] hover:opacity-90"
                )}
              >
                <UserCheck
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    showCreditPublic ? "text-[var(--accent-purple)]" : "text-[var(--text-muted)]"
                  )}
                />
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    ยินยอมเปิดเผยชื่อและ IG เป็นเครดิตสาธารณะ
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    แสดงชื่อและปุ่มลิงก์ Instagram ของคุณในหน้าแกลเลอรี่เมื่อสภาอนุมัติภาพ
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowCreditPublic(false)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                  !showCreditPublic
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple)]/10"
                    : "border-[var(--hairline)] bg-[var(--surface-subtle)] hover:opacity-90"
                )}
              >
                <UserX
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    !showCreditPublic ? "text-[var(--accent-purple)]" : "text-[var(--text-muted)]"
                  )}
                />
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    ไม่ประสงค์ออกนาม (ซ่อนชื่อและ IG สาธารณะ)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    สาธารณะจะเห็นเพียง &quot;ผู้ส่งภาพภายนอก (ไม่ประสงค์ออกนาม)&quot;
                  </p>
                </div>
              </button>
            </div>

            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                  ชื่อผู้ส่ง / นามแฝง {showCreditPublic ? "*" : "(ไม่บังคับ — เห็นเฉพาะแอดมิน)"}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={contributorName}
                  onChange={(e) => setContributorName(e.target.value)}
                  placeholder="เช่น สมชาย ม.5/2 หรือ นามแฝงของคุณ"
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <InstagramIcon className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                  <span>Instagram (ไม่บังคับ)</span>
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={contributorIG}
                  onChange={(e) => setContributorIG(e.target.value)}
                  placeholder="เช่น @your.instagram"
                  className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                หมายเหตุถึงคณะกรรมการสภา (ไม่บังคับ)
              </label>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ภาพช่วงขบวนพาเหรดสีม่วง หรือ รายละเอียดเพิ่มเติม"
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* 2. Dropzone & Staging Preview Card */}
          <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  2. เลือกรูปภาพและตรวจสอบก่อนกดส่ง
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  รองรับ JPEG, PNG, HEIC (ไม่เกิน {formatBytes(maxFileBytes)}/ไฟล์) • ระบบ AI จะตรวจสอบเนื้อหาเบื้องต้นก่อนส่งให้สภาอนุมัติ
                </p>
              </div>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  ล้างรายการที่ส่งสำเร็จ ({doneCount})
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
              }}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className={cn(
                "mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
                dragging
                  ? "border-[var(--accent-purple)] bg-[var(--accent-purple)]/10"
                  : "border-[var(--hairline)] bg-[var(--surface-subtle)]/50 hover:border-[var(--accent-purple)]/60"
              )}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-purple)]/15 text-[var(--accent-purple)]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                แตะเพื่อเลือกรูปภาพ หรือลากไฟล์มาวางที่นี่
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                เลือกได้หลายรูปพร้อมกัน สามารถดูตัวอย่างและลบออกก่อนกดยืนยันการส่งได้
              </p>
            </div>

            {/* Staged Preview Grid */}
            {items.length > 0 && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    พร้อมส่ง <strong className="text-[var(--text-primary)]">{stagedItems.length}</strong> รูป
                    {stagedItems.length > 0 && ` (${formatBytes(totalStagedBytes)})`}
                    {doneCount > 0 && ` • สำเร็จแล้ว ${doneCount}`}
                    {errorCount > 0 && ` • ไม่สำเร็จ ${errorCount}`}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border bg-[var(--surface-subtle)]",
                        item.status === "done"
                          ? "border-emerald-500/50"
                          : item.status === "error"
                            ? "border-rose-500/50"
                            : "border-[var(--hairline)]"
                      )}
                    >
                      <div
                        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-black/40"
                        onClick={() => !item.isHeic && setPreviewItem(item)}
                      >
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-[var(--text-secondary)]">
                            <ImageIcon className="h-6 w-6 opacity-60" />
                            <span>ไฟล์ HEIC</span>
                          </div>
                        )}

                        {item.status === "uploading" && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                            <Loader2 className="h-6 w-6 animate-spin text-white" />
                          </div>
                        )}
                        {item.status === "done" && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-950/60 p-2 text-center text-white">
                            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                            <span className="mt-1 text-[11px] font-semibold">ส่งเข้าคลังตรวจแล้ว</span>
                          </div>
                        )}
                        {item.status === "staged" && !uploading && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeItem(item.id);
                            }}
                            aria-label="นำรูปนี้ออก"
                            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                          {item.file.name}
                        </p>
                        <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
                          {formatBytes(item.file.size)}
                        </p>
                        {item.errorMessage && (
                          <p className="mt-1 text-[10px] font-medium text-rose-400">{item.errorMessage}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Confirm Upload Button */}
                {(stagedItems.length > 0 || errorCount > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-4">
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      รูปภาพที่ส่งจะยังไม่แสดงสาธารณะทันทีจนกว่าคณะกรรมการสภาจะตรวจสอบและอนุมัติ
                    </p>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleSubmitAll()}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>กำลังส่งรูปภาพ...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>
                            ยืนยันส่งรูปภาพ ({stagedItems.length + errorCount} รูป)
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Preview Modal for Staged Item */}
      {previewItem && previewItem.previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div className="relative max-h-[90dvh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              className="absolute -top-3 -right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/80 text-white ring-1 ring-white/20"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewItem.previewUrl}
              alt={previewItem.file.name}
              className="max-h-[82dvh] max-w-full rounded-2xl object-contain"
            />
            <p className="mt-2 text-center text-xs text-white/80">
              {previewItem.file.name} ({formatBytes(previewItem.file.size)})
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
