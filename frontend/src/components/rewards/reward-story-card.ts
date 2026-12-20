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
export type RewardTier = "bronze" | "silver" | "gold" | "diamond" | "mythic";

export interface RewardStoryCardInput {
  emoji: string;
  title: string;
  subtitle: string;
  tier: RewardTier;
  holderName: string;
  rankText?: string; // e.g. "คนที่ #4 ที่ได้รับรางวัลนี้"
  rarityText?: string; // e.g. "ความหายาก 2.4%"
  metricSummary?: string; // e.g. "ดูรูปสะสม 5,120 รูป"
  isAdminAward?: boolean;
}

const TIER_PALETTES: Record<
  RewardTier,
  { bg1: string; bg2: string; bg3: string; ring1: string; ring2: string; label: string; badgeBg: string }
> = {
  bronze: {
    bg1: "#1a110b",
    bg2: "#3b1f10",
    bg3: "#0f0908",
    ring1: "#f59e0b",
    ring2: "#b45309",
    label: "BRONZE TIER",
    badgeBg: "rgba(245, 158, 11, 0.16)",
  },
  silver: {
    bg1: "#0f172a",
    bg2: "#1e293b",
    bg3: "#090d16",
    ring1: "#e2e8f0",
    ring2: "#64748b",
    label: "SILVER TIER",
    badgeBg: "rgba(226, 232, 240, 0.16)",
  },
  gold: {
    bg1: "#1c1404",
    bg2: "#422b06",
    bg3: "#0f0b05",
    ring1: "#fde047",
    ring2: "#d97706",
    label: "GOLD TIER",
    badgeBg: "rgba(250, 204, 21, 0.2)",
  },
  diamond: {
    bg1: "#081826",
    bg2: "#0c3559",
    bg3: "#070c18",
    ring1: "#67e8f9",
    ring2: "#6366f1",
    label: "DIAMOND TIER",
    badgeBg: "rgba(56, 189, 248, 0.2)",
  },
  mythic: {
    bg1: "#160726",
    bg2: "#3b0a5e",
    bg3: "#0b0414",
    ring1: "#f472b6",
    ring2: "#a855f7",
    label: "MYTHIC LEGEND",
    badgeBg: "rgba(236, 72, 153, 0.22)",
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a crisp 1080×1920 (9:16) Instagram Story PNG badge card with holographic gradients,
 * particle bokeh, tier crest, holder name, rank (#X), and rarity percentage.
 */
export async function renderRewardStoryPNG(input: RewardStoryCardInput): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const pal = TIER_PALETTES[input.tier] ?? TIER_PALETTES.gold;

  // 1. Deep multi-stop luxury gradient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, pal.bg1);
  bgGrad.addColorStop(0.45, pal.bg2);
  bgGrad.addColorStop(1, pal.bg3);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Ambient holographic radial glows
  const glow1 = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, 560);
  glow1.addColorStop(0, `${pal.ring1}55`);
  glow1.addColorStop(0.55, `${pal.ring2}24`);
  glow1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.2, H * 0.82, 20, W * 0.2, H * 0.82, 420);
  glow2.addColorStop(0, `${pal.ring2}33`);
  glow2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 3. Subtle starfield / celebration bokeh particles
  for (let i = 0; i < 48; i++) {
    const px = ((i * 211 + 97) % 1020) + 30;
    const py = ((i * 389 + 143) % 1840) + 40;
    const pr = 2 + (i % 5) * 1.4;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? `${pal.ring1}55` : "rgba(255,255,255,0.28)";
    ctx.fill();
  }

  // 4. Top Header Brand Pill
  ctx.save();
  drawRoundedRect(ctx, W / 2 - 270, 120, 540, 72, 36);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 28px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    input.isAdminAward ? "NONWIT SC • PHOTOGRAPHER AWARD" : "NONWIT GALLERY • ACHIEVEMENT",
    W / 2,
    156
  );
  ctx.restore();

  // 5. Center Glassmorphic Main Card
  const cardX = 84;
  const cardY = 250;
  const cardW = W - 168;
  const cardH = 1360;
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 64);
  ctx.fillStyle = "rgba(12, 12, 22, 0.62)";
  ctx.fill();

  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, pal.ring1);
  borderGrad.addColorStop(0.5, "rgba(255,255,255,0.35)");
  borderGrad.addColorStop(1, pal.ring2);
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 6. Tier Pill inside card
  ctx.save();
  drawRoundedRect(ctx, W / 2 - 175, 315, 350, 56, 28);
  ctx.fillStyle = pal.badgeBg;
  ctx.fill();
  ctx.strokeStyle = `${pal.ring1}99`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = pal.ring1;
  ctx.font = "800 26px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pal.label, W / 2, 344);
  ctx.restore();

  // 7. Giant Medal Emblem Circle with Halo Rings
  const emblemCX = W / 2;
  const emblemCY = 620;

  ctx.save();
  ctx.beginPath();
  ctx.arc(emblemCX, emblemCY, 225, 0, Math.PI * 2);
  ctx.strokeStyle = `${pal.ring1}33`;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(emblemCX, emblemCY, 185, 0, Math.PI * 2);
  const medalGrad = ctx.createRadialGradient(
    emblemCX - 45,
    emblemCY - 45,
    20,
    emblemCX,
    emblemCY,
    185
  );
  medalGrad.addColorStop(0, `${pal.ring1}44`);
  medalGrad.addColorStop(1, `${pal.ring2}22`);
  ctx.fillStyle = medalGrad;
  ctx.fill();
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.font = "168px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(input.emoji, emblemCX, emblemCY + 10);
  ctx.restore();

  // 8. Title & Subtitle
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 58px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  ctx.textAlign = "center";
  const titleLines = wrapLines(ctx, input.title, cardW - 110);
  let textY = 910;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, W / 2, textY);
    textY += 72;
  }

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "500 32px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  const subLines = wrapLines(ctx, input.subtitle, cardW - 130);
  textY += 16;
  for (const line of subLines.slice(0, 2)) {
    ctx.fillText(line, W / 2, textY);
    textY += 46;
  }

  // 9. Rank & Rarity Stat Boxes
  const statY = 1140;
  const hasRank = Boolean(input.rankText);
  const hasRarity = Boolean(input.rarityText);
  if (hasRank || hasRarity) {
    const boxW = hasRank && hasRarity ? 375 : 770;
    const boxH = 148;
    const drawStatBox = (x: number, label: string, val: string) => {
      ctx.save();
      drawRoundedRect(ctx, x, statY, boxW, boxH, 32);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "600 24px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x + boxW / 2, statY + 48);
      ctx.fillStyle = pal.ring1;
      ctx.font = "800 38px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
      ctx.fillText(val, x + boxW / 2, statY + 104);
      ctx.restore();
    };
    if (hasRank && hasRarity) {
      drawStatBox(cardX + 70, "ลำดับผู้พิชิต", input.rankText!);
      drawStatBox(cardX + 70 + boxW + 22, "ความหายาก", input.rarityText!);
    } else if (hasRank) {
      drawStatBox(cardX + 70, "ลำดับผู้พิชิต", input.rankText!);
    } else if (hasRarity) {
      drawStatBox(cardX + 70, "ความหายาก", input.rarityText!);
    }
  }

  // 10. Metric summary + Holder Name Banner
  if (input.metricSummary) {
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = "600 30px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(input.metricSummary, W / 2, 1365);
  }

  ctx.save();
  drawRoundedRect(ctx, cardX + 70, 1420, cardW - 140, 126, 36);
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.font = "500 24px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("มอบให้แก่", W / 2, 1458);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 38px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  const safeName = input.holderName.length > 26 ? `${input.holderName.slice(0, 25)}…` : input.holderName;
  ctx.fillText(safeName, W / 2, 1508);
  ctx.restore();

  // 11. Footer Branding
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "700 30px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("gallery.example.org/rewards", W / 2, 1720);

  ctx.fillStyle = "rgba(255,255,255,0.48)";
  ctx.font = "500 24px 'Prompt', 'Noto Sans Thai', system-ui, sans-serif";
  ctx.fillText("สภานักเรียนโรงเรียนของคุณ (Your School) • @your_organization_ig", W / 2, 1775);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG"));
    }, "image/png");
  });
}

export async function shareOrDownloadRewardCard(
  input: RewardStoryCardInput,
  mode: "share" | "download"
): Promise<"shared" | "downloaded"> {
  const blob = await renderRewardStoryPNG(input);
  const filename = `nonwit-reward-${Date.now()}.png`;

  if (mode === "share" && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const file = new File([blob], filename, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (!nav.canShare || nav.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `รางวัล ${input.title} — SC Gallery`,
          text: `${input.emoji} ฉันได้รับรางวัล "${input.title}" บน SC Gallery!`,
        });
        return "shared";
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          throw err;
        }
        // Fallback to direct download below
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  return "downloaded";
}
