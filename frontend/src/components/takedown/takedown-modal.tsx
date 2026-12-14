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

import { useState } from "react";
import Link from "next/link";
import { ShieldAlert, Copy, LogIn, CheckCircle2, Send } from "lucide-react";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch, ApiError } from "@/lib/api-client";
import { validateReasonFast } from "@/lib/content-filter";
import { APP_META } from "@/lib/app-meta";
import { useToast } from "@/components/ui/toast-provider";
import type { PhotoCard, TakedownReport } from "@/types/api";

const REASONS = [
  { value: "privacy", label: "เจ้าตัวไม่ยินยอมให้เผยแพร่ภาพ (PDPA)" },
  { value: "inappropriate", label: "ภาพไม่เหมาะสมหรืออาจสร้างความเสียหาย" },
  { value: "wrong_credit", label: "ข้อมูลอัลบั้มหรือเครดิตช่างภาพไม่ถูกต้อง" },
  { value: "other", label: "เหตุผลอื่น ๆ (โปรดระบุรายละเอียด)" },
];

interface TakedownModalProps {
  photo: PhotoCard | null;
  onClose: () => void;
}

export function TakedownModal({ photo, onClose }: TakedownModalProps) {
  const { user, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();
  const [reason, setReason] = useState("privacy");
  const [detail, setDetail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<TakedownReport | null>(null);

  if (!photo) return null;

  const handleClose = () => {
    setSubmitted(null);
    setDetail("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = detail.trim();
    if (trimmed.length > 0 || reason === "other") {
      const check = validateReasonFast(trimmed, 10);
      if (!check.valid) {
        pushToast({
          title: "ข้อความไม่ผ่านการตรวจสอบ",
          description: check.error || "กรุณาระบุเหตุผลที่เหมาะสมอย่างน้อย 10 ตัวอักษร",
          tone: "error",
        });
        return;
      }
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<TakedownReport>("/api/v1/takedowns", {
        method: "POST",
        body: JSON.stringify({
          photo_id: photo.id,
          reason_category: reason,
          reason_detail: detail.trim(),
        }),
      });
      setSubmitted(res.data);
      pushToast({ title: "ส่งคำร้องถึงแอดมินสภาเรียบร้อยแล้ว", tone: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "ส่งคำร้องไม่สำเร็จ กรุณาลองใหม่";
      pushToast({ title: "ส่งคำร้องไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdaptiveSheet
      open={Boolean(photo)}
      onClose={handleClose}
      title="แจ้งขอลบรูปภาพ (PDPA)"
      subtitle={`รหัสอ้างอิง #${photo.short_code}`}
      zIndexClass="z-[92]"
    >
      {/* Photo Thumbnail Reference */}
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
        <img
          src={photo.thumb_url}
          alt={photo.short_code}
          className="h-16 w-20 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
            #{photo.short_code}
          </p>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {photo.event.title} • {photo.album.title}
          </p>
        </div>
      </div>

      {submitted ? (
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--status-ok)]" />
          <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            รับเรื่องคำร้องเรียบร้อยแล้ว
          </h3>
          <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
            หมายเลขคำร้อง: {submitted.id.slice(0, 8).toUpperCase()}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            ส่งเรื่องให้แอดมินสภาตรวจสอบแล้ว แอดมินจะดำเนินการซ่อนรูปและล้าง Cache ให้หลังตรวจสอบความถูกต้อง
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="mt-4 w-full rounded-full bg-[var(--accent-purple)] py-2.5 text-xs font-semibold text-white"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      ) : !user ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
              <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">
                  ยืนยันตัวตนด้วยอีเมลโรงเรียน (@school.example.edu)
                </p>
                <p className="mt-1">
                  เพื่อป้องกันการส่งคำร้องกลั่นแกล้ง กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียน หลังเข้าสู่ระบบจะพากลับมาที่รูปนี้ทันที
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loginWithGoogle(`/p/${photo.short_code}?report=1`)}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <LogIn className="h-4 w-4" />
              เข้าสู่ระบบด้วย Google (@school.example.edu)
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(`#${photo.short_code}`);
              pushToast({ title: "คัดลอกรหัสรูปแล้ว", description: `#${photo.short_code}`, tone: "success" });
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)]"
          >
            <Copy className="h-4 w-4" />
            คัดลอกรหัสรูป (#{photo.short_code}) เพื่อติดต่อสภาฝ่าย IT
          </button>

          <div className="flex flex-wrap justify-center gap-3 text-[11px] text-[var(--text-secondary)]">
            <a
              href={APP_META.contactInstagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[var(--hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
            >
              IG: {APP_META.contactInstagramHandle}
            </a>
            <span>•</span>
            <a
              href={`mailto:${APP_META.contactEmail}`}
              className="underline decoration-[var(--hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
            >
              {APP_META.contactEmail}
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              เลือกเหตุผลในการขอลบรูป
            </label>
            {REASONS.map((r) => (
              <label
                key={r.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]"
              >
                <input
                  type="radio"
                  name="reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="accent-[var(--accent-purple)]"
                />
                <span>{r.label}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              รายละเอียดเพิ่มเติม (ถ้ามี)
            </label>
            <textarea
              rows={3}
              maxLength={800}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="ระบุตำแหน่งหรือรายละเอียดเพื่อให้แอดมินตรวจสอบได้รวดเร็วขึ้น..."
              className="mt-1.5 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-rose)] text-xs font-semibold text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? "กำลังส่งคำร้อง..." : "ส่งคำร้องขอลบรูปถึงแอดมินสภา"}
          </button>

          <p className="text-center text-[11px] text-[var(--text-muted)]">
            <Link
              href="/privacy"
              onClick={handleClose}
              className="underline decoration-[var(--hairline)] underline-offset-4 hover:text-[var(--text-primary)]"
            >
              อ่านนโยบายความเป็นส่วนตัว (PDPA)
            </Link>
          </p>
        </form>
      )}
    </AdaptiveSheet>
  );
}
