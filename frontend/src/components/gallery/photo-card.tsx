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
import { Check, Download, RotateCw } from "lucide-react";
import { decodeBlurHashToDataURL } from "@/lib/blurhash-decoder";
import { notifyPhotosAutoLiked } from "@/lib/smart-download";
import { trackRewardSignal } from "@/lib/rewards-tracker";
import type { FaceMatchBox } from "@/lib/face-filter-bus";
import { FaceCircleOverlay } from "@/components/face/face-circle-overlay";
import { TikTokBookmarkButton, TikTokHeartButton } from "@/components/ui/tiktok-action-buttons";
import type { PhotoCard as PhotoCardType } from "@/types/api";
import { cn } from "@/lib/utils";

interface PhotoCardProps {
  photo: PhotoCardType;
  globalIndex: number;
  width: number;
  height: number;
  selected: boolean;
  selectMode: boolean;
  liked?: boolean;
  favorited?: boolean;
  likeCount?: number;
  priority?: boolean;
  highPriority?: boolean;
  onOpen: () => void;
  onToggleSelect: (shiftKey: boolean) => void;
  onToggleLike?: () => void;
  onToggleFavorite?: () => void;
  shouldSuppressClick?: () => boolean;
  faceMatch?: FaceMatchBox;
  showFaceCircle?: boolean;
}

/**
 * Tiered Glass Rule: ZERO backdrop-filter on photo cards so GPU stays locked at 60/120fps.
 * 4-Stage Progressive Pipeline: Aspect Lock + BlurHash -> Eager/Lazy WebP -> Cross-Fade -> Retry on error.
 */
export function PhotoCard({
  photo,
  globalIndex,
  width,
  height,
  selected,
  selectMode,
  liked = false,
  favorited = false,
  likeCount = 0,
  priority = false,
  highPriority = false,
  onOpen,
  onToggleSelect,
  onToggleLike,
  onToggleFavorite,
  shouldSuppressClick,
  faceMatch,
  showFaceCircle = true,
}: PhotoCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const blurDataURL = useMemo(
    () => decodeBlurHashToDataURL(photo.blurhash, 24, 18),
    [photo.blurhash]
  );

  const handleClick = (e: React.MouseEvent) => {
    if (shouldSuppressClick?.()) {
      e.preventDefault();
      return;
    }
    if (selectMode || e.shiftKey) {
      e.preventDefault();
      onToggleSelect(e.shiftKey);
      return;
    }
    onOpen();
  };

  return (
    <div
      data-select-id={photo.id}
      data-select-index={globalIndex}
      data-photo-id={photo.id}
      data-photo-code={photo.short_code}
      data-photo-download={photo.download_url}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        WebkitTouchCallout: "none",
      }}
      onClick={handleClick}
      className={cn(
        "group relative shrink-0 cursor-pointer overflow-hidden rounded-[13px] bg-[var(--surface)] select-none transition-shadow duration-200",
        selected && "ring-[2.5px] ring-[var(--accent-purple)] ring-offset-2 ring-offset-[var(--canvas)]"
      )}
    >
      {/* Stage 2: BlurHash placeholder locked to exact aspect ratio */}
      {blurDataURL && !loaded && !failed && (
        <img
          src={blurDataURL}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
        />
      )}

      {/* Stage 3: Priority/Lazy WebP Thumbnail — priority LCP images paint immediately without opacity-0 delay */}
      {!failed ? (
        <img
          key={retryKey}
          src={retryKey > 0 ? `${photo.thumb_url}?r=${retryKey}` : photo.thumb_url}
          alt={`${photo.event.title} - ${photo.short_code}`}
          width={Math.round(width)}
          height={Math.round(height)}
          draggable={false}
          loading={priority ? "eager" : "lazy"}
          decoding={highPriority ? "sync" : "async"}
          fetchPriority={highPriority ? "high" : "auto"}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "relative z-[1] h-full w-full object-cover transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            priority || loaded ? "opacity-100" : "opacity-0",
            selected ? "scale-[0.96]" : "group-hover:scale-[1.03]"
          )}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--surface)] p-3 text-center">
          <span className="text-[11px] text-[var(--text-muted)]">โหลดภาพไม่สำเร็จ</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFailed(false);
              setLoaded(false);
              setRetryKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)]"
          >
            <RotateCw className="h-3 w-3" />
            ลองใหม่
          </button>
        </div>
      )}

      {/* AI Face Match Circular Highlight Ring + Confidence % */}
      {faceMatch && showFaceCircle && (
        <FaceCircleOverlay
          match={faceMatch}
          containerWidth={width}
          containerHeight={height}
          size="md"
        />
      )}

      {/* Selection Checkbox (always visible in selectMode, hover on desktop) */}
      <button
        type="button"
        aria-label={selected ? "ยกเลิกการเลือกรูปนี้" : "เลือกรูปนี้"}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(e.shiftKey);
        }}
        className={cn(
          "absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full border transition-opacity duration-150",
          selected
            ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white opacity-100"
            : selectMode
              ? "border-white/75 bg-black/45 text-white opacity-100"
              : "hidden border-white/75 bg-black/45 text-white opacity-0 group-hover:opacity-100 md:flex"
        )}
      >
        {selected && <Check className="h-4 w-4" strokeWidth={2.6} />}
      </button>

      {/* Quick TikTok-Style Heart (Like) & Bookmark (Favorite) Pills (Top-Right — always visible) */}
      {!selectMode && (onToggleLike || onToggleFavorite) && (
        <div className="absolute top-2 right-2 z-[4] flex items-center gap-1">
          {onToggleLike && (
            <TikTokHeartButton
              liked={liked}
              count={likeCount}
              size="sm"
              ariaLabel={`${liked ? "ยกเลิกถูกใจรูปนี้" : "ถูกใจรูปนี้"} (${likeCount.toLocaleString("th-TH")} ถูกใจ)`}
              title={`ถูกใจแล้ว ${likeCount.toLocaleString("th-TH")} ครั้ง`}
              onClick={(e) => {
                e.stopPropagation();
                if (!liked) {
                  trackRewardSignal("like", {
                    eventSlug: photo.event.slug,
                    photographerId: photo.photographer.id,
                    orientation: photo.orientation,
                  });
                }
                onToggleLike();
              }}
            />
          )}
          {onToggleFavorite && (
            <TikTokBookmarkButton
              favorited={favorited}
              size="sm"
              ariaLabel={favorited ? "นำออกจากรายการโปรด" : "บันทึกลงรายการโปรด"}
              onClick={(e) => {
                e.stopPropagation();
                if (!favorited) {
                  trackRewardSignal("save", {
                    eventSlug: photo.event.slug,
                    photographerId: photo.photographer.id,
                    orientation: photo.orientation,
                  });
                }
                onToggleFavorite();
              }}
            />
          )}
        </div>
      )}

      {/* Desktop Hover Overlay (hidden on mobile touch so hover never gets stuck) */}
      {!selectMode && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 pt-6 pb-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 md:flex">
          <div className="min-w-0 pr-2 text-white">
            <p className="truncate text-[11px] font-medium leading-tight">
              {photo.photographer.display_name}
            </p>
            <p className="tabular-nums text-[10px] text-white/75">#{photo.short_code}</p>
          </div>
          <a
            href={photo.download_url}
            onClick={(e) => {
              e.stopPropagation();
              notifyPhotosAutoLiked([photo.id]);
            }}
            aria-label={`ดาวน์โหลด ${photo.short_code}`}
            className="pointer-events-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-white hover:bg-[var(--accent-purple)]"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}
