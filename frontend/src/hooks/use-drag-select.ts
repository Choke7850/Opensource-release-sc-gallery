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

export interface DragSelectItem {
  id: string;
}

export interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface UseDragSelectOptions<T extends DragSelectItem> {
  /** Container element wrapping the selectable photo grid (or outer section). */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Full ordered list of currently loaded items. */
  items: T[];
  /** Currently selected item IDs. */
  selectedIds: Set<string>;
  /** Whether multi-select mode is currently active (enables instant horizontal slide-to-select on touch). */
  selectMode: boolean;
  /** Optional predicate to filter which items can be selected (e.g., ownership check in admin). */
  canSelect?: (item: T) => boolean;
  /** Optional maximum number of selectable items (e.g., maxZip in public gallery). */
  maxSelect?: number;
  /** Called whenever the active drag/slide gesture updates the selected set. */
  onChangeSelected: (next: Set<string>) => void;
  /** Called when a drag/slide gesture enters selection mode (e.g., from long-press or marquee). */
  onEnterSelectMode?: () => void;
  /** Called once per gesture if maxSelect cap is reached. */
  onLimitReached?: () => void;
  /** Whether drag-selection is enabled at all (e.g., false while modal/lightbox is open). */
  enabled?: boolean;
}

const LONG_PRESS_MS = 250;
const TOUCH_MOVE_CANCEL_PX = 10;
const MOUSE_DRAG_START_PX = 6;
const AUTO_SCROLL_EDGE_PX = 76;
const AUTO_SCROLL_MAX_SPEED = 18;

function triggerHaptic(ms = 16) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore unsupported platforms
    }
  }
}

function findCardFromPoint(x: number, y: number): { id: string; index: number } | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) return null;
  const card = el.closest<HTMLElement>("[data-select-id][data-select-index]");
  if (!card) return null;
  const id = card.dataset.selectId;
  const idx = Number(card.dataset.selectIndex);
  if (!id || Number.isNaN(idx)) return null;
  return { id, index: idx };
}

function findCardFromTarget(target: EventTarget | null): { id: string; index: number } | null {
  if (!(target instanceof HTMLElement)) return null;
  if (target.closest("button, a, input, select, textarea, [data-no-drag-select]")) return null;
  const card = target.closest<HTMLElement>("[data-select-id][data-select-index]");
  if (!card) return null;
  const id = card.dataset.selectId;
  const idx = Number(card.dataset.selectIndex);
  if (!id || Number.isNaN(idx)) return null;
  return { id, index: idx };
}

/**
 * Unified multi-selection engine for photo grids:
 * 1. Desktop (mouse/pen): Rubber-band marquee box selection with document-relative coords + viewport edge auto-scroll.
 * 2. Mobile (touch): Samsung Gallery-style slide-to-select:
 *    - Long-press (250ms) on any card -> haptic pulse -> drag finger across cards to auto-tick/untick contiguous range + edge auto-scroll.
 *    - When already in selectMode: instant horizontal swipe across cards locks straight into slide-to-select (while vertical swipe still scrolls normally).
 */
export function useDragSelect<T extends DragSelectItem>({
  containerRef,
  items,
  selectedIds,
  selectMode,
  canSelect,
  maxSelect,
  onChangeSelected,
  onEnterSelectMode,
  onLimitReached,
  enabled = true,
}: UseDragSelectOptions<T>) {
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [isTouchSliding, setIsTouchSliding] = useState(false);

  // Keep fresh refs so native event listeners never go stale or rebind mid-gesture
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const selectedRef = useRef(selectedIds);
  selectedRef.current = selectedIds;
  const selectModeRef = useRef(selectMode);
  selectModeRef.current = selectMode;
  const canSelectRef = useRef(canSelect);
  canSelectRef.current = canSelect;
  const maxSelectRef = useRef(maxSelect);
  maxSelectRef.current = maxSelect;
  const onChangeRef = useRef(onChangeSelected);
  onChangeRef.current = onChangeSelected;
  const onEnterRef = useRef(onEnterSelectMode);
  onEnterRef.current = onEnterSelectMode;
  const onLimitRef = useRef(onLimitReached);
  onLimitRef.current = onLimitReached;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // Suppress trailing synthetic click after any drag/slide gesture
  const suppressClickRef = useRef(false);
  const markSuppressClick = useCallback(() => {
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 180);
  }, []);

  const shouldSuppressClick = useCallback(() => suppressClickRef.current, []);

  // Auto-scroll RAF loop shared by desktop marquee & mobile slide-select
  const autoScrollVelocityRef = useRef(0);
  const autoScrollRafRef = useRef<number | null>(null);
  const activePointerClientRef = useRef<{ x: number; y: number } | null>(null);

  // Desktop marquee state ref
  const marqueeStateRef = useRef<{
    startPageX: number;
    startPageY: number;
    active: boolean;
    additive: boolean;
    baseSet: Set<string>;
    sweptIds: Set<string>;
    limitNotified: boolean;
  } | null>(null);

  // Mobile touch slide-to-select state ref
  const touchStateRef = useRef<{
    touchId: number;
    startClientX: number;
    startClientY: number;
    anchorIndex: number;
    anchorId: string;
    active: boolean;
    cancelled: boolean;
    action: "select" | "deselect";
    baseSet: Set<string>;
    lastAppliedIndex: number;
    limitNotified: boolean;
    timerId: number | null;
  } | null>(null);

  const stopAutoScroll = useCallback(() => {
    autoScrollVelocityRef.current = 0;
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const computeEdgeScrollSpeed = (clientY: number): number => {
    const vh = window.innerHeight;
    if (clientY < AUTO_SCROLL_EDGE_PX) {
      const ratio = 1 - Math.max(0, clientY) / AUTO_SCROLL_EDGE_PX;
      return -Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
    }
    if (clientY > vh - AUTO_SCROLL_EDGE_PX) {
      const ratio = 1 - Math.max(0, vh - clientY) / AUTO_SCROLL_EDGE_PX;
      return Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
    }
    return 0;
  };

  // Apply range [anchorIndex..targetIndex] for touch slide-to-select
  const applyTouchRange = useCallback((targetIndex: number) => {
    const st = touchStateRef.current;
    if (!st || !st.active) return;
    if (st.lastAppliedIndex === targetIndex) return;
    st.lastAppliedIndex = targetIndex;

    const list = itemsRef.current;
    const check = canSelectRef.current;
    const cap = maxSelectRef.current;
    const next = new Set<string>(st.baseSet);

    const [lo, hi] =
      st.anchorIndex <= targetIndex
        ? [st.anchorIndex, targetIndex]
        : [targetIndex, st.anchorIndex];

    for (let i = lo; i <= hi; i++) {
      const item = list[i];
      if (!item) continue;
      if (check && !check(item)) continue;
      if (st.action === "select") {
        if (cap && next.size >= cap && !next.has(item.id)) {
          if (!st.limitNotified) {
            st.limitNotified = true;
            onLimitRef.current?.();
          }
          break;
        }
        next.add(item.id);
      } else {
        next.delete(item.id);
      }
    }
    onChangeRef.current(next);
  }, []);

  // Recompute marquee box + intersected cards (in document coords so scrolling works seamlessly)
  const updateMarquee = useCallback((clientX: number, clientY: number) => {
    const st = marqueeStateRef.current;
    const container = containerRef.current;
    if (!st || !container) return;

    const curPageX = clientX + window.scrollX;
    const curPageY = clientY + window.scrollY;
    const dx = curPageX - st.startPageX;
    const dy = curPageY - st.startPageY;

    if (!st.active) {
      if (Math.hypot(dx, dy) < MOUSE_DRAG_START_PX) return;
      st.active = true;
      onEnterRef.current?.();
    }

    const leftPage = Math.min(st.startPageX, curPageX);
    const rightPage = Math.max(st.startPageX, curPageX);
    const topPage = Math.min(st.startPageY, curPageY);
    const bottomPage = Math.max(st.startPageY, curPageY);

    // Viewport rect for rendering the fixed marquee overlay
    const leftView = leftPage - window.scrollX;
    const topView = topPage - window.scrollY;
    const width = rightPage - leftPage;
    const height = bottomPage - topPage;
    setMarqueeRect({ left: leftView, top: topView, width, height });

    const list = itemsRef.current;
    const check = canSelectRef.current;
    const cap = maxSelectRef.current;
    const byId = new Map<string, T>();
    for (const item of list) byId.set(item.id, item);

    const cards = container.querySelectorAll<HTMLElement>("[data-select-id][data-select-index]");
    const visibleHitIds = new Set<string>();
    const visibleAllIds = new Set<string>();

    cards.forEach((el) => {
      const id = el.dataset.selectId;
      if (!id) return;
      visibleAllIds.add(id);
      const r = el.getBoundingClientRect();
      const rLeft = r.left + window.scrollX;
      const rRight = r.right + window.scrollX;
      const rTop = r.top + window.scrollY;
      const rBottom = r.bottom + window.scrollY;
      const intersects = !(
        rRight < leftPage ||
        rLeft > rightPage ||
        rBottom < topPage ||
        rTop > bottomPage
      );
      if (intersects) visibleHitIds.add(id);
    });

    // Update sweptIds: keep off-screen swept IDs (important for virtualized grids), sync visible ones
    for (const id of visibleAllIds) {
      if (visibleHitIds.has(id)) st.sweptIds.add(id);
      else st.sweptIds.delete(id);
    }

    const next = new Set<string>(st.additive ? st.baseSet : []);
    for (const id of st.sweptIds) {
      const item = byId.get(id);
      if (!item) continue;
      if (check && !check(item)) continue;
      if (cap && next.size >= cap && !next.has(id)) {
        if (!st.limitNotified) {
          st.limitNotified = true;
          onLimitRef.current?.();
        }
        break;
      }
      next.add(id);
    }
    onChangeRef.current(next);
  }, [containerRef]);

  const ensureAutoScrollLoop = useCallback(() => {
    if (autoScrollRafRef.current !== null) return;
    const tick = () => {
      const v = autoScrollVelocityRef.current;
      if (v === 0) {
        autoScrollRafRef.current = null;
        return;
      }
      window.scrollBy(0, v);
      const pt = activePointerClientRef.current;
      if (pt) {
        if (marqueeStateRef.current?.active) {
          updateMarquee(pt.x, pt.y);
        } else if (touchStateRef.current?.active) {
          const hit = findCardFromPoint(pt.x, pt.y);
          if (hit) applyTouchRange(hit.index);
        }
      }
      autoScrollRafRef.current = window.requestAnimationFrame(tick);
    };
    autoScrollRafRef.current = window.requestAnimationFrame(tick);
  }, [updateMarquee, applyTouchRange]);

  const activateTouchSlide = useCallback(() => {
    const st = touchStateRef.current;
    if (!st || st.active || st.cancelled) return;
    const item = itemsRef.current[st.anchorIndex];
    if (!item) return;
    if (canSelectRef.current && !canSelectRef.current(item)) return;

    st.active = true;
    setIsTouchSliding(true);
    triggerHaptic(18);
    onEnterRef.current?.();
    applyTouchRange(st.anchorIndex);
  }, [applyTouchRange]);

  const hasItems = items.length > 0;

  // Attach native mouse + touch listeners on containerRef & window
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const pointerTarget = container.closest("main") ?? container;

    // --- DESKTOP MOUSE / PEN MARQUEE ---
    const onPointerDown = (e: PointerEvent) => {
      if (!enabledRef.current) return;
      if (e.pointerType === "touch") return; // Touch is handled by dedicated Samsung slide engine below
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, select, input, textarea, [role='dialog'], [role='menu'], [data-no-drag-select]")) {
        return;
      }

      marqueeStateRef.current = {
        startPageX: e.clientX + window.scrollX,
        startPageY: e.clientY + window.scrollY,
        active: false,
        additive: e.shiftKey || e.ctrlKey || e.metaKey,
        baseSet: new Set(selectedRef.current),
        sweptIds: new Set(),
        limitNotified: false,
      };
      activePointerClientRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const st = marqueeStateRef.current;
      if (!st) return;
      activePointerClientRef.current = { x: e.clientX, y: e.clientY };
      const wasActive = st.active;
      updateMarquee(e.clientX, e.clientY);

      if (st.active) {
        if (!wasActive) {
          document.body.classList.add("select-none");
          window.getSelection()?.removeAllRanges();
        }
        const speed = computeEdgeScrollSpeed(e.clientY);
        autoScrollVelocityRef.current = speed;
        if (speed !== 0) ensureAutoScrollLoop();
        else stopAutoScroll();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const st = marqueeStateRef.current;
      if (!st) return;
      const wasActive = st.active;
      marqueeStateRef.current = null;
      activePointerClientRef.current = null;
      stopAutoScroll();
      setMarqueeRect(null);
      if (wasActive) {
        document.body.classList.remove("select-none");
        markSuppressClick();
      }
    };

    // --- MOBILE TOUCH SAMSUNG-GALLERY SLIDE-TO-SELECT ---
    let touchMoveBound = false;
    const detachTouchMove = () => {
      if (!touchMoveBound) return;
      touchMoveBound = false;
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", finishTouch);
      window.removeEventListener("touchcancel", finishTouch);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (!enabledRef.current) return;
      if (e.touches.length !== 1) {
        if (touchStateRef.current?.timerId !== null && touchStateRef.current) {
          window.clearTimeout(touchStateRef.current.timerId);
        }
        touchStateRef.current = null;
        detachTouchMove();
        setIsTouchSliding(false);
        stopAutoScroll();
        return;
      }

      const touch = e.touches[0];
      const hit = findCardFromTarget(e.target);
      if (!hit) return;

      const item = itemsRef.current[hit.index];
      if (!item) return;
      if (canSelectRef.current && !canSelectRef.current(item)) return;

      const baseSet = new Set(selectedRef.current);
      const alreadySelected = baseSet.has(item.id);

      const state = {
        touchId: touch.identifier,
        startClientX: touch.clientX,
        startClientY: touch.clientY,
        anchorIndex: hit.index,
        anchorId: item.id,
        active: false,
        cancelled: false,
        action: (alreadySelected ? "deselect" : "select") as "select" | "deselect",
        baseSet,
        lastAppliedIndex: -1,
        limitNotified: false,
        timerId: null as number | null,
      };

      state.timerId = window.setTimeout(() => {
        if (touchStateRef.current === state && !state.cancelled) {
          activateTouchSlide();
        }
      }, LONG_PRESS_MS);

      touchStateRef.current = state;
      activePointerClientRef.current = { x: touch.clientX, y: touch.clientY };

      // Dynamically bind non-passive touchmove ONLY while a photo card is actively touched
      if (!touchMoveBound) {
        touchMoveBound = true;
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("touchend", finishTouch);
        window.addEventListener("touchcancel", finishTouch);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = touchStateRef.current;
      if (!st || st.cancelled) return;

      let touch: Touch | null = null;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === st.touchId) {
          touch = e.touches[i];
          break;
        }
      }
      if (!touch) return;

      activePointerClientRef.current = { x: touch.clientX, y: touch.clientY };

      if (!st.active) {
        const dx = Math.abs(touch.clientX - st.startClientX);
        const dy = Math.abs(touch.clientY - st.startClientY);

        if (dx > TOUCH_MOVE_CANCEL_PX || dy > TOUCH_MOVE_CANCEL_PX) {
          if (st.timerId !== null) {
            window.clearTimeout(st.timerId);
            st.timerId = null;
          }
          // Samsung Gallery trick: when ALREADY in selectMode, a horizontal swipe immediately
          // locks into slide-to-select (while vertical swipe still scrolls the gallery smoothly!).
          if (selectModeRef.current && dx > dy * 1.15) {
            activateTouchSlide();
          } else {
            st.cancelled = true;
            detachTouchMove();
            return;
          }
        } else {
          return;
        }
      }

      // Active touch slide-to-select: prevent native scrolling so finger glides across cards!
      if (e.cancelable) e.preventDefault();

      const hit = findCardFromPoint(touch.clientX, touch.clientY);
      if (hit) {
        applyTouchRange(hit.index);
      }

      const speed = computeEdgeScrollSpeed(touch.clientY);
      autoScrollVelocityRef.current = speed;
      if (speed !== 0) ensureAutoScrollLoop();
      else stopAutoScroll();
    };

    const finishTouch = () => {
      detachTouchMove();
      const st = touchStateRef.current;
      if (!st) return;
      if (st.timerId !== null) {
        window.clearTimeout(st.timerId);
        st.timerId = null;
      }
      const wasActive = st.active;
      touchStateRef.current = null;
      activePointerClientRef.current = null;
      stopAutoScroll();
      setIsTouchSliding(false);
      if (wasActive) {
        markSuppressClick();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (touchStateRef.current?.active || suppressClickRef.current) {
        e.preventDefault();
      }
    };

    pointerTarget.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    container.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("contextmenu", onContextMenu);

    return () => {
      pointerTarget.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);

      container.removeEventListener("touchstart", onTouchStart);
      detachTouchMove();
      window.removeEventListener("contextmenu", onContextMenu);
      document.body.classList.remove("select-none");
      stopAutoScroll();
    };
  }, [
    containerRef,
    hasItems,
    updateMarquee,
    applyTouchRange,
    activateTouchSlide,
    ensureAutoScrollLoop,
    stopAutoScroll,
    markSuppressClick,
  ]);

  return {
    marqueeRect,
    isTouchSliding,
    shouldSuppressClick,
  };
}
