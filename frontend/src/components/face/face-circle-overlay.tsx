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
import type { FaceMatchBox } from "@/lib/face-filter-bus";
import { cn } from "@/lib/utils";

interface FaceCircleOverlayProps {
  match: FaceMatchBox;
  /** Exact rendered container pixels when known (guarantees a perfect geometric circle). */
  containerWidth?: number;
  containerHeight?: number;
  /** Native photo aspect ratio fallback (width / height) when container pixels are dynamic (e.g. Lightbox). */
  photoAspect?: number;
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
  className?: string;
}

/**
 * Renders a crisp circular highlight ring centered on the AI-matched face
 * along with an intuitive match confidence percentage pill.
 */
export function FaceCircleOverlay({
  match,
  containerWidth,
  containerHeight,
  photoAspect,
  size = "md",
  showBadge = true,
  className,
}: FaceCircleOverlayProps) {
  const cx = match.bbox_x + match.bbox_w / 2;
  const cy = match.bbox_y + match.bbox_h / 2;

  let ringStyle: React.CSSProperties;
  if (containerWidth && containerHeight && containerWidth > 0 && containerHeight > 0) {
    const faceWPx = match.bbox_w * containerWidth;
    const faceHPx = match.bbox_h * containerHeight;
    const diamPx = Math.max(
      size === "sm" ? 24 : size === "lg" ? 42 : 30,
      Math.max(faceWPx, faceHPx) * 1.32
    );
    const leftPx = Math.max(2, Math.min(containerWidth - diamPx - 2, cx * containerWidth - diamPx / 2));
    const topPx = Math.max(2, Math.min(containerHeight - diamPx - 2, cy * containerHeight - diamPx / 2));
    ringStyle = {
      left: `${leftPx}px`,
      top: `${topPx}px`,
      width: `${diamPx}px`,
      height: `${diamPx}px`,
    };
  } else {
    // Aspect-aware percentage circle fallback (works seamlessly inside Lightbox & aspect-ratio cards)
    const ar = photoAspect && photoAspect > 0.1 ? photoAspect : 1.5;
    const diamByH = Math.max(match.bbox_h, match.bbox_w * ar) * 1.32;
    const clampedH = Math.min(0.68, Math.max(0.14, diamByH));
    const clampedW = clampedH / ar;
    ringStyle = {
      left: `${Math.max(1, Math.min(99 - clampedW * 100, (cx - clampedW / 2) * 100))}%`,
      top: `${Math.max(1, Math.min(99 - clampedH * 100, (cy - clampedH / 2) * 100))}%`,
      width: `${clampedW * 100}%`,
      height: `${clampedH * 100}%`,
    };
  }

  const pct = match.confidence_pct;
  const ringTone =
    pct >= 88
      ? "border-emerald-400 shadow-[0_0_0_2px_rgba(0,0,0,0.55),0_0_16px_rgba(52,211,153,0.85)]"
      : pct >= 76
        ? "border-violet-400 shadow-[0_0_0_2px_rgba(0,0,0,0.55),0_0_14px_rgba(167,139,250,0.85)]"
        : "border-amber-400 shadow-[0_0_0_2px_rgba(0,0,0,0.55),0_0_14px_rgba(251,191,36,0.85)]";

  const pillTone =
    pct >= 88
      ? "bg-emerald-500/90 text-white"
      : pct >= 76
        ? "bg-violet-600/90 text-white"
        : "bg-amber-500/90 text-black";

  return (
    <div className={cn("pointer-events-none absolute inset-0 z-[3] overflow-hidden", className)}>
      <div
        style={ringStyle}
        className={cn(
          "absolute rounded-full border-[2.5px] transition-all duration-300",
          ringTone
        )}
      />
      {showBadge && (
        <span
          className={cn(
            "tabular-nums absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold shadow-md backdrop-blur-sm",
            size === "lg" ? "px-3 py-1 text-xs" : "text-[10px]",
            pillTone
          )}
        >
          <span>โอกาส {pct}%</span>
        </span>
      )}
    </div>
  );
}
