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
import {
  Check,
  Copy,
  Download,
  Hash,
  Loader2,
  Palette,
  QrCode,
  RotateCcw,
  RotateCw,
  Share2,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Type,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import type { PhotoCard } from "@/types/api";
import {
  canvasToStoryPngFile,
  renderStoryCardCanvas,
  STICKER_PRESETS,
  STORY_TEMPLATES,
  type StoryCardOptions,
  type StorySticker,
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

type StudioTab = "templates" | "stickers" | "customize";

export function StoryShareSheet({ photo, onClose }: StoryShareSheetProps) {
  const { pushToast } = useToast();

  const [studioTab, setStudioTab] = useState<StudioTab>("templates");
  const [template, setTemplate] = useState<StoryTemplateId>("glass");
  const [showPhotographer, setShowPhotographer] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [showShortCode, setShowShortCode] = useState(true);

  // Custom Studio options
  const [customCaption, setCustomCaption] = useState("");
  const [customBgFrom, setCustomBgFrom] = useState("#4c1d95");
  const [customBgTo, setCustomBgTo] = useState("#0f172a");
  const [customAccent, setCustomAccent] = useState("#a855f7");
  const [customLightText, setCustomLightText] = useState(true);
  const [photoRadius, setPhotoRadius] = useState<number>(36);
  const [photoBorder, setPhotoBorder] = useState(false);

  // Interactive Stickers
  const [stickers, setStickers] = useState<StorySticker[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [canNativeShareFile, setCanNativeShareFile] = useState(false);

  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const dragStickerRef = useRef<{
    id: string;
    pointerId: number;
  } | null>(null);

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

  // Re-render base 9:16 card preview (without stickers so stickers can be dragged at 60fps on top!)
  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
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
      customCaption,
      customBgFrom,
      customBgTo,
      customAccent,
      customLightText,
      photoRadius,
      photoBorder,
      stickers: [], // Rendered live as draggable DOM overlay; baked into Canvas on export
    };

    const timer = window.setTimeout(() => {
      renderStoryCardCanvas(photo, opts)
        .then((canvas) => {
          if (cancelled) return;
          return new Promise<string>((resolve, reject) => {
            canvas.toBlob(
              (b) => {
                if (!b) return reject(new Error("render failed"));
                resolve(URL.createObjectURL(b));
              },
              "image/jpeg",
              0.88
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
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [
    photo,
    template,
    showPhotographer,
    showQrCode,
    showShortCode,
    customCaption,
    customBgFrom,
    customBgTo,
    customAccent,
    customLightText,
    photoRadius,
    photoBorder,
  ]);

  const addSticker = (preset: (typeof STICKER_PRESETS)[number]) => {
    const id = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    // Slightly stagger initial position so multiple stickers don't stack on top of each other
    const offset = (stickers.length % 5) * 0.05;
    const next: StorySticker = {
      id,
      kind: preset.kind,
      content: preset.content,
      bg: preset.bg,
      color: preset.color,
      x: Math.min(0.8, 0.38 + offset),
      y: Math.min(0.7, 0.28 + offset),
      scale: 1,
      rotation: stickers.length % 2 === 0 ? -6 : 6,
    };
    setStickers((prev) => [...prev, next]);
    setSelectedStickerId(id);
  };

  const updateSelectedSticker = (patch: Partial<StorySticker>) => {
    if (!selectedStickerId) return;
    setStickers((prev) =>
      prev.map((s) => (s.id === selectedStickerId ? { ...s, ...patch } : s))
    );
  };

  const removeSticker = (id: string) => {
    setStickers((prev) => prev.filter((s) => s.id !== id));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const handleStickerPointerDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    setSelectedStickerId(id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStickerRef.current = { id, pointerId: e.pointerId };
  };

  const handleStickerPointerMove = (e: React.PointerEvent) => {
    const st = dragStickerRef.current;
    if (!st || st.pointerId !== e.pointerId || !previewStageRef.current) return;
    const rect = previewStageRef.current.getBoundingClientRect();
    const nx = Math.min(0.94, Math.max(0.06, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.94, Math.max(0.06, (e.clientY - rect.top) / rect.height));
    setStickers((prev) =>
      prev.map((item) => (item.id === st.id ? { ...item, x: nx, y: ny } : item))
    );
  };

  const handleStickerPointerUp = (e: React.PointerEvent) => {
    const st = dragStickerRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStickerRef.current = null;
    if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    }
  };

  const buildFinalCanvas = async () => {
    if (!photo) throw new Error("no photo");
    return renderStoryCardCanvas(photo, {
      template,
      showPhotographer,
      showQrCode,
      showShortCode,
      customCaption,
      customBgFrom,
      customBgTo,
      customAccent,
      customLightText,
      photoRadius,
      photoBorder,
      stickers,
    });
  };

  const handleSavePng = async () => {
    if (!photo || exporting) return;
    setExporting(true);
    try {
      const finalCanvas = await buildFinalCanvas();
      const { blob, filename } = await canvasToStoryPngFile(finalCanvas, photo.short_code);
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
        detail: { template, stickers: stickers.length, method: "download" },
      });
    } catch {
      pushToast({ title: "ไม่สามารถบันทึกการ์ดได้", tone: "error" });
    } finally {
      setExporting(false);
    }
  };

  const handleShareStory = async () => {
    if (!photo || exporting) return;
    if (!canNativeShareFile) {
      await handleSavePng();
      return;
    }
    setExporting(true);
    try {
      const finalCanvas = await buildFinalCanvas();
      const { file } = await canvasToStoryPngFile(finalCanvas, photo.short_code);
      await navigator.share({
        title: `${photo.event.title} — ${photo.album.title}`,
        files: [file],
      });
      trackClientEvent("story_card_export", {
        targetType: "photo",
        targetId: photo.short_code,
        detail: { template, stickers: stickers.length, method: "native_share" },
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        // user cancelled
      } else {
        await handleSavePng();
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!photo) return;
    const url = `${window.location.origin}/p/${photo.short_code}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast({ title: "คัดลอกลิงก์ภาพแล้ว", description: url, tone: "success" });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกลิงก์ได้", tone: "error" });
    }
  };

  const selectedSticker = stickers.find((s) => s.id === selectedStickerId) ?? null;

  return (
    <AdaptiveSheet
      open={Boolean(photo)}
      onClose={onClose}
      title="การ์ดแชร์ลง IG Story (Studio)"
      subtitle="เลือก 10 เทมเพลต ตกแต่งสติกเกอร์ อิโมจิ และข้อความเองได้อิสระ (9:16)"
      widthClass="md:w-[500px] xl:w-[540px]"
      zIndexClass="z-[90]"
    >
      <div className="space-y-4">
        {/* Live 9:16 Interactive Preview Stage */}
        <div className="flex flex-col items-center">
          <div
            ref={previewStageRef}
            onClick={() => setSelectedStickerId(null)}
            className="relative aspect-[9/16] w-[224px] overflow-hidden rounded-[22px] border border-[var(--hairline)] bg-[var(--surface-subtle)] shadow-xl sm:w-[244px]"
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="ตัวอย่างการ์ด IG Story"
                draggable={false}
                className="pointer-events-none h-full w-full select-none object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-purple)]" />
                <span>กำลังสร้างการ์ด...</span>
              </div>
            )}

            {/* Draggable Stickers Layer */}
            {stickers.map((st) => {
              const isSelected = st.id === selectedStickerId;
              return (
                <div
                  key={st.id}
                  onPointerDown={(e) => handleStickerPointerDown(e, st.id)}
                  onPointerMove={handleStickerPointerMove}
                  onPointerUp={handleStickerPointerUp}
                  onPointerCancel={handleStickerPointerUp}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${st.x * 100}%`,
                    top: `${st.y * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${st.rotation}deg) scale(${st.scale})`,
                  }}
                  className={cn(
                    "absolute cursor-grab touch-none select-none active:cursor-grabbing",
                    isSelected && "rounded-xl ring-2 ring-white ring-offset-1 ring-offset-purple-600"
                  )}
                >
                  {st.kind === "emoji" ? (
                    <span className="block text-[26px] leading-none drop-shadow-md">
                      {st.content}
                    </span>
                  ) : (
                    <span
                      style={{ backgroundColor: st.bg || "#7c3aed", color: st.color || "#ffffff" }}
                      className="block whitespace-nowrap rounded-full border border-white/35 px-2.5 py-0.5 text-[9px] font-extrabold tracking-wide shadow-md"
                    >
                      {st.content}
                    </span>
                  )}
                </div>
              );
            })}

            {rendering && previewUrl && (
              <div className="pointer-events-none absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              </div>
            )}
          </div>

          {renderError && (
            <p className="mt-2 text-center text-xs text-[var(--accent-rose)]">{renderError}</p>
          )}

          {/* Selected Sticker Quick Controls */}
          {selectedSticker && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker({ scale: Math.max(0.5, +(selectedSticker.scale - 0.15).toFixed(2)) })
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                title="ย่อขนาด"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker({ scale: Math.min(2.2, +(selectedSticker.scale + 0.15).toFixed(2)) })
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                title="ขยายขนาด"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateSelectedSticker({ rotation: selectedSticker.rotation - 12 })}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                title="หมุนซ้าย"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateSelectedSticker({ rotation: selectedSticker.rotation + 12 })}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                title="หมุนขวา"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeSticker(selectedSticker.id)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                title="ลบสติกเกอร์นี้"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Studio Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-1 text-xs">
          <button
            type="button"
            onClick={() => setStudioTab("templates")}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors",
              studioTab === "templates"
                ? "bg-[var(--accent-purple)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>เทมเพลต (10)</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab("stickers")}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors",
              studioTab === "stickers"
                ? "bg-[var(--accent-purple)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            <Smile className="h-3.5 w-3.5" />
            <span>สติกเกอร์ ({stickers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab("customize")}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors",
              studioTab === "customize"
                ? "bg-[var(--accent-purple)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>ปรับแต่งเอง</span>
          </button>
        </div>

        {/* TAB 1: 10 Templates */}
        {studioTab === "templates" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STORY_TEMPLATES.map((t) => {
              const active = template === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTemplate(t.id);
                    if (t.id === "custom") setStudioTab("customize");
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border p-2.5 text-left transition-all",
                    active
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
                      : "border-[var(--hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]"
                  )}
                >
                  <span
                    style={{ background: t.swatch }}
                    className="h-7 w-7 shrink-0 rounded-full border border-white/25 shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {t.label}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">{t.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 2: Stickers & Emoji Stamps */}
        {studioTab === "stickers" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>แตะเพื่อเพิ่มลงบนการ์ด แล้วลากวางตำแหน่งที่ชอบได้เลย</span>
              {stickers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStickers([]);
                    setSelectedStickerId(null);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-rose)] hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>ล้างทั้งหมด</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
              {STICKER_PRESETS.filter((p) => p.kind === "emoji").map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => addSticker(p)}
                  className="flex h-11 items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-xl transition-transform hover:scale-105 active:scale-95"
                  title={p.label}
                >
                  {p.content}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STICKER_PRESETS.filter((p) => p.kind === "badge").map((p) => (
                <button
                  key={p.content}
                  type="button"
                  onClick={() => addSticker(p)}
                  style={{ backgroundColor: p.bg, color: p.color }}
                  className="rounded-full border border-white/25 px-3 py-1 text-[11px] font-extrabold tracking-wide shadow-sm transition-transform hover:scale-105 active:scale-95"
                >
                  {p.content}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Custom Caption, Colors, Frame & Details */}
        {studioTab === "customize" && (
          <div className="space-y-3 text-xs">
            {/* Custom Caption */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Type className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                <span>ข้อความแคปชันบนการ์ด (ไม่บังคับ)</span>
              </label>
              <input
                type="text"
                maxLength={42}
                value={customCaption}
                onChange={(e) => setCustomCaption(e.target.value)}
                placeholder="เช่น กีฬาสีปีนี้สุดมาก, ความทรงจำดี ๆ..."
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)]"
              />
            </div>

            {/* Custom Color Pickers */}
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>สีพื้นหลังและกรอบ (โหมดปรับแต่งเอง)</span>
                </span>
                {template !== "custom" && (
                  <button
                    type="button"
                    onClick={() => setTemplate("custom")}
                    className="rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]"
                  >
                    ใช้สีที่เลือก
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-2.5 py-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">สีบน</span>
                  <input
                    type="color"
                    value={customBgFrom}
                    onChange={(e) => {
                      setCustomBgFrom(e.target.value);
                      setTemplate("custom");
                    }}
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-2.5 py-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">สีล่าง</span>
                  <input
                    type="color"
                    value={customBgTo}
                    onChange={(e) => {
                      setCustomBgTo(e.target.value);
                      setTemplate("custom");
                    }}
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-2.5 py-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">สีป้าย</span>
                  <input
                    type="color"
                    value={customAccent}
                    onChange={(e) => {
                      setCustomAccent(e.target.value);
                      setTemplate("custom");
                    }}
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">มุมโค้ง:</span>
                  {[0, 24, 48].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setPhotoRadius(r)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[10px] font-medium",
                        photoRadius === r
                          ? "bg-[var(--accent-purple)] text-white"
                          : "bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                      )}
                    >
                      {r === 0 ? "เหลี่ยม" : r === 24 ? "กลาง" : "มน"}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPhotoBorder((v) => !v)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[10px] font-medium",
                      photoBorder
                        ? "bg-[var(--accent-purple)] text-white"
                        : "bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                    )}
                  >
                    กรอบขาว
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomLightText((v) => !v);
                      setTemplate("custom");
                    }}
                    className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-primary)]"
                  >
                    ตัวอักษร: {customLightText ? "สีขาว" : "สีดำ"}
                  </button>
                </div>
              </div>
            </div>

            {/* Metadata Toggles */}
            <div className="space-y-1.5">
              {[
                {
                  label: "เครดิตช่างภาพ และ @IG",
                  icon: User,
                  checked: showPhotographer,
                  toggle: () => setShowPhotographer((v) => !v),
                },
                {
                  label: "QR Code สแกนเปิดดูรูปต้นฉบับ",
                  icon: QrCode,
                  checked: showQrCode,
                  toggle: () => setShowQrCode((v) => !v),
                },
                {
                  label: "รหัสอ้างอิงรูปภาพ (#Code)",
                  icon: Hash,
                  checked: showShortCode,
                  toggle: () => setShowShortCode((v) => !v),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.toggle}
                    className="flex w-full items-center justify-between rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full transition-colors",
                        item.checked
                          ? "bg-[var(--accent-purple)] text-white"
                          : "border border-[var(--hairline)] bg-transparent"
                      )}
                    >
                      {item.checked && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Primary Export Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={exporting || rendering || !previewUrl}
            onClick={() => void handleShareStory()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent-purple)] to-indigo-500 px-5 text-xs font-semibold text-white shadow-lg shadow-purple-500/20 transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : canNativeShareFile ? (
              <Share2 className="h-4 w-4" />
            ) : (
              <InstagramIcon className="h-4 w-4" />
            )}
            <span>
              {canNativeShareFile ? "แชร์ลง IG Story / แอปอื่น" : "บันทึกการ์ดเพื่อโพสต์ลง IG Story"}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={exporting || rendering || !previewUrl}
              onClick={() => void handleSavePng()}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>บันทึกรูป PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>คัดลอกลิงก์</span>
            </button>
          </div>
        </div>
      </div>
    </AdaptiveSheet>
  );
}
