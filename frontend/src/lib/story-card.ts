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

import type { PhotoCard } from "@/types/api";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { generateQrMatrix } from "@/lib/qr-matrix";

export type StoryTemplateId =
  | "glass"
  | "editorial"
  | "fullbleed"
  | "polaroid"
  | "film"
  | "pastel_pink"
  | "pastel_sky"
  | "sunset"
  | "cyber"
  | "custom";

export interface StorySticker {
  id: string;
  kind: "emoji" | "badge";
  content: string;
  bg?: string;
  color?: string;
  /** Normalized 0..1 position on 1080x1920 card */
  x: number;
  y: number;
  /** Scale multiplier (default 1) */
  scale: number;
  /** Rotation in degrees (-45..45) */
  rotation: number;
}

export interface StoryCardOptions {
  template: StoryTemplateId;
  showPhotographer: boolean;
  showQrCode: boolean;
  showShortCode: boolean;
  customCaption?: string;
  customBgFrom?: string;
  customBgTo?: string;
  customAccent?: string;
  customLightText?: boolean;
  photoRadius?: number;
  photoBorder?: boolean;
  stickers?: StorySticker[];
}

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export const STORY_TEMPLATES: {
  id: StoryTemplateId;
  label: string;
  desc: string;
  swatch: string;
}[] = [
  { id: "glass", label: "กระจกม่วง", desc: "พื้นหลังเบลอสไตล์ Liquid Glass", swatch: "linear-gradient(135deg,#4c1d95,#1e1b4b)" },
  { id: "editorial", label: "คลีนสว่าง", desc: "กรอบการ์ดขาวมินิมอลอ่านชัด", swatch: "linear-gradient(135deg,#ffffff,#e4e4e7)" },
  { id: "fullbleed", label: "เต็มจอมืด", desc: "เน้นภาพใหญ่เต็มตาโทนเข้ม", swatch: "linear-gradient(135deg,#18181b,#09090b)" },
  { id: "polaroid", label: "โพลารอยด์", desc: "กรอบขาวสไตล์ฟิล์มโพลารอยด์", swatch: "linear-gradient(135deg,#fef3c7,#f5f5f4)" },
  { id: "film", label: "ฟิล์ม 35mm", desc: "ขอบฟิล์มรูหนามเตยพร้อมวันที่ส้ม", swatch: "linear-gradient(135deg,#27272a,#f59e0b)" },
  { id: "pastel_pink", label: "พาสเทลชมพู", desc: "โทนชมพูซากุระละมุนน่ารัก", swatch: "linear-gradient(135deg,#fbcfe8,#fde68a)" },
  { id: "pastel_sky", label: "พาสเทลฟ้า", desc: "โทนฟ้า-ม่วงลาเวนเดอร์สดใส", swatch: "linear-gradient(135deg,#bae6fd,#ddd6fe)" },
  { id: "sunset", label: "ซันเซ็ตส้ม", desc: "โทนพระอาทิตย์ตกอบอุ่น", swatch: "linear-gradient(135deg,#fb923c,#ec4899)" },
  { id: "cyber", label: "นีออนไซเบอร์", desc: "กริดมืดขอบแสงนีออนสุดเท่", swatch: "linear-gradient(135deg,#06b6d4,#7c3aed)" },
  { id: "custom", label: "ปรับแต่งเอง", desc: "เลือกสีพื้นหลังและกรอบเองอิสระ", swatch: "conic-gradient(#7c3aed,#ec4899,#f59e0b,#10b981,#3b82f6,#7c3aed)" },
];

export const STICKER_PRESETS: {
  kind: "emoji" | "badge";
  content: string;
  label: string;
  bg?: string;
  color?: string;
}[] = [
  { kind: "emoji", content: "\u2728", label: "Sparkles" },
  { kind: "emoji", content: "\u{1F49C}", label: "Purple Heart" },
  { kind: "emoji", content: "\u{1F525}", label: "Fire" },
  { kind: "emoji", content: "\u{1F380}", label: "Ribbon" },
  { kind: "emoji", content: "\u{1F451}", label: "Crown" },
  { kind: "emoji", content: "\u{1F4F8}", label: "Camera" },
  { kind: "emoji", content: "\u{1F3C6}", label: "Trophy" },
  { kind: "emoji", content: "\u{1F338}", label: "Blossom" },
  { kind: "emoji", content: "\u{1F98B}", label: "Butterfly" },
  { kind: "emoji", content: "\u{1F308}", label: "Rainbow" },
  { kind: "emoji", content: "\u{1F389}", label: "Party" },
  { kind: "emoji", content: "\u{1F60E}", label: "Cool" },
  { kind: "emoji", content: "\u{1FAF6}", label: "Heart Hands" },
  { kind: "emoji", content: "\u2B50", label: "Star" },
  { kind: "badge", content: "MEMORIES", label: "MEMORIES", bg: "#7c3aed", color: "#ffffff" },
  { kind: "badge", content: "BEST DAY", label: "BEST DAY", bg: "#ec4899", color: "#ffffff" },
  { kind: "badge", content: "SCGALLERY 2569", label: "SCGALLERY", bg: "#111827", color: "#fde047" },
  { kind: "badge", content: "CORE MEMORY", label: "CORE", bg: "#ffffff", color: "#18181b" },
  { kind: "badge", content: "SPORT DAY", label: "SPORT DAY", bg: "#f97316", color: "#ffffff" },
  { kind: "badge", content: "VIBE CHECK", label: "VIBE", bg: "#06b6d4", color: "#09090b" },
];

async function loadImageViaCorsFetch(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image decode failed"));
      img.src = objUrl;
    });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function loadSameOriginImage(path: string): Promise<HTMLImageElement | null> {
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Logo load failed"));
      img.src = path;
    });
  } catch {
    return null;
  }
}

function getResolvedFontStack(): string {
  if (typeof window !== "undefined" && document.body) {
    const computed = window.getComputedStyle(document.body).fontFamily;
    if (computed) return computed;
  }
  return '"IBM Plex Sans Thai", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

/**
 * Draws a cross-browser blurred cover background using multi-pass offscreen downscaling
 * so iOS Safari and Android Chrome produce identical buttery blur without ctx.filter quirks.
 */
function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  darkenAlpha: number
) {
  const tmpW = 72;
  const tmpH = 128;
  const off = document.createElement("canvas");
  off.width = tmpW;
  off.height = tmpH;
  const octx = off.getContext("2d");
  if (octx) {
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    const scale = Math.max(tmpW / img.naturalWidth, tmpH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    octx.drawImage(img, (tmpW - dw) / 2, (tmpH - dh) / 2, dw, dh);

    // Second blur pass via tiny intermediate buffer
    const off2 = document.createElement("canvas");
    off2.width = 24;
    off2.height = 42;
    const octx2 = off2.getContext("2d");
    if (octx2) {
      octx2.imageSmoothingEnabled = true;
      octx2.imageSmoothingQuality = "high";
      octx2.drawImage(off, 0, 0, off2.width, off2.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off2, -40, -40, w + 80, h + 80);
    } else {
      ctx.drawImage(off, -40, -40, w + 80, h + 80);
    }
  }

  ctx.fillStyle = `rgba(10, 10, 14, ${darkenAlpha})`;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(10, 10, 16, 0.42)");
  grad.addColorStop(0.45, "rgba(10, 10, 16, 0.14)");
  grad.addColorStop(1, "rgba(10, 10, 16, 0.72)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawQrBox(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  size: number,
  fg: string,
  bg: string,
  cornerRadius: number
) {
  const matrix = generateQrMatrix(url);
  const count = matrix.length;
  const quiet = Math.round(size * 0.09);
  const inner = size - quiet * 2;
  const cell = inner / count;

  ctx.save();
  roundedRectPath(ctx, x, y, size, size, cornerRadius);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.fillStyle = fg;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        const mx = x + quiet + c * cell;
        const my = y + quiet + r * cell;
        ctx.fillRect(mx, my, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.restore();
}

function drawCircularLogo(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  x: number,
  y: number,
  diameter: number,
  ringColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + diameter / 2, y + diameter / 2, diameter / 2, 0, Math.PI * 2);
  ctx.closePath();
  if (logo) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(logo, x, y, diameter, diameter);
    ctx.restore();
  } else {
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
  }
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function fitRect(srcW: number, srcH: number, maxW: number, maxH: number) {
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    w: Math.round(srcW * ratio),
    h: Math.round(srcH * ratio),
  };
}

export async function renderStoryCardCanvas(
  photo: PhotoCard,
  options: StoryCardOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageViaCorsFetch(photo.preview_url);
  } catch {
    img = await loadImageViaCorsFetch(photo.thumb_url);
  }
  const logo = await loadSameOriginImage("/logo.svg");

  const canvas = document.createElement("canvas");
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const fontStack = getResolvedFontStack();
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://gallery.example.org";
  const shareUrl = `${origin}/p/${photo.short_code}`;
  const dateText = formatThaiDateTime(photo.taken_at);
  const igHandle = photo.photographer.instagram_handle
    ? photo.photographer.instagram_handle.startsWith("@")
      ? photo.photographer.instagram_handle
      : `@${photo.photographer.instagram_handle}`
    : "";

  const isPortrait = img.naturalHeight >= img.naturalWidth;

  if (options.template === "glass") {
    // 1. Blurred photo backdrop + signature solid School purple top bar
    drawBlurredBackdrop(ctx, img, STORY_WIDTH, STORY_HEIGHT, 0.52);

    ctx.fillStyle = "#7c3aed";
    ctx.fillRect(0, 0, STORY_WIDTH, 10);

    // 2. Top Brand Header
    drawCircularLogo(ctx, logo, 68, 72, 74, "rgba(255,255,255,0.28)");
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 30px ${fontStack}`;
    ctx.fillText("SCGALLERY SC GALLERY", 162, 105);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `500 22px ${fontStack}`;
    ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School)", 162, 138);

    if (options.showShortCode) {
      const codeLabel = `#${photo.short_code}`;
      ctx.font = `600 24px ${fontStack}`;
      const badgeW = Math.max(150, ctx.measureText(codeLabel).width + 44);
      const badgeX = STORY_WIDTH - 68 - badgeW;
      roundedRectPath(ctx, badgeX, 82, badgeW, 54, 27);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(codeLabel, badgeX + badgeW / 2, 117);
      ctx.textAlign = "left";
    }

    // 3. Center Framed Photo (adaptive for portrait vs landscape)
    const stageTop = 196;
    const stageBottom = 1396;
    const stageMaxW = 948;
    const stageMaxH = isPortrait ? stageBottom - stageTop : 860;
    const fitted = fitRect(img.naturalWidth, img.naturalHeight, stageMaxW, stageMaxH);
    const frameX = Math.round((STORY_WIDTH - fitted.w) / 2);
    const frameY = Math.round(stageTop + (stageBottom - stageTop - fitted.h) / 2);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 54;
    ctx.shadowOffsetY = 24;
    roundedRectPath(ctx, frameX, frameY, fitted.w, fitted.h, 36);
    ctx.fillStyle = "#111116";
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, frameX, frameY, fitted.w, fitted.h, 36);
    ctx.clip();
    ctx.drawImage(img, frameX, frameY, fitted.w, fitted.h);
    ctx.restore();

    roundedRectPath(ctx, frameX, frameY, fitted.w, fitted.h, 36);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Bottom Liquid Glass Info Card
    const cardX = 64;
    const cardY = 1446;
    const cardW = STORY_WIDTH - 128;
    const cardH = 336;

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
    ctx.fillStyle = "rgba(18, 18, 24, 0.78)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const qrSize = 200;
    const textMaxW = options.showQrCode ? cardW - qrSize - 108 : cardW - 88;
    const tx = cardX + 44;

    // Event Pill
    ctx.font = `600 24px ${fontStack}`;
    const eventText = truncateText(ctx, photo.event.title, textMaxW - 36);
    const evPillW = Math.min(textMaxW, ctx.measureText(eventText).width + 38);
    roundedRectPath(ctx, tx, cardY + 38, evPillW, 46, 23);
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(eventText, tx + 19, cardY + 69);

    // Album Title
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 40px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.album.title, textMaxW), tx, cardY + 144);

    // Date line
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `500 24px ${fontStack}`;
    ctx.fillText(truncateText(ctx, dateText, textMaxW), tx, cardY + 188);

    // Photographer Credit
    if (options.showPhotographer) {
      ctx.fillStyle = "rgba(255,255,255,0.58)";
      ctx.font = `500 22px ${fontStack}`;
      ctx.fillText("PHOTO BY", tx, cardY + 244);

      ctx.fillStyle = "#ffffff";
      ctx.font = `600 28px ${fontStack}`;
      const creditLine = igHandle
        ? `${photo.photographer.display_name}  •  ${igHandle}`
        : photo.photographer.display_name;
      ctx.fillText(truncateText(ctx, creditLine, textMaxW), tx, cardY + 286);
    }

    // QR Code on right of glass card
    if (options.showQrCode) {
      const qrX = cardX + cardW - qrSize - 40;
      const qrY = cardY + 46;
      drawQrBox(ctx, shareUrl, qrX, qrY, qrSize, "#111116", "#ffffff", 22);
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.font = `500 20px ${fontStack}`;
      ctx.textAlign = "center";
      ctx.fillText("สแกนดูรูปต้นฉบับ", qrX + qrSize / 2, qrY + qrSize + 34);
      ctx.textAlign = "left";
    }

    // Footer Domain
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = `600 24px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.fillText("gallery.example.org   •   IG @your_organization_ig", STORY_WIDTH / 2, 1852);
    ctx.textAlign = "left";
  } else if (options.template === "editorial") {
    // Clean Apple Editorial Light Template
    ctx.fillStyle = "#f5f5f7";
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Subtle micro-dot texture
    ctx.fillStyle = "rgba(109, 40, 217, 0.06)";
    for (let dy = 36; dy < STORY_HEIGHT; dy += 36) {
      for (let dx = 36; dx < STORY_WIDTH; dx += 36) {
        ctx.fillRect(dx, dy, 3, 3);
      }
    }

    // Solid 10px purple top bar
    ctx.fillStyle = "#6d28d9";
    ctx.fillRect(0, 0, STORY_WIDTH, 10);

    // Outer white editorial card
    const cardX = 56;
    const cardY = 82;
    const cardW = STORY_WIDTH - 112;
    const cardH = 1660;

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.09)";
    ctx.shadowBlur = 44;
    ctx.shadowOffsetY = 18;
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, 44);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    roundedRectPath(ctx, cardX, cardY, cardW, cardH, 44);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.07)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner photo area
    const pad = 42;
    const photoAreaX = cardX + pad;
    const photoAreaY = cardY + pad;
    const photoAreaW = cardW - pad * 2;
    const photoAreaH = isPortrait ? 1140 : 960;

    // Subtle neutral backdrop behind landscape photo inside editorial frame
    roundedRectPath(ctx, photoAreaX, photoAreaY, photoAreaW, photoAreaH, 28);
    ctx.fillStyle = "#141418";
    ctx.fill();

    const fitted = fitRect(img.naturalWidth, img.naturalHeight, photoAreaW, photoAreaH);
    const fx = Math.round(photoAreaX + (photoAreaW - fitted.w) / 2);
    const fy = Math.round(photoAreaY + (photoAreaH - fitted.h) / 2);

    ctx.save();
    roundedRectPath(ctx, photoAreaX, photoAreaY, photoAreaW, photoAreaH, 28);
    ctx.clip();
    if (!isPortrait) {
      drawBlurredBackdrop(ctx, img, STORY_WIDTH, STORY_HEIGHT, 0.35);
    }
    ctx.drawImage(img, fx, fy, fitted.w, fitted.h);
    ctx.restore();

    // Info block below photo inside card
    const infoTop = photoAreaY + photoAreaH + 54;
    const infoX = cardX + pad;
    const qrSize = 204;
    const textMaxW = options.showQrCode ? photoAreaW - qrSize - 44 : photoAreaW;

    ctx.fillStyle = "#6d28d9";
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.event.title.toUpperCase(), textMaxW), infoX, infoTop);

    ctx.fillStyle = "#1d1d1f";
    ctx.font = `700 44px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.album.title, textMaxW), infoX, infoTop + 60);

    ctx.fillStyle = "#595962";
    ctx.font = `500 25px ${fontStack}`;
    const metaLine = options.showShortCode
      ? `${dateText}   •   #${photo.short_code}`
      : dateText;
    ctx.fillText(truncateText(ctx, metaLine, textMaxW), infoX, infoTop + 110);

    if (options.showPhotographer) {
      const creditY = infoTop + 178;
      ctx.fillStyle = "#595962";
      ctx.font = `600 22px ${fontStack}`;
      ctx.fillText("ช่างภาพ", infoX, creditY);

      ctx.fillStyle = "#1d1d1f";
      ctx.font = `700 30px ${fontStack}`;
      const creditText = igHandle
        ? `${photo.photographer.display_name} (${igHandle})`
        : photo.photographer.display_name;
      ctx.fillText(truncateText(ctx, creditText, textMaxW), infoX, creditY + 42);
    }

    if (options.showQrCode) {
      const qrX = cardX + cardW - pad - qrSize;
      const qrY = infoTop - 16;
      drawQrBox(ctx, shareUrl, qrX, qrY, qrSize, "#1d1d1f", "#f5f5f7", 20);
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      ctx.lineWidth = 2;
      roundedRectPath(ctx, qrX, qrY, qrSize, qrSize, 20);
      ctx.stroke();

      ctx.fillStyle = "#595962";
      ctx.font = `600 20px ${fontStack}`;
      ctx.textAlign = "center";
      ctx.fillText("สแกนดูรูปเต็ม", qrX + qrSize / 2, qrY + qrSize + 34);
      ctx.textAlign = "left";
    }

    // Bottom Brand Strip inside card
    const dividerY = cardY + cardH - 122;
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    ctx.fillRect(infoX, dividerY, photoAreaW, 2);

    drawCircularLogo(ctx, logo, infoX, dividerY + 26, 68, "rgba(0,0,0,0.12)");
    ctx.fillStyle = "#1d1d1f";
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText("SC Photo Gallery", infoX + 86, dividerY + 56);
    ctx.fillStyle = "#595962";
    ctx.font = `500 22px ${fontStack}`;
    ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School)  •  @your_organization_ig", infoX + 86, dividerY + 88);

    // Outer bottom domain text
    ctx.fillStyle = "#595962";
    ctx.font = `600 25px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.fillText("gallery.example.org", STORY_WIDTH / 2, 1834);
    ctx.textAlign = "left";
  } else if (options.template === "fullbleed") {
    // Full-Bleed Dark Editorial Template
    drawBlurredBackdrop(ctx, img, STORY_WIDTH, STORY_HEIGHT, 0.32);

    if (isPortrait) {
      // Edge-to-edge cover for portrait photos
      const scale = Math.max(STORY_WIDTH / img.naturalWidth, STORY_HEIGHT / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (STORY_WIDTH - dw) / 2, (STORY_HEIGHT - dh) / 2, dw, dh);
    } else {
      // Full-width crisp placement for landscape photos so subjects aren't cropped out
      const dw = STORY_WIDTH;
      const dh = Math.round((img.naturalHeight / img.naturalWidth) * dw);
      const dy = Math.round((STORY_HEIGHT - dh) / 2) - 40;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 48;
      ctx.drawImage(img, 0, dy, dw, dh);
      ctx.restore();
    }

    // Clean top & bottom readability scrims
    const topGrad = ctx.createLinearGradient(0, 0, 0, 340);
    topGrad.addColorStop(0, "rgba(0,0,0,0.72)");
    topGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, STORY_WIDTH, 340);

    const botGrad = ctx.createLinearGradient(0, STORY_HEIGHT - 620, 0, STORY_HEIGHT);
    botGrad.addColorStop(0, "rgba(0,0,0,0)");
    botGrad.addColorStop(0.45, "rgba(0,0,0,0.68)");
    botGrad.addColorStop(1, "rgba(0,0,0,0.92)");
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, STORY_HEIGHT - 620, STORY_WIDTH, 620);

    // Top 10px purple accent + minimal brand pill
    ctx.fillStyle = "#7c3aed";
    ctx.fillRect(0, 0, STORY_WIDTH, 10);

    drawCircularLogo(ctx, logo, 64, 72, 68, "rgba(255,255,255,0.35)");
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText("SCGALLERY SC GALLERY", 150, 104);
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `500 21px ${fontStack}`;
    ctx.fillText("gallery.example.org", 150, 134);

    // Bottom minimal editorial metadata
    const pad = 64;
    const qrSize = 188;
    const textMaxW = options.showQrCode ? STORY_WIDTH - pad * 2 - qrSize - 40 : STORY_WIDTH - pad * 2;
    const baseY = 1600;

    ctx.fillStyle = "#c4b5fd";
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.event.title, textMaxW), pad, baseY);

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 46px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.album.title, textMaxW), pad, baseY + 60);

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `500 24px ${fontStack}`;
    const sub = options.showShortCode ? `${dateText}  •  #${photo.short_code}` : dateText;
    ctx.fillText(truncateText(ctx, sub, textMaxW), pad, baseY + 108);

    if (options.showPhotographer) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 27px ${fontStack}`;
      const credit = igHandle
        ? `Photo by ${photo.photographer.display_name}  •  ${igHandle}`
        : `Photo by ${photo.photographer.display_name}`;
      ctx.fillText(truncateText(ctx, credit, textMaxW), pad, baseY + 160);
    }

    if (options.showQrCode) {
      const qrX = STORY_WIDTH - pad - qrSize;
      const qrY = baseY - 12;
      drawQrBox(ctx, shareUrl, qrX, qrY, qrSize, "#111116", "#ffffff", 22);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `500 19px ${fontStack}`;
      ctx.textAlign = "center";
      ctx.fillText("สแกนดูรูปเต็ม", qrX + qrSize / 2, qrY + qrSize + 30);
      ctx.textAlign = "left";
    }

    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `500 22px ${fontStack}`;
    ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School)  •  @your_organization_ig", pad, 1852);
  } else {
    // =========================================================================
    // EXTENDED STUDIO TEMPLATES (polaroid, film, pastel_pink, pastel_sky, sunset, cyber, custom)
    // =========================================================================
    const tpl = options.template;
    let bgFrom = "#fbcfe8";
    let bgTo = "#fde68a";
    let accent = "#ec4899";
    let isDarkBg = false;
    let frameBg = "#ffffff";
    let textPrimary = "#18181b";
    let textSecondary = "#52525b";

    if (tpl === "polaroid") {
      bgFrom = "#f5f5f4";
      bgTo = "#e7e5e4";
      accent = "#7c3aed";
      isDarkBg = false;
    } else if (tpl === "film") {
      bgFrom = "#121215";
      bgTo = "#09090b";
      accent = "#f59e0b";
      isDarkBg = true;
      frameBg = "#18181b";
      textPrimary = "#fafafa";
      textSecondary = "#a1a1aa";
    } else if (tpl === "pastel_sky") {
      bgFrom = "#bae6fd";
      bgTo = "#ddd6fe";
      accent = "#6366f1";
      isDarkBg = false;
    } else if (tpl === "sunset") {
      bgFrom = "#fb923c";
      bgTo = "#db2777";
      accent = "#fef08a";
      isDarkBg = true;
      frameBg = "rgba(24,24,27,0.48)";
      textPrimary = "#ffffff";
      textSecondary = "rgba(255,255,255,0.85)";
    } else if (tpl === "cyber") {
      bgFrom = "#09090f";
      bgTo = "#1e1b4b";
      accent = "#22d3ee";
      isDarkBg = true;
      frameBg = "rgba(15,23,42,0.78)";
      textPrimary = "#f8fafc";
      textSecondary = "#94a3b8";
    } else if (tpl === "custom") {
      bgFrom = options.customBgFrom || "#4c1d95";
      bgTo = options.customBgTo || "#0f172a";
      accent = options.customAccent || "#a855f7";
      isDarkBg = options.customLightText !== false;
      frameBg = isDarkBg ? "rgba(15,15,24,0.68)" : "rgba(255,255,255,0.92)";
      textPrimary = isDarkBg ? "#ffffff" : "#18181b";
      textSecondary = isDarkBg ? "rgba(255,255,255,0.78)" : "#52525b";
    }

    // Background Gradient
    const grad = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
    grad.addColorStop(0, bgFrom);
    grad.addColorStop(1, bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Special decor for Cyber grid
    if (tpl === "cyber") {
      ctx.strokeStyle = "rgba(34,211,238,0.12)";
      ctx.lineWidth = 2;
      for (let gx = 0; gx <= STORY_WIDTH; gx += 72) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, STORY_HEIGHT);
        ctx.stroke();
      }
      for (let gy = 0; gy <= STORY_HEIGHT; gy += 72) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(STORY_WIDTH, gy);
        ctx.stroke();
      }
    }

    // Special decor for 35mm Film sprocket holes
    if (tpl === "film") {
      ctx.fillStyle = "#27272a";
      for (let sy = 56; sy < STORY_HEIGHT - 40; sy += 96) {
        roundedRectPath(ctx, 24, sy, 34, 52, 8);
        ctx.fill();
        roundedRectPath(ctx, STORY_WIDTH - 58, sy, 34, 52, 8);
        ctx.fill();
      }
    }

    // Top Header
    const padX = tpl === "film" ? 92 : 68;
    drawCircularLogo(ctx, logo, padX, 74, 68, isDarkBg ? "rgba(255,255,255,0.28)" : "rgba(0,0,0,0.12)");
    ctx.fillStyle = textPrimary;
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText("SCGALLERY SC GALLERY", padX + 86, 104);
    ctx.fillStyle = textSecondary;
    ctx.font = `500 21px ${fontStack}`;
    ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School)", padX + 86, 134);

    if (options.showShortCode) {
      const code = `#${photo.short_code}`;
      ctx.font = `600 22px ${fontStack}`;
      const cw = ctx.measureText(code).width + 38;
      roundedRectPath(ctx, STORY_WIDTH - padX - cw, 82, cw, 48, 24);
      ctx.fillStyle = isDarkBg ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)";
      ctx.fill();
      ctx.fillStyle = textPrimary;
      ctx.fillText(code, STORY_WIDTH - padX - cw + 19, 114);
    }

    // Main Photo Frame
    const cardX = padX;
    const cardY = 186;
    const cardW = STORY_WIDTH - padX * 2;
    const cardH = tpl === "polaroid" ? 1180 : 1120;
    const radius = typeof options.photoRadius === "number" ? options.photoRadius : tpl === "polaroid" ? 16 : 36;

    // Polaroid outer white paper frame
    if (tpl === "polaroid") {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.18)";
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 20;
      roundedRectPath(ctx, cardX - 18, cardY - 18, cardW + 36, cardH + 170, 22);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
      // Cute translucent masking tape at top center
      ctx.save();
      ctx.translate(STORY_WIDTH / 2, cardY - 18);
      ctx.rotate(-0.04);
      ctx.fillStyle = "rgba(253, 224, 71, 0.55)";
      ctx.fillRect(-110, -24, 220, 48);
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = tpl === "cyber" ? "rgba(34,211,238,0.35)" : "rgba(0,0,0,0.28)";
    ctx.shadowBlur = tpl === "cyber" ? 44 : 36;
    ctx.shadowOffsetY = 16;
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = "#0a0a0d";
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.clip();
    const imgScale = Math.max(cardW / img.naturalWidth, cardH / img.naturalHeight);
    const drawW = img.naturalWidth * imgScale;
    const drawH = img.naturalHeight * imgScale;
    ctx.drawImage(img, cardX + (cardW - drawW) / 2, cardY + (cardH - drawH) / 2, drawW, drawH);
    ctx.restore();

    if (options.photoBorder || tpl === "cyber") {
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
      ctx.strokeStyle = tpl === "cyber" ? "#22d3ee" : "#ffffff";
      ctx.lineWidth = tpl === "cyber" ? 6 : 10;
      ctx.stroke();
    }

    // Retro 35mm Amber Date Stamp on bottom-right of photo
    if (tpl === "film") {
      ctx.save();
      ctx.fillStyle = "#fb923c";
      ctx.shadowColor = "rgba(251,146,60,0.75)";
      ctx.shadowBlur = 12;
      ctx.font = `700 32px monospace`;
      ctx.textAlign = "right";
      ctx.fillText(dateText, cardX + cardW - 28, cardY + cardH - 30);
      ctx.restore();
      ctx.textAlign = "left";
    }

    // Metadata Footer Card
    const metaY = tpl === "polaroid" ? cardY + cardH + 188 : cardY + cardH + 46;
    const metaH = tpl === "polaroid" ? 290 : 340;
    roundedRectPath(ctx, cardX, metaY, cardW, metaH, 32);
    ctx.fillStyle = frameBg;
    ctx.fill();

    const qrSize = 176;
    const innerPad = 36;
    const textMaxW = options.showQrCode ? cardW - innerPad * 2 - qrSize - 32 : cardW - innerPad * 2;

    // Event Pill
    ctx.font = `700 22px ${fontStack}`;
    const evLabel = truncateText(ctx, photo.event.title, textMaxW - 36);
    const evW = ctx.measureText(evLabel).width + 36;
    roundedRectPath(ctx, cardX + innerPad, metaY + 34, evW, 42, 21);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = tpl === "sunset" || tpl === "cyber" ? "#09090b" : "#ffffff";
    ctx.fillText(evLabel, cardX + innerPad + 18, metaY + 62);

    ctx.fillStyle = textPrimary;
    ctx.font = `700 38px ${fontStack}`;
    ctx.fillText(truncateText(ctx, photo.album.title, textMaxW), cardX + innerPad, metaY + 124);

    ctx.fillStyle = textSecondary;
    ctx.font = `500 22px ${fontStack}`;
    ctx.fillText(truncateText(ctx, dateText, textMaxW), cardX + innerPad, metaY + 162);

    if (options.showPhotographer) {
      ctx.fillStyle = textPrimary;
      ctx.font = `600 24px ${fontStack}`;
      const credit = igHandle
        ? `Photo by ${photo.photographer.display_name} (${igHandle})`
        : `Photo by ${photo.photographer.display_name}`;
      ctx.fillText(truncateText(ctx, credit, textMaxW), cardX + innerPad, metaY + 214);
    }

    if (options.showQrCode) {
      const qrX = cardX + cardW - innerPad - qrSize;
      const qrY = metaY + (metaH - qrSize) / 2 - 10;
      drawQrBox(ctx, shareUrl, qrX, qrY, qrSize, "#111116", "#ffffff", 20);
      ctx.fillStyle = textSecondary;
      ctx.font = `500 18px ${fontStack}`;
      ctx.textAlign = "center";
      ctx.fillText("สแกนดูรูปเต็ม", qrX + qrSize / 2, qrY + qrSize + 26);
      ctx.textAlign = "left";
    }

    ctx.fillStyle = textSecondary;
    ctx.font = `500 21px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.fillText("gallery.example.org  •  IG @your_organization_ig", STORY_WIDTH / 2, 1868);
    ctx.textAlign = "left";
  }

  // =========================================================================
  // OPTIONAL CUSTOM CAPTION PILL
  // =========================================================================
  const caption = (options.customCaption || "").trim();
  if (caption) {
    ctx.save();
    ctx.font = `700 34px ${fontStack}`;
    const safeCap = truncateText(ctx, caption, STORY_WIDTH - 180);
    const tw = ctx.measureText(safeCap).width;
    const pillW = tw + 64;
    const pillH = 74;
    const px = (STORY_WIDTH - pillW) / 2;
    const py = 1320;
    ctx.shadowColor = "rgba(0,0,0,0.32)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundedRectPath(ctx, px, py, pillW, pillH, 37);
    ctx.fillStyle = "rgba(17, 17, 22, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(safeCap, STORY_WIDTH / 2, py + pillH / 2 + 2);
    ctx.restore();
  }

  // =========================================================================
  // INTERACTIVE STICKERS & EMOJI STAMPS LAYER
  // =========================================================================
  if (options.stickers && options.stickers.length > 0) {
    for (const st of options.stickers) {
      ctx.save();
      const sx = st.x * STORY_WIDTH;
      const sy = st.y * STORY_HEIGHT;
      ctx.translate(sx, sy);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.scale(st.scale, st.scale);

      if (st.kind === "emoji") {
        ctx.shadowColor = "rgba(0,0,0,0.28)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        ctx.font = `108px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(st.content, 0, 0);
      } else {
        ctx.font = `800 34px ${fontStack}`;
        const bw = ctx.measureText(st.content).width + 54;
        const bh = 68;
        ctx.shadowColor = "rgba(0,0,0,0.28)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 8;
        roundedRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 34);
        ctx.fillStyle = st.bg || "#7c3aed";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = st.color || "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(st.content, 0, 2);
      }
      ctx.restore();
    }
  }

  return canvas;
}

export async function canvasToStoryPngFile(
  canvas: HTMLCanvasElement,
  shortCode: string
): Promise<{ blob: Blob; file: File; filename: string }> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("ไม่สามารถแปลงรูปการ์ดได้"));
      },
      "image/png",
      1.0
    );
  });
  const filename = `SCGALLERY-STORY-${shortCode}.png`;
  const file = new File([blob], filename, { type: "image/png" });
  return { blob, file, filename };
}
