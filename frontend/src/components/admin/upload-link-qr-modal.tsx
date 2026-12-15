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

import { useMemo, useState } from "react";
import { Check, Copy, Download, ExternalLink, Lock, Globe, QrCode, X } from "lucide-react";
import { generateQrMatrix } from "@/lib/qr-matrix";
import type { ExternalUploadLink } from "@/types/api";
import { useToast } from "@/components/ui/toast-provider";
import { formatThaiDateTime } from "@/lib/date-bkk";

interface UploadLinkQrModalProps {
  link: ExternalUploadLink | null;
  onClose: () => void;
}

export function UploadLinkQrModal({ link, onClose }: UploadLinkQrModalProps) {
  const { pushToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const matrix = useMemo(() => {
    if (!link) return null;
    try {
      return generateQrMatrix(link.share_url);
    } catch {
      return null;
    }
  }, [link]);

  if (!link) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link.share_url);
      setCopied(true);
      pushToast({ title: "คัดลอกลิงก์แล้ว", description: link.share_url, tone: "success" });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกลิงก์ได้", tone: "error" });
    }
  };

  const handleDownloadPng = () => {
    if (!matrix) return;
    setDownloading(true);
    try {
      const width = 920;
      const height = 1140;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Clean white printable card background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      // Top purple accent strip
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, "#7c3aed");
      grad.addColorStop(1, "#ec4899");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, 18);

      // Header text
      ctx.fillStyle = "#18181b";
      ctx.font = "700 34px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("สแกน QR Code เพื่อส่งรูปภาพ", width / 2, 92);

      ctx.fillStyle = "#52525b";
      ctx.font = "600 24px system-ui, -apple-system, sans-serif";
      const safeTitle = link.title.length > 44 ? link.title.slice(0, 43) + "..." : link.title;
      ctx.fillText(safeTitle, width / 2, 138);

      // QR Code frame
      const qrBoxSize = 680;
      const qrX = (width - qrBoxSize) / 2;
      const qrY = 185;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#e4e4e7";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 28);
      ctx.fill();
      ctx.stroke();

      const quiet = 4;
      const totalModules = matrix.length + quiet * 2;
      const cell = (qrBoxSize - 48) / totalModules;
      const originX = qrX + 24 + quiet * cell;
      const originY = qrY + 24 + quiet * cell;

      ctx.fillStyle = "#09090b";
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix.length; c++) {
          if (matrix[r][c]) {
            ctx.fillRect(originX + c * cell, originY + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }

      // Footer metadata
      ctx.fillStyle = "#7c3aed";
      ctx.font = "600 21px ui-monospace, SFMono-Regular, monospace";
      const displayUrl = link.share_url.length > 56 ? link.share_url.slice(0, 55) + "..." : link.share_url;
      ctx.fillText(displayUrl, width / 2, 935);

      ctx.fillStyle = "#3f3f46";
      ctx.font = "500 20px system-ui, -apple-system, sans-serif";
      const accessLine = link.require_login
        ? "เฉพาะผู้ล็อกอินบัญชีโรงเรียน • ส่งเข้าคลังตรวจสอบโดยสภานักเรียน"
        : "เปิดรับสาธารณะ (ไม่ต้องล็อกอิน) • ส่งเข้าคลังตรวจสอบโดยสภานักเรียน";
      ctx.fillText(accessLine, width / 2, 988);

      if (link.expires_at) {
        ctx.fillStyle = "#71717a";
        ctx.font = "500 18px system-ui, -apple-system, sans-serif";
        ctx.fillText(`ปิดรับรูปภาพ: ${formatThaiDateTime(link.expires_at)}`, width / 2, 1030);
      }

      ctx.fillStyle = "#a1a1aa";
      ctx.font = "500 16px system-ui, -apple-system, sans-serif";
      ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School) • SC Photo Gallery", width / 2, 1090);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `qr-upload-${link.slug}.png`;
      a.click();
      pushToast({ title: "ดาวน์โหลดไฟล์ QR Code เรียบร้อยแล้ว", tone: "success" });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-purple)]">
              <QrCode className="h-4 w-4" />
              <span>QR Code ลิงก์รับรูปภาพภายนอก</span>
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-[var(--text-primary)]">{link.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center rounded-2xl border border-[var(--hairline)] bg-white p-5">
          {matrix ? (
            <svg
              viewBox={`0 0 ${matrix.length + 8} ${matrix.length + 8}`}
              className="h-56 w-56"
              role="img"
              aria-label={`QR Code สำหรับ ${link.title}`}
            >
              <rect width={matrix.length + 8} height={matrix.length + 8} fill="#ffffff" />
              {matrix.map((row, r) =>
                row.map((dark, c) =>
                  dark ? <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#09090b" /> : null
                )
              )}
            </svg>
          ) : (
            <div className="flex h-56 w-56 items-center justify-center text-xs text-zinc-500">
              ไม่สามารถสร้าง QR Code สำหรับ URL ที่ยาวเกินกำหนดได้
            </div>
          )}
          <p className="mt-3 break-all text-center font-mono text-[11px] font-medium text-zinc-700">
            {link.share_url}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1">
            {link.require_login ? <Lock className="h-3 w-3 text-amber-400" /> : <Globe className="h-3 w-3 text-emerald-400" />}
            {link.require_login ? "เฉพาะบัญชีโรงเรียน" : "เปิดรับสาธารณะ (ไม่ต้องล็อกอิน)"}
          </span>
          {link.max_photos ? (
            <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-1">
              โควต้า {link.uploaded_count}/{link.max_photos} รูป
            </span>
          ) : (
            <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1">ไม่จำกัดจำนวนรูป</span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]/80"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}</span>
          </button>
          <button
            type="button"
            disabled={!matrix || downloading}
            onClick={handleDownloadPng}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>ดาวน์โหลด QR (PNG)</span>
          </button>
        </div>

        <a
          href={link.share_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--hairline)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>เปิดหน้าอัปโหลดภายนอกเพื่อทดสอบ</span>
        </a>
      </div>
    </div>
  );
}
