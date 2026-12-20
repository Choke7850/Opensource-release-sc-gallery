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
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Check,
  Plus,
  Info,
  Share2,
  MoreHorizontal,
  Flag,
  Copy,
  Camera,
  Calendar,
  Maximize2,
  ExternalLink,
  Heart,
  Bookmark,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Shuffle,
} from "lucide-react";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import type { PhotoCard } from "@/types/api";
import { formatThaiDateTime, formatThaiShortDateTime } from "@/lib/date-bkk";
import { formatBytes, cn } from "@/lib/utils";
import {
  reportDownloadErrorToAdmin,
  smartDownloadSinglePhoto,
} from "@/lib/smart-download";
import { useToast } from "@/components/ui/toast-provider";
import { StoryShareSheet } from "@/components/lightbox/story-share-sheet";
import { trackClientEvent } from "@/lib/client-telemetry";
import { trackRewardSignal } from "@/lib/rewards-tracker";
import { playLikeSound, playSaveSound, playUnlikeSound } from "@/lib/sound-engine";
import { TikTokBookmarkButton, TikTokHeartButton } from "@/components/ui/tiktok-action-buttons";
import type { FaceMatchBox } from "@/lib/face-filter-bus";
import { FaceCircleOverlay } from "@/components/face/face-circle-overlay";

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.6;
const SLIDE_GAP = 16;

interface LightboxViewerProps {
  photos: PhotoCard[];
  activeIndex: number | null;
  onChangeIndex: (idx: number) => void;
  onClose: () => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onRequestTakedown: (photo: PhotoCard) => void;
  onDownloaded?: (photoId: string) => void;
  isLiked?: (photoId: string) => boolean;
  isFavorited?: (photoId: string) => boolean;
  getLikeCount?: (photo: PhotoCard) => number;
  getFavoriteCount?: (photo: PhotoCard) => number;
  onToggleLike?: (photo: PhotoCard) => void;
  onToggleFavorite?: (photo: PhotoCard) => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  totalCount?: number;
  shuffleMode?: boolean;
  onReshuffle?: () => void;
  faceMatchMap?: Map<string, FaceMatchBox>;
  showFaceCircles?: boolean;
}

type GestureMode = "idle" | "pending" | "swipe-x" | "swipe-y" | "pan" | "pinch";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function touchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function touchMidpoint(t1: Touch, t2: Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function LightboxViewer({
  photos,
  activeIndex,
  onChangeIndex,
  onClose,
  selectedIds,
  onToggleSelect,
  onRequestTakedown,
  onDownloaded,
  isLiked,
  isFavorited,
  getLikeCount,
  getFavoriteCount,
  onToggleLike,
  onToggleFavorite,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  totalCount,
  shuffleMode = false,
  onReshuffle,
  faceMatchMap,
  showFaceCircles = true,
}: LightboxViewerProps) {
  const { pushToast } = useToast();

  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [chromeVisible, setChromeVisible] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoSettled, setInfoSettled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [storyPhoto, setStoryPhoto] = useState<PhotoCard | null>(null);
  const [downloadingSingle, setDownloadingSingle] = useState(false);
  const [zoomScaleUi, setZoomScaleUi] = useState(1);
  const [isMousePanning, setIsMousePanning] = useState(false);

  // Direct DOM refs for 60/120fps touch gestures without React re-render overhead
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const zoomWrapRef = useRef<HTMLDivElement>(null);
  const activeImgRef = useRef<HTMLImageElement>(null);

  // Live transform state in refs
  const transformRef = useRef({ scale: 1, panX: 0, panY: 0 });
  const slideCommitTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const isAnimatingSlideRef = useRef(false);

  // Active gesture state
  const gestureRef = useRef<{
    mode: GestureMode;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    basePanX: number;
    basePanY: number;
    pinchStartDist: number;
    pinchStartScale: number;
    pinchStartMidX: number;
    pinchStartMidY: number;
    pinchStartPanX: number;
    pinchStartPanY: number;
    moved: boolean;
  }>({
    mode: "idle",
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    basePanX: 0,
    basePanY: 0,
    pinchStartDist: 1,
    pinchStartScale: 1,
    pinchStartMidX: 0,
    pinchStartMidY: 0,
    pinchStartPanX: 0,
    pinchStartPanY: 0,
    moved: false,
  });

  // Mouse pan state (desktop)
  const mouseDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    basePanX: number;
    basePanY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
    moved: false,
  });

  const photo = activeIndex !== null ? photos[activeIndex] ?? null : null;
  const prevPhoto = activeIndex !== null && activeIndex > 0 ? photos[activeIndex - 1] ?? null : null;
  const nextPhoto =
    activeIndex !== null && activeIndex < photos.length - 1 ? photos[activeIndex + 1] ?? null : null;

  const hasPrev = activeIndex !== null && activeIndex > 0;
  const hasNext = activeIndex !== null && activeIndex < photos.length - 1;

  // Keep latest props accessible inside native DOM event listeners
  const latestRef = useRef({
    activeIndex,
    photosLength: photos.length,
    hasPrev,
    hasNext,
    hasMore,
    photo,
    moreOpen,
    infoOpen,
    storyOpen: Boolean(storyPhoto),
  });
  latestRef.current = {
    activeIndex,
    photosLength: photos.length,
    hasPrev,
    hasNext,
    hasMore,
    photo,
    moreOpen,
    infoOpen,
    storyOpen: Boolean(storyPhoto),
  };

  const isChromeTarget = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        "button, a, input, select, textarea, [role='menu'], aside, [data-lightbox-chrome]"
      )
    );

  // Compute exact fitted image box at scale = 1 inside the stage
  const getFittedBounds = useCallback((scale: number) => {
    const stage = stageRef.current;
    const p = latestRef.current.photo;
    if (!stage) return { stageW: 360, stageH: 640, maxPanX: 0, maxPanY: 0 };

    const stageW = stage.clientWidth || window.innerWidth;
    const stageH = stage.clientHeight || window.innerHeight;
    const isDesktop = stageW >= 768;
    const padX = isDesktop ? 96 : 0;
    const padY = isDesktop ? 96 : 0;
    const availW = Math.max(100, stageW - padX);
    const availH = Math.max(100, stageH - padY);

    let fitW = availW;
    let fitH = availH;
    const imgEl = activeImgRef.current;
    if (p && p.width > 0 && p.height > 0) {
      const ratio = Math.min(availW / p.width, availH / p.height);
      fitW = p.width * ratio;
      fitH = p.height * ratio;
    } else if (imgEl && imgEl.clientWidth > 0 && imgEl.clientHeight > 0) {
      fitW = imgEl.clientWidth;
      fitH = imgEl.clientHeight;
    }

    const maxPanX = Math.max(0, (fitW * scale - stageW) / 2);
    const maxPanY = Math.max(0, (fitH * scale - stageH) / 2);
    return { stageW, stageH, maxPanX, maxPanY };
  }, []);

  const applyZoomTransform = useCallback((scale: number, panX: number, panY: number, animate: boolean) => {
    transformRef.current = { scale, panX, panY };
    const wrap = zoomWrapRef.current;
    if (wrap) {
      wrap.style.transition = animate
        ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "none";
      wrap.style.transform = `translate3d(${panX.toFixed(2)}px, ${panY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }
    const rounded = Math.round(scale * 10) / 10;
    setZoomScaleUi((prev) => (prev === rounded ? prev : rounded));
  }, []);

  const resetZoom = useCallback(
    (animate = true) => {
      applyZoomTransform(1, 0, 0, animate);
    },
    [applyZoomTransform]
  );

  const resetTrack = useCallback((animate = false) => {
    const track = trackRef.current;
    if (track) {
      track.style.transition = animate
        ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "none";
      track.style.transform = "translate3d(0px, 0px, 0px)";
    }
    const root = rootRef.current;
    if (root) {
      root.style.transition = animate ? "background-color 200ms ease-out" : "none";
      root.style.backgroundColor = "rgba(0, 0, 0, 0.94)";
    }
  }, []);

  // Reset zoom & track immediately whenever photo changes
  useEffect(() => {
    if (slideCommitTimerRef.current) {
      window.clearTimeout(slideCommitTimerRef.current);
      slideCommitTimerRef.current = null;
    }
    isAnimatingSlideRef.current = false;
    resetTrack(false);
    resetZoom(false);
    setMoreOpen(false);
    const cur = latestRef.current.photo;
    if (cur) {
      trackClientEvent("photo_view", {
        targetType: "photo",
        targetId: cur.short_code,
        detail: { event: cur.event.slug, album: cur.album.slug, shuffle: shuffleMode },
      });
      trackRewardSignal("view", {
        eventSlug: cur.event.slug,
        photographerId: cur.photographer.id,
        orientation: cur.orientation,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.id, resetTrack, resetZoom]);

  // Endless swipe auto-prefetch: request next page as soon as user approaches end
  useEffect(() => {
    if (activeIndex === null) return;
    if (hasMore && !loadingMore && onLoadMore && activeIndex >= photos.length - 6) {
      onLoadMore();
    }
  }, [activeIndex, photos.length, hasMore, loadingMore, onLoadMore]);

  // Preload ±2 adjacent Preview WebP images for zero-wait continuous swiping
  useEffect(() => {
    if (activeIndex === null) return;
    const offsets = [-2, -1, 1, 2];
    for (const off of offsets) {
      const neighbor = photos[activeIndex + off];
      if (neighbor?.preview_url) {
        const img = new window.Image();
        img.src = neighbor.preview_url;
      }
    }
  }, [activeIndex, photos]);

  // Animated slide navigation (used by both button clicks, keyboard arrows, and swipe commits)
  const commitSlideTo = useCallback(
    (direction: -1 | 1) => {
      const idx = latestRef.current.activeIndex;
      if (idx === null) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= latestRef.current.photosLength) {
        resetTrack(true);
        return;
      }

      if (slideCommitTimerRef.current) {
        window.clearTimeout(slideCommitTimerRef.current);
        slideCommitTimerRef.current = null;
      }

      const stageW = stageRef.current?.clientWidth || window.innerWidth;
      const step = stageW + SLIDE_GAP;
      const track = trackRef.current;

      if (!track) {
        resetZoom(false);
        onChangeIndex(targetIdx);
        return;
      }

      isAnimatingSlideRef.current = true;
      track.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
      track.style.transform = `translate3d(${direction === 1 ? -step : step}px, 0px, 0px)`;

      slideCommitTimerRef.current = window.setTimeout(() => {
        slideCommitTimerRef.current = null;
        isAnimatingSlideRef.current = false;
        track.style.transition = "none";
        track.style.transform = "translate3d(0px, 0px, 0px)";
        applyZoomTransform(1, 0, 0, false);
        onChangeIndex(targetIdx);
      }, 225);
    },
    [onChangeIndex, resetTrack, resetZoom, applyZoomTransform]
  );

  const goPrev = useCallback(() => {
    if (!latestRef.current.hasPrev) return;
    if (transformRef.current.scale > 1.02) {
      resetZoom(false);
    }
    commitSlideTo(-1);
  }, [commitSlideTo, resetZoom]);

  const goNext = useCallback(() => {
    if (!latestRef.current.hasNext) return;
    if (transformRef.current.scale > 1.02) {
      resetZoom(false);
    }
    commitSlideTo(1);
  }, [commitSlideTo, resetZoom]);

  // Zoom around a given viewport client coordinate (used for double-tap, double-click, wheel, and +/- buttons)
  const zoomToPoint = useCallback(
    (targetScale: number, clientX: number, clientY: number, animate: boolean) => {
      const stage = stageRef.current;
      if (!stage) return;
      const clampedScale = clamp(targetScale, MIN_SCALE, MAX_SCALE);
      if (clampedScale <= 1.02) {
        applyZoomTransform(1, 0, 0, animate);
        return;
      }

      const rect = stage.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const relX = clientX - centerX;
      const relY = clientY - centerY;

      const { scale: curScale, panX: curPanX, panY: curPanY } = transformRef.current;
      const ratio = clampedScale / curScale;
      const rawPanX = relX - (relX - curPanX) * ratio;
      const rawPanY = relY - (relY - curPanY) * ratio;

      const { maxPanX, maxPanY } = getFittedBounds(clampedScale);
      const nextPanX = clamp(rawPanX, -maxPanX, maxPanX);
      const nextPanY = clamp(rawPanY, -maxPanY, maxPanY);

      applyZoomTransform(clampedScale, nextPanX, nextPanY, animate);
    },
    [applyZoomTransform, getFittedBounds]
  );

  const stepZoom = useCallback(
    (delta: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const next = clamp(transformRef.current.scale + delta, MIN_SCALE, MAX_SCALE);
      zoomToPoint(next, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
    },
    [zoomToPoint]
  );

  // Full macOS (Cmd ⌘) + Windows (Ctrl) + iPad Keyboard Shortcuts (zoom, like, save, download)
  useEffect(() => {
    if (!photo || storyPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.key === "Escape") {
        if (transformRef.current.scale > 1.05) {
          resetZoom(true);
          setChromeVisible(true);
        } else {
          onClose();
        }
      } else if (e.key === "ArrowLeft") {
        goPrev();
      } else if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        stepZoom(0.6);
      } else if (e.key === "-") {
        e.preventDefault();
        stepZoom(-0.6);
      } else if (e.key === "0") {
        e.preventDefault();
        resetZoom(true);
      } else if (key === "i" && !mod) {
        setInfoOpen((v) => !v);
      } else if (key === "l" && !mod && onToggleLike) {
        e.preventDefault();
        const currentlyLiked = isLiked?.(photo.id) ?? false;
        if (!currentlyLiked) {
          playLikeSound();
          trackRewardSignal("like", {
            eventSlug: photo.event.slug,
            photographerId: photo.photographer.id,
            orientation: photo.orientation,
          });
        } else {
          playUnlikeSound();
        }
        onToggleLike(photo);
      } else if (key === "b" && !mod && onToggleFavorite) {
        e.preventDefault();
        const currentlyFav = isFavorited?.(photo.id) ?? false;
        if (!currentlyFav) {
          playSaveSound();
          trackRewardSignal("save", {
            eventSlug: photo.event.slug,
            photographerId: photo.photographer.id,
            orientation: photo.orientation,
          });
        } else {
          playUnlikeSound();
        }
        onToggleFavorite(photo);
      } else if (e.key === " ") {
        e.preventDefault();
        onToggleSelect(photo.id);
      } else if ((key === "d" && !mod) || (mod && key === "s")) {
        e.preventDefault();
        window.location.href = photo.download_url;
        onDownloaded?.(photo.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    photo,
    storyPhoto,
    goPrev,
    goNext,
    onClose,
    onToggleSelect,
    onToggleLike,
    onToggleFavorite,
    isLiked,
    isFavorited,
    onDownloaded,
    resetZoom,
    stepZoom,
  ]);

  // Lock background scroll while Lightbox is open
  useEffect(() => {
    if (!photo) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [photo]);

  // Attach native non-passive touch, gesture, and wheel handlers directly to stage
  // so browser pinch-zoom never hijacks the viewport while chrome buttons remain 100% native
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !photo) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (latestRef.current.storyOpen) return;
      if (isChromeTarget(e.target)) return;
      if (isAnimatingSlideRef.current) return;

      const g = gestureRef.current;

      if (e.touches.length === 2) {
        // Prevent browser page pinch-zoom immediately
        e.preventDefault();
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        const rect = stage.getBoundingClientRect();
        const mid = touchMidpoint(e.touches[0], e.touches[1]);
        g.mode = "pinch";
        g.moved = true;
        g.pinchStartDist = Math.max(1, touchDistance(e.touches[0], e.touches[1]));
        g.pinchStartScale = transformRef.current.scale;
        g.pinchStartMidX = mid.x - (rect.left + rect.width / 2);
        g.pinchStartMidY = mid.y - (rect.top + rect.height / 2);
        g.pinchStartPanX = transformRef.current.panX;
        g.pinchStartPanY = transformRef.current.panY;
        resetTrack(false);
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const now = Date.now();
        g.startX = t.clientX;
        g.startY = t.clientY;
        g.lastX = t.clientX;
        g.lastY = t.clientY;
        g.startTime = now;
        g.lastTime = now;
        g.basePanX = transformRef.current.panX;
        g.basePanY = transformRef.current.panY;
        g.moved = false;
        g.mode = transformRef.current.scale > 1.04 ? "pan" : "pending";
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (latestRef.current.storyOpen) return;
      if (isChromeTarget(e.target)) return;
      const g = gestureRef.current;
      if (g.mode === "idle") return;

      // Always block browser scroll/zoom/pull-to-refresh while manipulating photo stage
      e.preventDefault();

      if (e.touches.length === 2) {
        if (g.mode !== "pinch") {
          const rect = stage.getBoundingClientRect();
          const mid = touchMidpoint(e.touches[0], e.touches[1]);
          g.mode = "pinch";
          g.moved = true;
          g.pinchStartDist = Math.max(1, touchDistance(e.touches[0], e.touches[1]));
          g.pinchStartScale = transformRef.current.scale;
          g.pinchStartMidX = mid.x - (rect.left + rect.width / 2);
          g.pinchStartMidY = mid.y - (rect.top + rect.height / 2);
          g.pinchStartPanX = transformRef.current.panX;
          g.pinchStartPanY = transformRef.current.panY;
          resetTrack(false);
        }

        const rect = stage.getBoundingClientRect();
        const dist = touchDistance(e.touches[0], e.touches[1]);
        const mid = touchMidpoint(e.touches[0], e.touches[1]);
        const curMidX = mid.x - (rect.left + rect.width / 2);
        const curMidY = mid.y - (rect.top + rect.height / 2);

        const nextScale = clamp(g.pinchStartScale * (dist / g.pinchStartDist), 0.78, 5.6);
        const ratio = nextScale / g.pinchStartScale;
        const nextPanX = curMidX - (g.pinchStartMidX - g.pinchStartPanX) * ratio;
        const nextPanY = curMidY - (g.pinchStartMidY - g.pinchStartPanY) * ratio;

        if (nextScale > 1.08) {
          setChromeVisible(false);
        }
        applyZoomTransform(nextScale, nextPanX, nextPanY, false);
        return;
      }

      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      const dist = Math.hypot(dx, dy);

      if (dist > 8) {
        g.moved = true;
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
      }

      if (g.mode === "pending" && dist > 8) {
        g.mode = Math.abs(dx) >= Math.abs(dy) ? "swipe-x" : "swipe-y";
      }

      if (g.mode === "pan") {
        const curScale = transformRef.current.scale;
        const { maxPanX, maxPanY } = getFittedBounds(curScale);
        let nextX = g.basePanX + dx;
        let nextY = g.basePanY + dy;

        // Soft rubber-band resistance beyond zoomed image edges
        if (nextX > maxPanX) nextX = maxPanX + (nextX - maxPanX) * 0.25;
        else if (nextX < -maxPanX) nextX = -maxPanX + (nextX + maxPanX) * 0.25;
        if (nextY > maxPanY) nextY = maxPanY + (nextY - maxPanY) * 0.25;
        else if (nextY < -maxPanY) nextY = -maxPanY + (nextY + maxPanY) * 0.25;

        applyZoomTransform(curScale, nextX, nextY, false);
      } else if (g.mode === "swipe-x") {
        let dragX = dx;
        if (
          (dragX > 0 && !latestRef.current.hasPrev) ||
          (dragX < 0 && !latestRef.current.hasNext && !latestRef.current.hasMore)
        ) {
          dragX = dx * 0.28;
        }
        const track = trackRef.current;
        if (track) {
          track.style.transition = "none";
          track.style.transform = `translate3d(${dragX.toFixed(1)}px, 0px, 0px)`;
        }
      } else if (g.mode === "swipe-y") {
        const track = trackRef.current;
        const root = rootRef.current;
        if (dy > 0) {
          const progress = clamp(dy / 320, 0, 1);
          const shrink = 1 - progress * 0.14;
          if (track) {
            track.style.transition = "none";
            track.style.transform = `translate3d(0px, ${dy.toFixed(1)}px, 0px) scale(${shrink.toFixed(3)})`;
          }
          if (root) {
            root.style.transition = "none";
            root.style.backgroundColor = `rgba(0, 0, 0, ${(0.94 - progress * 0.6).toFixed(2)})`;
          }
        } else if (track) {
          track.style.transition = "none";
          track.style.transform = `translate3d(0px, ${(dy * 0.35).toFixed(1)}px, 0px)`;
        }
      }

      g.lastX = t.clientX;
      g.lastY = t.clientY;
      g.lastTime = Date.now();
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (latestRef.current.storyOpen) return;
      if (isChromeTarget(e.target)) return;
      const g = gestureRef.current;
      if (g.mode === "idle") return;

      // Transition seamlessly from 2-finger pinch to 1-finger pan when one finger lifts
      if (g.mode === "pinch" && e.touches.length === 1) {
        const t = e.touches[0];
        const curScale = transformRef.current.scale;
        if (curScale > 1.04) {
          const clampedScale = clamp(curScale, MIN_SCALE, MAX_SCALE);
          const { maxPanX, maxPanY } = getFittedBounds(clampedScale);
          const px = clamp(transformRef.current.panX, -maxPanX, maxPanX);
          const py = clamp(transformRef.current.panY, -maxPanY, maxPanY);
          applyZoomTransform(clampedScale, px, py, false);
          g.mode = "pan";
          g.startX = t.clientX;
          g.startY = t.clientY;
          g.basePanX = px;
          g.basePanY = py;
          return;
        }
      }

      if (e.touches.length > 0) return;

      const mode = g.mode;
      g.mode = "idle";

      if (mode === "pinch" || mode === "pan") {
        const curScale = transformRef.current.scale;
        if (curScale < 1.08) {
          applyZoomTransform(1, 0, 0, true);
          setChromeVisible(true);
        } else {
          const finalScale = clamp(curScale, MIN_SCALE, MAX_SCALE);
          const { maxPanX, maxPanY } = getFittedBounds(finalScale);
          const px = clamp(transformRef.current.panX, -maxPanX, maxPanX);
          const py = clamp(transformRef.current.panY, -maxPanY, maxPanY);
          applyZoomTransform(finalScale, px, py, true);
        }
        return;
      }

      const ct = e.changedTouches[0];
      if (!ct) return;
      const dx = ct.clientX - g.startX;
      const dy = ct.clientY - g.startY;
      const dt = Math.max(16, Date.now() - g.startTime);
      const vx = dx / dt;
      const vy = dy / dt;

      if (mode === "swipe-x") {
        const stageW = stage.clientWidth || window.innerWidth;
        const threshold = Math.min(110, stageW * 0.22);
        if ((dx < -threshold || vx < -0.35) && latestRef.current.hasNext) {
          commitSlideTo(1);
        } else if ((dx > threshold || vx > 0.35) && latestRef.current.hasPrev) {
          commitSlideTo(-1);
        } else {
          resetTrack(true);
        }
        return;
      }

      if (mode === "swipe-y") {
        if (dy > 105 || (dy > 48 && vy > 0.52)) {
          onClose();
          return;
        }
        if (dy < -75 || (dy < -36 && vy < -0.52)) {
          resetTrack(true);
          setInfoOpen(true);
          return;
        }
        resetTrack(true);
        return;
      }

      // Precision single-tap vs double-tap handling (only when finger did not move)
      if (!g.moved) {
        // Prevent synthetic duplicate click right after touch on mobile
        e.preventDefault();

        if (latestRef.current.moreOpen) {
          setMoreOpen(false);
          return;
        }

        const now = Date.now();
        const prevTap = lastTapRef.current;
        const tapDist = Math.hypot(ct.clientX - prevTap.x, ct.clientY - prevTap.y);

        if (now - prevTap.time < 280 && tapDist < 48) {
          if (singleTapTimerRef.current) {
            window.clearTimeout(singleTapTimerRef.current);
            singleTapTimerRef.current = null;
          }
          lastTapRef.current = { time: 0, x: 0, y: 0 };

          if (transformRef.current.scale > 1.05) {
            applyZoomTransform(1, 0, 0, true);
            setChromeVisible(true);
          } else {
            zoomToPoint(DOUBLE_TAP_SCALE, ct.clientX, ct.clientY, true);
            setChromeVisible(false);
          }
          return;
        }

        lastTapRef.current = { time: now, x: ct.clientX, y: ct.clientY };
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          setChromeVisible((v) => !v);
        }, 250);
      }
    };

    const handleGestureEvent = (e: Event) => {
      if (isChromeTarget(e.target)) return;
      e.preventDefault();
    };

    const handleWheel = (e: WheelEvent) => {
      if (latestRef.current.storyOpen) return;
      if (isChromeTarget(e.target)) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      const nextScale = clamp(transformRef.current.scale * factor, MIN_SCALE, MAX_SCALE);
      zoomToPoint(nextScale, e.clientX, e.clientY, false);
    };

    stage.addEventListener("touchstart", handleTouchStart, { passive: false });
    stage.addEventListener("touchmove", handleTouchMove, { passive: false });
    stage.addEventListener("touchend", handleTouchEnd, { passive: false });
    stage.addEventListener("touchcancel", handleTouchEnd, { passive: false });
    stage.addEventListener("gesturestart", handleGestureEvent, { passive: false } as AddEventListenerOptions);
    stage.addEventListener("gesturechange", handleGestureEvent, { passive: false } as AddEventListenerOptions);
    stage.addEventListener("gestureend", handleGestureEvent, { passive: false } as AddEventListenerOptions);
    stage.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      stage.removeEventListener("touchstart", handleTouchStart);
      stage.removeEventListener("touchmove", handleTouchMove);
      stage.removeEventListener("touchend", handleTouchEnd);
      stage.removeEventListener("touchcancel", handleTouchEnd);
      stage.removeEventListener("gesturestart", handleGestureEvent);
      stage.removeEventListener("gesturechange", handleGestureEvent);
      stage.removeEventListener("gestureend", handleGestureEvent);
      stage.removeEventListener("wheel", handleWheel);
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
    };
  }, [photo, applyZoomTransform, commitSlideTo, getFittedBounds, onClose, resetTrack, zoomToPoint]);

  // Desktop mouse drag-to-pan while zoomed + double-click zoom + click toggle chrome
  const handleStageMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || isChromeTarget(e.target)) return;
    if (transformRef.current.scale <= 1.04) return;
    e.preventDefault();
    mouseDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: transformRef.current.panX,
      basePanY: transformRef.current.panY,
      moved: false,
    };
    setIsMousePanning(true);
  };

  useEffect(() => {
    if (!photo) return;
    const onMouseMove = (e: MouseEvent) => {
      const md = mouseDragRef.current;
      if (!md.active) return;
      const dx = e.clientX - md.startX;
      const dy = e.clientY - md.startY;
      if (Math.hypot(dx, dy) > 4) md.moved = true;
      const curScale = transformRef.current.scale;
      const { maxPanX, maxPanY } = getFittedBounds(curScale);
      const nextX = clamp(md.basePanX + dx, -maxPanX, maxPanX);
      const nextY = clamp(md.basePanY + dy, -maxPanY, maxPanY);
      applyZoomTransform(curScale, nextX, nextY, false);
    };
    const onMouseUp = () => {
      if (!mouseDragRef.current.active) return;
      mouseDragRef.current.active = false;
      setIsMousePanning(false);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [photo, applyZoomTransform, getFittedBounds]);

  const handleStageClick = (e: React.MouseEvent) => {
    if (isChromeTarget(e.target)) return;
    if (mouseDragRef.current.moved) {
      mouseDragRef.current.moved = false;
      return;
    }
    if (moreOpen) {
      setMoreOpen(false);
      return;
    }
    setChromeVisible((v) => !v);
  };

  const handleStageDoubleClick = (e: React.MouseEvent) => {
    if (isChromeTarget(e.target)) return;
    if (transformRef.current.scale > 1.05) {
      applyZoomTransform(1, 0, 0, true);
      setChromeVisible(true);
    } else {
      zoomToPoint(DOUBLE_TAP_SCALE, e.clientX, e.clientY, true);
    }
  };

  const isSelected = photo ? selectedIds.has(photo.id) : false;
  const liked = photo ? (isLiked?.(photo.id) ?? false) : false;
  const favorited = photo ? (isFavorited?.(photo.id) ?? false) : false;
  const likeCount = photo ? (getLikeCount?.(photo) ?? photo.like_count ?? 0) : 0;
  const favoriteCount = photo ? (getFavoriteCount?.(photo) ?? photo.favorite_count ?? 0) : 0;
  const isZoomed = zoomScaleUi > 1.05;

  const counterText =
    activeIndex !== null
      ? totalCount && totalCount >= photos.length
        ? `${activeIndex + 1} / ${totalCount.toLocaleString("th-TH")}`
        : `${activeIndex + 1} / ${photos.length.toLocaleString("th-TH")}${hasMore ? "+" : ""}`
      : "";

  const handleSmartDownload = useCallback(async () => {
    if (!photo || downloadingSingle) return;
    setDownloadingSingle(true);
    try {
      const result = await smartDownloadSinglePhoto({
        downloadUrl: photo.download_url,
        photoId: photo.id,
        shortCode: photo.short_code,
      });
      if (result.ok) {
        onDownloaded?.(photo.id);
        return;
      }
      if (result.code === "USER_CANCELLED") return;

      pushToast({
        title: result.userTitle ?? "ดาวน์โหลดรูปภาพไม่สำเร็จ",
        description: result.userDescription,
        tone: result.reportableToAdmin ? "error" : "warning",
        retryLabel: "ลองใหม่",
        onRetry: () => void handleSmartDownload(),
        actionLabel: result.reportableToAdmin ? "แจ้งแอดมินทันที" : undefined,
        onAction:
          result.reportableToAdmin && result.code
            ? () => {
                void reportDownloadErrorToAdmin({
                  error_code: result.code!,
                  http_status: result.httpStatus,
                  photo_id: photo.id,
                  photo_short_code: photo.short_code,
                  download_kind: "single",
                  detail: result.technicalDetail,
                }).then((ok) => {
                  pushToast({
                    title: ok
                      ? `ส่งรายงานปัญหา #${photo.short_code} ให้แอดมินแล้ว`
                      : "ไม่สามารถส่งรายงานได้ในขณะนี้",
                    tone: ok ? "success" : "error",
                  });
                });
              }
            : undefined,
      });
    } finally {
      setDownloadingSingle(false);
    }
  }, [photo, downloadingSingle, onDownloaded, pushToast]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ title: `คัดลอก${label}แล้ว`, description: text, tone: "success" });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกได้", tone: "error" });
    }
  };

  const renderSlideMedia = (item: PhotoCard, isCurrent: boolean) => {
    const isLoaded = Boolean(loadedMap[item.id]);
    const faceMatch = showFaceCircles ? faceMatchMap?.get(item.id) : undefined;
    const aspect = item.width && item.height ? item.width / item.height : 1.5;
    return (
      <div className="relative flex h-full w-full items-center justify-center md:p-12">
        <div className="relative inline-flex max-h-full max-w-full items-center justify-center">
          {!isLoaded && (
            <img
              src={item.thumb_url}
              alt={item.short_code}
              draggable={false}
              className="pointer-events-none max-h-[88dvh] max-w-full object-contain md:rounded-lg"
            />
          )}
          <img
            ref={isCurrent ? activeImgRef : undefined}
            src={item.preview_url}
            alt={`${item.event.title} ${item.short_code}`}
            draggable={false}
            onLoad={() =>
              setLoadedMap((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
            }
            className={cn(
              "pointer-events-none max-h-[88dvh] max-w-full object-contain md:rounded-lg",
              isLoaded ? "opacity-100" : "absolute opacity-0"
            )}
          />
          {faceMatch && (
            <FaceCircleOverlay match={faceMatch} photoAspect={aspect} size="lg" />
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <AnimatePresence>
        {photo && (
          <motion.div
            ref={rootRef}
            key="lightbox-root"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            role="dialog"
            aria-modal="true"
            aria-label={`ดูภาพเต็มจอ ${photo.short_code}`}
            className="fixed inset-0 z-[80] flex bg-black/94 text-white"
          >
            {/* Main Interactive Photo Stage (touch-none blocks browser page zoom) */}
            <div
              ref={stageRef}
              onMouseDown={handleStageMouseDown}
              onClick={handleStageClick}
              onDoubleClick={handleStageDoubleClick}
              className={cn(
                "relative flex flex-1 touch-none items-center justify-center overflow-hidden select-none",
                isZoomed ? (isMousePanning ? "cursor-grabbing" : "cursor-grab") : "cursor-default"
              )}
            >
              {/* Top Floating Glass Bar */}
              <div
                data-lightbox-chrome="true"
                className={cn(
                  "pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)] transition-opacity duration-200 md:inset-x-5 md:top-4",
                  chromeVisible ? "opacity-100" : "opacity-0"
                )}
              >
                <div
                  className={cn(
                    "liquid-glass flex min-w-0 items-center gap-2 rounded-full px-3 py-2 text-xs text-white",
                    chromeVisible ? "pointer-events-auto" : "pointer-events-none"
                  )}
                >
                  {shuffleMode && (
                    <Shuffle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-purple-text)]" />
                  )}
                  <span className="truncate font-medium">
                    {shuffleMode ? `${photo.event.title} • ${photo.album.title}` : photo.album.title}
                  </span>
                  <span className="hidden text-white/40 sm:inline">•</span>
                  <span className="tabular-nums hidden shrink-0 text-white/75 sm:inline">
                    {formatThaiShortDateTime(photo.taken_at)}
                  </span>
                  {counterText && !shuffleMode && (
                    <>
                      <span className="text-white/40">•</span>
                      <span className="tabular-nums shrink-0 font-semibold text-white/90">
                        {counterText}
                      </span>
                    </>
                  )}
                </div>

                <div
                  className={cn(
                    "flex shrink-0 items-center gap-1.5",
                    chromeVisible ? "pointer-events-auto" : "pointer-events-none"
                  )}
                >
                  {shuffleMode && onReshuffle && (
                    <button
                      type="button"
                      onClick={onReshuffle}
                      className="liquid-glass inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white hover:bg-white/15 active:scale-95"
                    >
                      <Shuffle className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
                      <span>สุ่มใหม่</span>
                    </button>
                  )}
                  {/* Desktop / Tablet Zoom Controls */}
                  <div className="liquid-glass hidden h-10 items-center gap-0.5 rounded-full px-1 md:flex">
                    <button
                      type="button"
                      onClick={() => stepZoom(-0.5)}
                      disabled={zoomScaleUi <= 1}
                      aria-label="ซูมออก"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-35"
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => resetZoom(true)}
                      aria-label="รีเซ็ตการซูม"
                      className="tabular-nums min-w-[44px] rounded-full px-1.5 text-center text-[11px] font-semibold text-white/90 hover:bg-white/15"
                    >
                      {zoomScaleUi.toFixed(1)}x
                    </button>
                    <button
                      type="button"
                      onClick={() => stepZoom(0.5)}
                      disabled={zoomScaleUi >= MAX_SCALE}
                      aria-label="ซูมเข้า"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-35"
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyText(`#${photo.short_code}`, "รหัสรูป")}
                    className="liquid-glass tabular-nums hidden h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white hover:bg-white/15 sm:inline-flex"
                  >
                    <span>#{photo.short_code}</span>
                    <Copy className="h-3.5 w-3.5 opacity-75" />
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="ปิดหน้าต่างดูภาพเต็ม"
                    className="liquid-glass inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Floating Zoom Reset Pill (always reachable on mobile & desktop while zoomed in) */}
              <AnimatePresence>
                {isZoomed && (
                  <motion.div
                    key="zoom-pill"
                    data-lightbox-chrome="true"
                    initial={{ opacity: 0, y: -10, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.92 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(env(safe-area-inset-top)+4.25rem)] left-1/2 z-30 -translate-x-1/2 md:top-16"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        resetZoom(true);
                        setChromeVisible(true);
                      }}
                      className="liquid-glass-strong tabular-nums inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-white"
                    >
                      <span>ซูม {zoomScaleUi.toFixed(1)}x</span>
                      <span className="text-white/35">|</span>
                      <span className="inline-flex items-center gap-1 text-[var(--accent-purple-text)]">
                        <RotateCcw className="h-3.5 w-3.5" />
                        รีเซ็ต
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Left / Right Navigation Arrows (PC / iPad) */}
              {hasPrev && !isZoomed && (
                <button
                  type="button"
                  data-lightbox-chrome="true"
                  onClick={goPrev}
                  aria-label="รูปก่อนหน้า"
                  className="liquid-glass absolute left-4 z-20 hidden h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 md:inline-flex"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              {hasNext && !isZoomed && (
                <button
                  type="button"
                  data-lightbox-chrome="true"
                  onClick={goNext}
                  aria-label="รูปถัดไป"
                  className="liquid-glass absolute right-4 z-20 hidden h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 md:inline-flex"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}

              {/* 3-Slide Virtual Carousel Track (Prev | Active Zoomable | Next) */}
              <div
                ref={trackRef}
                className="relative h-full w-full will-change-transform"
              >
                {/* Previous Slide */}
                {prevPhoto && (
                  <div
                    key={`prev-${prevPhoto.id}`}
                    style={{ left: `calc(-100% - ${SLIDE_GAP}px)` }}
                    className="pointer-events-none absolute top-0 flex h-full w-full items-center justify-center"
                  >
                    {renderSlideMedia(prevPhoto, false)}
                  </div>
                )}

                {/* Active Slide (Zoom + Pan Container) */}
                <div
                  key={`cur-${photo.id}`}
                  className="absolute inset-0 flex h-full w-full items-center justify-center"
                >
                  <div
                    ref={zoomWrapRef}
                    className="flex h-full w-full items-center justify-center will-change-transform"
                  >
                    {renderSlideMedia(photo, true)}
                  </div>
                </div>

                {/* Next Slide (or live loading placeholder when streaming more photos) */}
                {nextPhoto ? (
                  <div
                    key={`next-${nextPhoto.id}`}
                    style={{ left: `calc(100% + ${SLIDE_GAP}px)` }}
                    className="pointer-events-none absolute top-0 flex h-full w-full items-center justify-center"
                  >
                    {renderSlideMedia(nextPhoto, false)}
                  </div>
                ) : (
                  hasMore && (
                    <div
                      style={{ left: `calc(100% + ${SLIDE_GAP}px)` }}
                      className="pointer-events-none absolute top-0 flex h-full w-full items-center justify-center"
                    >
                      <div className="liquid-glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium text-white/85">
                        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-purple)]" />
                        <span>กำลังโหลดรูปเพิ่มเติม...</span>
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Bottom Floating Glass Pill Action Bar */}
              <div
                data-lightbox-chrome="true"
                className={cn(
                  "pointer-events-none absolute inset-x-2 bottom-4 z-20 flex justify-center pb-[env(safe-area-inset-bottom)] transition-opacity duration-200 md:inset-x-3 md:bottom-6",
                  chromeVisible && !infoOpen
                    ? "opacity-100"
                    : chromeVisible
                      ? "opacity-0 md:opacity-100"
                      : "opacity-0"
                )}
              >
                <div
                  className={cn(
                    "liquid-glass relative flex max-w-full items-center gap-0.5 rounded-full p-1.5 sm:gap-1",
                    chromeVisible && !infoOpen
                      ? "pointer-events-auto"
                      : chromeVisible
                        ? "pointer-events-none md:pointer-events-auto"
                        : "pointer-events-none"
                  )}
                >
                  <button
                    type="button"
                    disabled={downloadingSingle}
                    onClick={() => void handleSmartDownload()}
                    className="tabular-nums inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-60 sm:h-11 sm:px-3.5"
                  >
                    {downloadingSingle ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span className="sm:hidden">
                      {downloadingSingle ? "โหลด..." : "ดาวน์โหลด"}
                    </span>
                    <span className="hidden sm:inline">
                      {downloadingSingle
                        ? "กำลังโหลด..."
                        : `ดาวน์โหลด (${formatBytes(photo.file_size)})`}
                    </span>
                  </button>

                  {onToggleLike && (
                    <TikTokHeartButton
                      liked={liked}
                      count={likeCount}
                      showCount
                      size="md"
                      ariaLabel={`${liked ? "ยกเลิกถูกใจรูปนี้" : "ถูกใจรูปนี้"} (${likeCount.toLocaleString("th-TH")} ถูกใจ)`}
                      title={`ถูกใจแล้ว ${likeCount.toLocaleString("th-TH")} ครั้ง (กด L)`}
                      className={cn(
                        "h-10 sm:h-11",
                        !liked && "bg-transparent hover:bg-white/15"
                      )}
                      onClick={() => {
                        if (!liked) {
                          trackRewardSignal("like", {
                            eventSlug: photo.event.slug,
                            photographerId: photo.photographer.id,
                            orientation: photo.orientation,
                          });
                        }
                        onToggleLike(photo);
                      }}
                    />
                  )}

                  {onToggleFavorite && (
                    <TikTokBookmarkButton
                      favorited={favorited}
                      size="md"
                      ariaLabel={favorited ? "นำออกจากรายการโปรด" : "บันทึกลงรายการโปรด"}
                      title={favorited ? "นำออกจากรายการโปรด (กด B)" : "บันทึกลงรายการโปรด (กด B)"}
                      className={cn(
                        "h-10 w-10 sm:h-11 sm:w-11",
                        !favorited && "bg-transparent hover:bg-white/15"
                      )}
                      onClick={() => {
                        if (!favorited) {
                          trackRewardSignal("save", {
                            eventSlug: photo.event.slug,
                            photographerId: photo.photographer.id,
                            orientation: photo.orientation,
                          });
                        }
                        onToggleFavorite(photo);
                      }}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      trackRewardSignal("story", { eventSlug: photo.event.slug });
                      setStoryPhoto(photo);
                    }}
                    aria-label="สร้างการ์ดแชร์ลง IG Story"
                    title="การ์ดแชร์ IG Story (9:16)"
                    className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-full text-white transition-all hover:bg-white/15 active:scale-90 sm:h-11 sm:w-auto sm:px-3"
                  >
                    <InstagramIcon className="h-[18px] w-[18px] text-[#f472b6] sm:h-4 sm:w-4" />
                    <span className="hidden text-xs font-medium md:inline">IG Story</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSelect(photo.id)}
                    aria-label="เพิ่มเข้าชุดดาวน์โหลด ZIP"
                    className={cn(
                      "inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-11 sm:w-11",
                      isSelected
                        ? "bg-[var(--accent-purple)] text-white"
                        : "text-white hover:bg-white/15"
                    )}
                  >
                    {isSelected ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInfoOpen((v) => !v)}
                    aria-label="ข้อมูลภาพถ่าย"
                    className={cn(
                      "inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-11 sm:w-11",
                      infoOpen ? "bg-white/20 text-white" : "text-white hover:bg-white/15"
                    )}
                  >
                    <Info className="h-4 w-4" />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMoreOpen((v) => !v)}
                      aria-label="เมนูเพิ่มเติม"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15 sm:h-11 sm:w-11"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    <AnimatePresence>
                      {moreOpen && (
                        <motion.div
                          key="lightbox-more"
                          initial={{ opacity: 0, y: 8, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.94 }}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="liquid-glass-strong absolute right-0 bottom-14 w-60 origin-bottom-right rounded-2xl p-1.5 text-left"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false);
                              setStoryPhoto(photo);
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
                          >
                            <InstagramIcon className="h-4 w-4 text-[#f472b6]" />
                            <span>สร้างการ์ด IG Story (9:16)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false);
                              void copyText(
                                `${window.location.origin}/p/${photo.short_code}`,
                                "ลิงก์รูปภาพ"
                              );
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
                          >
                            <Share2 className="h-4 w-4 opacity-80" />
                            <span>คัดลอกลิงก์รูปภาพ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false);
                              void copyText(`#${photo.short_code}`, "รหัสรูป");
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/10 sm:hidden"
                          >
                            <Copy className="h-4 w-4 opacity-80" />
                            <span>คัดลอกรหัสรูป #{photo.short_code}</span>
                          </button>
                          <div className="my-1 h-px bg-white/10" />
                          <button
                            type="button"
                            onClick={() => {
                              setMoreOpen(false);
                              onRequestTakedown(photo);
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--accent-rose)] transition-colors hover:bg-white/10"
                          >
                            <Flag className="h-4 w-4" />
                            <span>แจ้งขอลบรูป / ติดต่อแอดมิน</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>

            {/* Info Drawer (Right panel on PC/iPad, Bottom overlay on Mobile) */}
            <AnimatePresence>
              {infoOpen && (
                <motion.aside
                  key="lightbox-info"
                  data-lightbox-chrome="true"
                  onAnimationStart={() => setInfoSettled(false)}
                  onAnimationComplete={() => setInfoSettled(true)}
                  transformTemplate={(_, generated) =>
                    !generated || generated === "none"
                      ? infoSettled
                        ? "translate3d(0, 0, 0)"
                        : "translate3d(0, 0, 0.01px)"
                      : generated
                  }
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="liquid-glass-strong fixed inset-x-0 bottom-0 z-30 max-h-[65dvh] overscroll-contain overflow-y-auto rounded-t-[24px] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--text-primary)] md:static md:h-full md:max-h-none md:w-80 md:shrink-0 md:rounded-none md:border-l md:border-[var(--glass-border)] md:pb-5"
                >
                  <div className="flex items-center justify-between pb-3">
                    <h3 className="text-sm font-semibold">ข้อมูลภาพถ่าย</h3>
                    <button
                      type="button"
                      onClick={() => setInfoOpen(false)}
                      className="rounded-full p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <dl className="space-y-3 text-xs">
                    <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                      <dt className="text-[11px] text-[var(--text-muted)]">รหัสอ้างอิง</dt>
                      <dd className="tabular-nums mt-0.5 font-semibold">#{photo.short_code}</dd>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-[var(--text-muted)]">
                          {photo.is_external_submission ? "ผู้ส่งภาพภายนอก (ผ่านการตรวจรับโดยสภา)" : "ช่างภาพ / เจ้าของภาพ"}
                        </dt>
                        <dd className="font-medium">{photo.photographer.display_name}</dd>
                        {photo.photographer.department && (
                          <dd className="text-[11px] text-[var(--text-secondary)]">
                            {photo.photographer.department}
                          </dd>
                        )}
                        {photo.photographer.instagram_handle && (
                          <dd className="mt-1">
                            <a
                              href={`https://www.instagram.com/${encodeURIComponent(photo.photographer.instagram_handle.replace(/^@/, ""))}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-rose)] transition-opacity hover:opacity-85"
                            >
                              <span>IG {photo.photographer.instagram_handle}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </dd>
                        )}
                        {photo.camera_model && (
                          <dd className="mt-1 text-[11px] text-[var(--text-secondary)]">
                            {photo.camera_model}
                            {photo.lens_model ? ` • ${photo.lens_model}` : ""}
                          </dd>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div>
                        <dt className="text-[11px] text-[var(--text-muted)]">วันเวลาที่ถ่าย</dt>
                        <dd className="tabular-nums font-medium">
                          {formatThaiDateTime(photo.taken_at)}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Maximize2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div>
                        <dt className="text-[11px] text-[var(--text-muted)]">ขนาดต้นฉบับ</dt>
                        <dd className="tabular-nums font-medium">
                          {photo.width} × {photo.height} px • {formatBytes(photo.file_size)}
                        </dd>
                        <dd className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                          ดาวน์โหลด {photo.download_count.toLocaleString("th-TH")} • ถูกใจ{" "}
                          {likeCount.toLocaleString("th-TH")} • บันทึก{" "}
                          {favoriteCount.toLocaleString("th-TH")}
                        </dd>
                      </div>
                    </div>
                  </dl>

                  <div className="mt-5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setStoryPhoto(photo)}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
                    >
                      <InstagramIcon className="h-3.5 w-3.5" />
                      <span>สร้างการ์ดแชร์ลง IG Story (9:16)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestTakedown(photo)}
                      className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--accent-rose)]/40 bg-[var(--accent-rose-soft)] py-2.5 text-xs font-semibold text-[var(--accent-rose)] transition-transform active:scale-[0.98]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>แจ้งขอลบรูปภาพนี้ (PDPA)</span>
                    </button>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 9:16 IG Story Card Generator Sheet (opens cleanly above Lightbox at z-[90]) */}
      <StoryShareSheet photo={storyPhoto} onClose={() => setStoryPhoto(null)} />
    </>
  );
}
