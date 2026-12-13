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

import type { UserWrappedStats } from "@/types/api";
import { generateQrMatrix } from "@/lib/qr-matrix";

const W = 1080;
const H = 1920;

async function loadCorsImg(url: string): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-cache" });
    if (!res.ok) return null;
    const blob = await res.blob();
    const obj = URL.createObjectURL(blob);
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("decode failed"));
        img.src = obj;
      });
    } finally {
      URL.revokeObjectURL(obj);
    }
  } catch {
    return null;
  }
}

async function loadSameOrigin(path: string): Promise<HTMLImageElement | null> {
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("logo failed"));
      img.src = path;
    });
  } catch {
    return null;
  }
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function trunc(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}...`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s}...`;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawQr(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const matrix = generateQrMatrix(url);
  const count = matrix.length;
  const quiet = Math.round(size * 0.09);
  const cell = (size - quiet * 2) / count;
  ctx.save();
  roundedRect(ctx, x, y, size, size, 20);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.fillStyle = "#111116";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(x + quiet + c * cell, y + quiet + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.restore();
}

export async function renderWrappedStoryCanvas(stats: UserWrappedStats): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const [logo, ...loadedPhotos] = await Promise.all([
    loadSameOrigin("/logo.svg"),
    ...stats.highlight_photos.slice(0, 3).map((hp) => loadCorsImg(hp.thumb_url)),
  ]);
  const validPhotos = loadedPhotos.filter((x): x is HTMLImageElement => Boolean(x));

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const fontStack =
    typeof window !== "undefined" && document.body
      ? window.getComputedStyle(document.body).fontFamily
      : '"IBM Plex Sans Thai", "Inter", sans-serif';

  // 1. Clean Dark Precision Background + Bayer Dot Texture
  ctx.fillStyle = "#0b0b10";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(124, 58, 237, 0.14)";
  for (let y = 32; y < H; y += 32) {
    for (let x = 32; x < W; x += 32) {
      if ((x + y) % 64 === 0) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }

  // Signature solid 12px School purple top bar
  ctx.fillStyle = "#7c3aed";
  ctx.fillRect(0, 0, W, 12);

  // 2. Top Brand Row
  ctx.save();
  ctx.beginPath();
  ctx.arc(106, 114, 40, 0, Math.PI * 2);
  ctx.closePath();
  if (logo) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(logo, 66, 74, 80, 80);
    ctx.restore();
  } else {
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#c4b5fd";
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText(`SCGALLERY WRAPPED ${stats.year_be}`, 168, 108);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `500 22px ${fontStack}`;
  ctx.fillText("สรุปความทรงจำคลังภาพ สภานักเรียนโรงเรียนของคุณ (Your School)", 168, 142);

  // 3. Student Identity & Persona Card
  const pad = 64;
  const fullW = W - pad * 2;
  roundedRect(ctx, pad, 206, fullW, 336, 40);
  ctx.fillStyle = "#161620";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Solid purple accent pill for persona
  ctx.font = `700 24px ${fontStack}`;
  const badgeText =
    stats.top_percentile > 0 && stats.top_percentile <= 50
      ? `TOP ${stats.top_percentile}% ACTIVE STUDENT`
      : "MY MEMORY RECAP";
  const bw = Math.min(fullW - 88, ctx.measureText(badgeText).width + 44);
  roundedRect(ctx, pad + 44, 248, bw, 46, 23);
  ctx.fillStyle = "#7c3aed";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(badgeText, pad + 66, 279);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 50px ${fontStack}`;
  ctx.fillText(trunc(ctx, stats.display_name, fullW - 88), pad + 44, 360);

  const subIdentity = [stats.class_room, stats.study_plan].filter(Boolean).join("  •  ");
  if (subIdentity) {
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `500 26px ${fontStack}`;
    ctx.fillText(trunc(ctx, subIdentity, fullW - 88), pad + 44, 408);
  }

  ctx.fillStyle = "#c4b5fd";
  ctx.font = `700 34px ${fontStack}`;
  ctx.fillText(trunc(ctx, `สไตล์ของคุณ: ${stats.persona_title}`, fullW - 88), pad + 44, 474);
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.font = `400 23px ${fontStack}`;
  ctx.fillText(trunc(ctx, stats.persona_subtitle, fullW - 88), pad + 44, 514);

  // 4. 3 Big Stat Tiles
  const tileGap = 24;
  const tileW = Math.floor((fullW - tileGap * 2) / 3);
  const tileY = 576;
  const tileH = 224;
  const statTiles = [
    { label: "ดาวน์โหลดภาพ", value: stats.total_downloads.toLocaleString("th-TH"), accent: "#7c3aed" },
    { label: "กดถูกใจ (หัวใจ)", value: stats.total_likes.toLocaleString("th-TH"), accent: "#e11d74" },
    { label: "รายการโปรด", value: stats.total_favorites.toLocaleString("th-TH"), accent: "#f59e0b" },
  ];

  statTiles.forEach((st, idx) => {
    const tx = pad + idx * (tileW + tileGap);
    roundedRect(ctx, tx, tileY, tileW, tileH, 32);
    ctx.fillStyle = "#161620";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.11)";
    ctx.lineWidth = 2;
    ctx.stroke();

    roundedRect(ctx, tx + 28, tileY + 28, 56, 8, 4);
    ctx.fillStyle = st.accent;
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 68px ${fontStack}`;
    ctx.fillText(st.value, tx + 28, tileY + 132);

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `600 24px ${fontStack}`;
    ctx.fillText(st.label, tx + 28, tileY + 186);
  });

  // 5. Top Event + Top Photographer + Peak Time Card
  const detailY = 834;
  const detailH = 382;
  roundedRect(ctx, pad, detailY, fullW, detailH, 36);
  ctx.fillStyle = "#161620";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.11)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows: { label: string; value: string; sub?: string }[] = [
    {
      label: "กิจกรรมที่อินที่สุด",
      value: stats.top_event ? stats.top_event.title : "รอคุณร่วมบันทึกความทรงจำ",
      sub: stats.top_event ? `มีส่วนร่วม ${stats.top_event.count.toLocaleString("th-TH")} ครั้ง` : undefined,
    },
    {
      label: "ช่างภาพคนโปรด",
      value: stats.top_photographer ? stats.top_photographer.display_name : "ทีมช่างภาพสภานักเรียน",
      sub: stats.top_photographer?.instagram_handle
        ? `IG ${stats.top_photographer.instagram_handle}`
        : undefined,
    },
    {
      label: "ช่วงเวลาที่เข้าส่องบ่อยสุด",
      value: stats.has_peak_hour
        ? `${String(stats.peak_hour).padStart(2, "0")}:00 – ${String(stats.peak_hour).padStart(2, "0")}:59 น.`
        : "ทุกช่วงเวลา",
      sub:
        stats.active_days > 0
          ? `เข้ามาดูคลังภาพทั้งหมด ${stats.active_days.toLocaleString("th-TH")} วัน`
          : undefined,
    },
  ];

  rows.forEach((row, i) => {
    const ry = detailY + 58 + i * 114;
    if (i > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(pad + 40, ry - 36, fullW - 80, 2);
    }
    ctx.fillStyle = "#c4b5fd";
    ctx.font = `600 22px ${fontStack}`;
    ctx.fillText(row.label, pad + 40, ry);

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 34px ${fontStack}`;
    ctx.fillText(trunc(ctx, row.value, fullW - 80), pad + 40, ry + 44);

    if (row.sub) {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.font = `500 22px ${fontStack}`;
      ctx.textAlign = "right";
      ctx.fillText(trunc(ctx, row.sub, 380), pad + fullW - 40, ry);
      ctx.textAlign = "left";
    }
  });

  // 6. Highlight Photo Collage Strip (up to 3 photos)
  const stripY = 1252;
  const stripH = 290;
  if (validPhotos.length > 0) {
    const gap = 20;
    const count = validPhotos.length;
    const pw = Math.floor((fullW - gap * (count - 1)) / count);
    validPhotos.forEach((img, idx) => {
      const px = pad + idx * (pw + gap);
      drawCoverImage(ctx, img, px, stripY, pw, stripH, 28);
      roundedRect(ctx, px, stripY, pw, stripH, 28);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  } else {
    roundedRect(ctx, pad, stripY, fullW, stripH, 32);
    ctx.fillStyle = "#161620";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = `600 28px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.fillText("กดถูกใจและบันทึกรูปภาพ เพื่อสร้างคอลลาจความทรงจำของคุณ", W / 2, stripY + 154);
    ctx.textAlign = "left";
  }

  // 7. Bottom Footer with QR Code
  const footY = 1584;
  roundedRect(ctx, pad, footY, fullW, 224, 34);
  ctx.fillStyle = "#161620";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrSize = 168;
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://gallery.example.org";
  drawQr(ctx, `${origin}/wrapped`, pad + fullW - qrSize - 28, footY + 28, qrSize);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 32px ${fontStack}`;
  ctx.fillText("ดู Year-End Wrapped ของคุณ", pad + 38, footY + 84);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `500 24px ${fontStack}`;
  ctx.fillText("สแกน QR Code หรือเข้าสู่ระบบด้วย @school.example.edu", pad + 38, footY + 128);
  ctx.fillStyle = "#c4b5fd";
  ctx.font = `600 24px ${fontStack}`;
  ctx.fillText("gallery.example.org/wrapped  •  @your_organization_ig", pad + 38, footY + 174);

  return canvas;
}
