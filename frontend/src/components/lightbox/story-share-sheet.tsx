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

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Loader2, QrCode, Share2, User, Hash } from "lucide-react";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import type { PhotoCard } from "@/types/api";
import {
  canvasToStoryPngFile,
  renderStoryCardCanvas,
  STORY_TEMPLATES,
  type StoryCardOptions,
  type StoryTemplateId,
} from "@/lib/story-card";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { useToast } from "@/components/ui/toast-provider";
import { trackClientEvent } from "@/lib/client-telemetry";
import { cn } from "@/lib/utils";

interface StoryShareSheetProps {
  photo: PhotoCard | null;
  onClose: () => void;
}

export function StoryShareSheet({ photo, onClose }: StoryShareSheetProps) {
  const { pushToast } = useToast();
  const [template, setTemplate] = useState<StoryTemplateId>("glass");
  const [showPhotographer, setShowPhotographer] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [showShortCode, setShowShortCode] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [canNativeShareFile, setCanNativeShareFile] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Detect Web Share API file support (iOS Safari / Android Chrome -> direct Instagram Story share)
  useEffect(() => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.canShare === "function") {
        const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
        setCanNativeShareFile(navigator.canShare({ files: [probe] }));
      }
    } catch {
      setCanNativeShareFile(false);
    }
  }, []);

  // Re-render 9:16 card whenever photo or customization options change
  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
      canvasRef.current = null;
      return;
    }

    let cancelled = false;
    let localUrl: string | null = null;
    setRendering(true);
    setRenderError(null);

    const opts: StoryCardOptions = {
      template,
      showPhotographer,
      showQrCode,
      showShortCode,
    };

    renderStoryCardCanvas(photo, opts)
      .then((canvas) => {
        if (cancelled) return;
        canvasRef.current = canvas;
        return new Promise<string>((resolve, reject) => {
          canvas.toBlob(
            (b) => {
              if (!b) return reject(new Error("render failed"));
              const u = URL.createObjectURL(b);
              resolve(u);
            },
            "image/jpeg",
            0.9
          );
        });
      })
      .then((url) => {
        if (!url) return;
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        localUrl = url;
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setRenderError("ไม่สามารถโหลดภาพเพื่อสร้างการ์ดได้ กรุณาลองใหม่อีกครั้ง");
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [photo, template, showPhotographer, showQrCode, showShortCode]);

  const handleSavePng = async () => {
    if (!photo || !canvasRef.current || exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await canvasToStoryPngFile(canvasRef.current, photo.short_code);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      pushToast({
        title: "บันทึกการ์ด IG Story แล้ว",
        description: "พร้อมนำไปโพสต์ลง Instagram Story (9:16)",
        tone: "success",
      });
      trackClientEvent("story_card_export", {
        targetType: "photo",
        targetId: photo.short_code,
        detail: { template, method: "download" },
      });
    } catch {
      pushToast({ title: "ไม่สามารถบันทึกการ์ดได้", tone: "error" });
    } finally {
      setExporting(false);
    }
  };

  const handleNativeShare = async () => {
    if (!photo || !canvasRef.current || exporting) return;
    setExporting(true);
    try {
      const { file } = await canvasToStoryPngFile(canvasRef.current, photo.short_code);
      const shareLink = `${window.location.origin}/p/${photo.short_code}`;
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${photo.event.title} • ${photo.album.title}`,
          text: `${photo.event.title} (${photo.album.title}) #${photo.short_code} ${shareLink}`,
        });
        pushToast({ title: "เปิดเมนูแชร์เรียบร้อยแล้ว", tone: "success" });
        trackClientEvent("story_card_export", {
          targetType: "photo",
          targetId: photo.short_code,
          detail: { template, method: "native_share" },
        });
      } else {
        await handleSavePng();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // user dismissed share sheet
      } else {
        await handleSavePng();
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!photo) return;
    const shareLink = `${window.location.origin}/p/${photo.short_code}`;
    try {
      await navigator.clipboard.writeText(shareLink);
      pushToast({
        title: "คัดลอกลิงก์รูปภาพแล้ว",
        description: "วางเป็น Link Sticker ใน IG Story ได้ทันที",
        tone: "success",
      });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกลิงก์ได้", tone: "error" });
    }
  };

  return (
    <AdaptiveSheet
      open={Boolean(photo)}
      onClose={onClose}
      title="การ์ดแชร์ลง IG Story"
      subtitle="อัตราส่วน 9:16 (1080×1920) พร้อมเครดิตช่างภาพและ QR Code"
      zIndexClass="z-[90]"
      widthClass="md:w-[440px] xl:w-[480px]"
      footer={
        <div className="space-y-2">
          <button
            type="button"
            disabled={rendering || exporting || !previewUrl}
            onClick={() => void (canNativeShareFile ? handleNativeShare() : handleSavePng())}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : canNativeShareFile ? (
              <Share2 className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>
              {exporting
                ? "กำลังสร้างไฟล์ PNG..."
                : canNativeShareFile
                  ? "แชร์ลง IG Story / แอปอื่น"
                  : "บันทึกการ์ดลงเครื่อง (PNG)"}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            {canNativeShareFile ? (
              <button
                type="button"
                disabled={rendering || exporting || !previewUrl}
                onClick={() => void handleSavePng()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>บันทึกรูป PNG</span>
              </button>
            ) : (
              <div className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-secondary)]">
                <InstagramIcon className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                <span>ขนาด 1080×1920</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>คัดลอกลิงก์</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Live 9:16 Preview Stage */}
        <div className="flex justify-center">
          <div className="relative aspect-[9/16] w-[210px] overflow-hidden rounded-[22px] border border-[var(--hairline)] bg-black/85 shadow-lg sm:w-[232px]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="ตัวอย่างการ์ด IG Story"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-white/70">
                {renderError ? (
                  <p className="text-xs text-[var(--accent-rose)]">{renderError}</p>
                ) : (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-purple)]" />
                    <span className="text-[11px]">กำลังจัดองค์ประกอบการ์ด...</span>
                  </>
                )}
              </div>
            )}
            {rendering && previewUrl && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                <Loader2 className="h-6 w-6 animate-spin text-white" />
              </div>
            )}
          </div>
        </div>

        {/* Style Template Selector */}
        <div>
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            สไตล์การ์ด
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {STORY_TEMPLATES.map((t) => {
              const active = template === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplate(t.id)}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-center transition-colors",
                    active
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                      : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <div className="text-xs font-semibold">{t.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Element Toggles */}
        <div>
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            รายละเอียดบนการ์ด
          </p>
          <div className="space-y-1.5">
            {[
              {
                key: "photog",
                label: "เครดิตช่างภาพ และ @IG",
                icon: User,
                active: showPhotographer,
                toggle: () => setShowPhotographer((v) => !v),
              },
              {
                key: "qr",
                label: "QR Code สแกนเปิดดูรูปต้นฉบับ",
                icon: QrCode,
                active: showQrCode,
                toggle: () => setShowQrCode((v) => !v),
              },
              {
                key: "code",
                label: "รหัสอ้างอิงรูปภาพ (#Code)",
                icon: Hash,
                active: showShortCode,
                toggle: () => setShowShortCode((v) => !v),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.toggle}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                    <Icon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>{item.label}</span>
                  </span>
                  <span
                    className={cn(
                      "inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
                      item.active
                        ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                        : "border-[var(--hairline)] bg-transparent text-transparent"
                    )}
                  >
                    <Check className="h-3 w-3" strokeWidth={2.8} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AdaptiveSheet>
  );
}
