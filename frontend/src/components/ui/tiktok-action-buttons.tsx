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
import { AnimatePresence, motion } from "motion/react";
import { Bookmark, Heart } from "lucide-react";
import { playLikeSound, playSaveSound, playUnlikeSound } from "@/lib/sound-engine";
import { cn } from "@/lib/utils";

const HEART_BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const HEART_BURST_COLORS = ["#ff2d55", "#ff6b81", "#fbbf24", "#c084fc", "#38bdf8", "#f43f5e", "#fb7185", "#a855f7"];

interface TikTokHeartButtonProps {
  liked: boolean;
  count?: number;
  showCount?: boolean;
  size?: "sm" | "md";
  onClick: (e: React.MouseEvent) => void;
  className?: string;
  ariaLabel?: string;
  title?: string;
}

/**
 * Authentic TikTok-style Heart Button:
 * - Expanding shockwave ring
 * - 8 colorful radial particle sparks
 * - Bouncy spring scale curve + Web Audio pop-chime sound
 */
export function TikTokHeartButton({
  liked,
  count = 0,
  showCount = true,
  size = "sm",
  onClick,
  className,
  ariaLabel,
  title,
}: TikTokHeartButtonProps) {
  const [burstKey, setBurstKey] = useState(0);

  const handlePress = (e: React.MouseEvent) => {
    const willLike = !liked;
    if (willLike) {
      setBurstKey((k) => k + 1);
      playLikeSound();
    } else {
      playUnlikeSound();
    }
    onClick(e);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={title}
      onClick={handlePress}
      className={cn(
        "relative inline-flex items-center justify-center gap-1 rounded-full font-semibold transition-colors",
        size === "sm" ? "h-7 px-2 text-[11px]" : "h-10 px-3.5 text-xs",
        liked
          ? "bg-[var(--accent-rose)] text-white shadow-sm shadow-rose-500/35"
          : "bg-black/60 text-white hover:bg-black/75",
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center">
        {/* Expanding Shockwave Ring + 8 Radial Particles */}
        <AnimatePresence>
          {burstKey > 0 && liked && (
            <span key={burstKey} className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <motion.span
                initial={{ scale: 0.3, opacity: 0.95 }}
                animate={{ scale: 2.35, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
                className="absolute h-5 w-5 rounded-full border-2 border-rose-300"
              />
              {HEART_BURST_ANGLES.map((deg, idx) => {
                const rad = (deg * Math.PI) / 180;
                const dist = size === "sm" ? 18 : 24;
                return (
                  <motion.span
                    key={deg}
                    initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
                    animate={{
                      x: Math.cos(rad) * dist,
                      y: Math.sin(rad) * dist,
                      scale: [0.4, 1.15, 0],
                      opacity: [1, 1, 0],
                    }}
                    transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                    style={{ backgroundColor: HEART_BURST_COLORS[idx % HEART_BURST_COLORS.length] }}
                    className="absolute h-1.5 w-1.5 rounded-full"
                  />
                );
              })}
            </span>
          )}
        </AnimatePresence>

        <motion.span
          key={liked ? `liked-${burstKey}` : "unliked"}
          initial={liked && burstKey > 0 ? { scale: 0.5 } : false}
          animate={
            liked && burstKey > 0
              ? { scale: [0.5, 1.48, 0.86, 1.14, 1], rotate: [0, -14, 10, -4, 0] }
              : { scale: 1 }
          }
          transition={{ duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex"
        >
          <Heart
            className={cn(
              size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4",
              "shrink-0",
              liked && "fill-current"
            )}
          />
        </motion.span>
      </span>
      {showCount && (
        <span className="tabular-nums leading-none">
          {count.toLocaleString("th-TH")}
        </span>
      )}
    </button>
  );
}

interface TikTokBookmarkButtonProps {
  favorited: boolean;
  size?: "sm" | "md";
  onClick: (e: React.MouseEvent) => void;
  className?: string;
  ariaLabel?: string;
  title?: string;
}

/**
 * Authentic TikTok-style Bookmark Button:
 * - Ribbon drop-down flowing bounce animation
 * - Golden star sparkle burst + tactile Web Audio chime
 */
export function TikTokBookmarkButton({
  favorited,
  size = "sm",
  onClick,
  className,
  ariaLabel,
  title,
}: TikTokBookmarkButtonProps) {
  const [burstKey, setBurstKey] = useState(0);

  const handlePress = (e: React.MouseEvent) => {
    const willSave = !favorited;
    if (willSave) {
      setBurstKey((k) => k + 1);
      playSaveSound();
    } else {
      playUnlikeSound();
    }
    onClick(e);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={title}
      onClick={handlePress}
      className={cn(
        "relative inline-flex items-center justify-center rounded-full transition-colors",
        size === "sm" ? "h-7 w-7" : "h-10 w-10",
        favorited
          ? "bg-amber-500 text-white shadow-sm shadow-amber-500/40"
          : "bg-black/55 text-white hover:bg-black/75",
        className
      )}
    >
      <AnimatePresence>
        {burstKey > 0 && favorited && (
          <span key={burstKey} className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.span
              initial={{ scale: 0.3, opacity: 0.9 }}
              animate={{ scale: 2.1, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="absolute h-5 w-5 rounded-full border-2 border-amber-300"
            />
            {[-55, 0, 55, 180].map((deg) => {
              const rad = ((deg - 90) * Math.PI) / 180;
              return (
                <motion.span
                  key={deg}
                  initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                  animate={{
                    x: Math.cos(rad) * 16,
                    y: Math.sin(rad) * 16,
                    scale: [0.4, 1.2, 0],
                    opacity: [1, 1, 0],
                  }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute h-1.5 w-1.5 rounded-full bg-amber-300"
                />
              );
            })}
          </span>
        )}
      </AnimatePresence>

      <motion.span
        key={favorited ? `saved-${burstKey}` : "unsaved"}
        initial={favorited && burstKey > 0 ? { y: -8, scaleY: 0.65, scaleX: 1.2 } : false}
        animate={
          favorited && burstKey > 0
            ? { y: [-8, 3, -1.5, 0], scaleY: [0.65, 1.28, 0.92, 1], scaleX: [1.2, 0.85, 1.06, 1] }
            : { y: 0, scaleX: 1, scaleY: 1 }
        }
        transition={{ duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
        className="inline-flex"
      >
        <Bookmark
          className={cn(
            size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4",
            favorited && "fill-current"
          )}
        />
      </motion.span>
    </button>
  );
}
