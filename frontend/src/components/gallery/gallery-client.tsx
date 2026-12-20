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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Maximize2, ScanFace, ShieldAlert, UploadCloud, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { detectPersonalClassroomQuery } from "@/lib/search-privacy";
import { openAiFaceModal } from "@/lib/ui-preferences";
import { trackRewardSignal } from "@/lib/rewards-tracker";
import { playTapSound } from "@/lib/sound-engine";
import {
  APPLY_FACE_FILTER_EVENT,
  CLEAR_FACE_FILTER_EVENT,
  computeConfidencePct,
  getLatestFaceFilterState,
  type FaceMatchBox,
  type FaceSearchResponse,
  type FaceServiceStatus,
  type GalleryFaceFilterState,
} from "@/lib/face-filter-bus";
import {
  ALL_EVENTS_SENTINEL,
  buildAPIPhotoQuery,
  buildURLQueryFromFilters,
  countActiveSecondaryFilters,
  EMPTY_FILTER_STATE,
  parseFiltersFromParams,
  resolveDefaultEventSlug,
} from "@/lib/filter-url";
import type {
  Announcement,
  EventSummary,
  GalleryFilterState,
  PhotoCard,
  PhotoFacets,
  PublicTrafficStatus,
} from "@/types/api";
import { useAuth } from "@/hooks/use-auth";
import { usePhotoEngagement } from "@/hooks/use-photo-engagement";
import { useEventDropAlerts } from "@/hooks/use-event-drop-alerts";
import { useToast } from "@/components/ui/toast-provider";
import { PublicHeader } from "@/components/layout/public-header";
import { TrafficAlertBanner } from "@/components/layout/traffic-alert-banner";
import { AnnouncementBanner } from "@/components/layout/announcement-banner";
import { PublicFooter } from "@/components/layout/software-info";
import { AlbumPillBar } from "@/components/filters/album-pill-bar";
import { ActiveFilterChips } from "@/components/filters/active-filter-chips";
import { FilterPanel } from "@/components/filters/filter-panel";
import { VirtualJustifiedGrid } from "@/components/gallery/virtual-justified-grid";
import { EndOfGalleryPicker } from "@/components/gallery/end-of-gallery-picker";
import { TrendingStrip } from "@/components/gallery/trending-strip";
import {
  loadGalleryMemorySnapshot,
  loadGalleryStorageMeta,
  saveGalleryMemorySnapshot,
  updateGalleryScrollY,
} from "@/lib/gallery-session-cache";
import { MultiSelectDock } from "@/components/gallery/multi-select-dock";
import { LightboxViewer } from "@/components/lightbox/lightbox-viewer";
import { TakedownModal } from "@/components/takedown/takedown-modal";
import {
  DisplaySettingsSheet,
  GRID_SCALE_STEPS,
  type GridScale,
} from "@/components/gallery/display-settings-sheet";

export interface GalleryClientInitialData {
  queryKey: string;
  events: EventSummary[];
  photos: PhotoCard[];
  facets: PhotoFacets | null;
  nextCursor?: string;
  hasMore: boolean;
  announcements: Announcement[];
  trafficStatus: PublicTrafficStatus | null;
  trendingEventSlug?: string;
  trendingPhotos?: PhotoCard[];
}

export function GalleryClient({ initialData }: { initialData?: GalleryClientInitialData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { config } = useAuth();
  const { pushToast } = useToast();

  const maxZip = config?.bulk_zip_max_photos ?? 30;

  const rawFilters = useMemo(
    () => parseFiltersFromParams(new URLSearchParams(searchParams.toString())),
    [searchParams]
  );

  const [events, setEvents] = useState<EventSummary[]>(initialData?.events ?? []);
  const handleUpdateAlertCount = useCallback((eventId: string, nextCount: number) => {
    setEvents((prev) =>
      prev.map((e) => (e.id === eventId ? { ...e, alert_count: nextCount } : e))
    );
  }, []);
  const dropAlerts = useEventDropAlerts(handleUpdateAlertCount);

  const filters = useMemo(
    () => ({
      ...rawFilters,
      event: resolveDefaultEventSlug(rawFilters.event, events),
    }),
    [rawFilters, events]
  );

  const currentQueryKey = useMemo(() => buildAPIPhotoQuery(filters, undefined, 48), [filters]);
  const cachedSnapOnInit = useMemo(
    () => (typeof window !== "undefined" ? loadGalleryMemorySnapshot(currentQueryKey) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentQueryKey]
  );
  const hasHydratedMatch = Boolean(initialData && initialData.queryKey === currentQueryKey);
  const consumedInitialRef = useRef(false);
  const pendingRestoreScrollRef = useRef<number | null>(
    cachedSnapOnInit && cachedSnapOnInit.scrollY > 40 ? cachedSnapOnInit.scrollY : null
  );
  const pendingTargetCountRef = useRef<number>(0);

  const [searchInput, setSearchInput] = useState(rawFilters.q);
  const [facets, setFacets] = useState<PhotoFacets | null>(
    cachedSnapOnInit?.facets ?? initialData?.facets ?? null
  );
  const [photos, setPhotos] = useState<PhotoCard[]>(
    cachedSnapOnInit?.photos ?? initialData?.photos ?? []
  );
  const [appendedEventSlugs, setAppendedEventSlugs] = useState<string[]>(
    cachedSnapOnInit?.appendedEventSlugs ?? []
  );
  const [continuationEventSlug, setContinuationEventSlug] = useState<string | null>(
    cachedSnapOnInit?.appendedEventSlugs?.length
      ? cachedSnapOnInit.appendedEventSlugs[cachedSnapOnInit.appendedEventSlugs.length - 1]
      : null
  );
  const [appendingSlug, setAppendingSlug] = useState<string | null>(null);
  const [trendingPhotos, setTrendingPhotos] = useState<PhotoCard[]>(
    initialData?.trendingPhotos ?? []
  );
  const [shufflePhotos, setShufflePhotos] = useState<PhotoCard[]>([]);
  const [shuffleLoading, setShuffleLoading] = useState(false);
  const [shuffleLoadingMore, setShuffleLoadingMore] = useState(false);
  const [shuffleHasMore, setShuffleHasMore] = useState(true);
  const consumedInitialTrendingRef = useRef(false);
  const photoIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of photos) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push(p.id);
      }
    }
    for (const p of trendingPhotos) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push(p.id);
      }
    }
    for (const p of shufflePhotos) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push(p.id);
      }
    }
    return out;
  }, [photos, trendingPhotos, shufflePhotos]);
  const engagement = usePhotoEngagement(photoIds);
  const [nextCursor, setNextCursor] = useState<string | undefined>(
    cachedSnapOnInit ? cachedSnapOnInit.nextCursor : initialData?.nextCursor
  );
  const [hasMore, setHasMore] = useState(
    cachedSnapOnInit ? cachedSnapOnInit.hasMore : (initialData?.hasMore ?? false)
  );
  const [loadingInitial, setLoadingInitial] = useState(
    !cachedSnapOnInit && !hasHydratedMatch
  );
  const [loadingMore, setLoadingMore] = useState(false);

  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [gridScale, setGridScale] = useState<GridScale>(100);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastSelectedIdx = useRef<number | null>(null);
  const [mobileCols, setMobileCols] = useState<1 | 2 | 3>(2);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [lightboxSource, setLightboxSource] = useState<"grid" | "trending" | "shuffle">("grid");
  const [takedownPhoto, setTakedownPhoto] = useState<PhotoCard | null>(null);

  // Main Page AI Face Filter + Face Circle Overlay state
  const [faceFilter, setFaceFilter] = useState<GalleryFaceFilterState | null>(() =>
    getLatestFaceFilterState()
  );
  const [faceFilterLoading, setFaceFilterLoading] = useState(false);
  const [showFaceCircles, setShowFaceCircles] = useState(true);

  useEffect(() => {
    const onApply = (e: Event) => {
      const detail = (e as CustomEvent<GalleryFaceFilterState>).detail;
      if (detail) {
        setFaceFilter(detail);
        setShowFaceCircles(true);
        trackRewardSignal("face_search");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    const onClear = () => setFaceFilter(null);
    window.addEventListener(APPLY_FACE_FILTER_EVENT, onApply);
    window.addEventListener(CLEAR_FACE_FILTER_EVENT, onClear);
    return () => {
      window.removeEventListener(APPLY_FACE_FILTER_EVENT, onApply);
      window.removeEventListener(CLEAR_FACE_FILTER_EVENT, onClear);
    };
  }, []);

  const handleTriggerMainFaceFilter = useCallback(async () => {
    if (faceFilter) {
      openAiFaceModal();
      return;
    }
    setFaceFilterLoading(true);
    try {
      const stRes = await apiFetch<FaceServiceStatus>("/api/v1/face/status");
      const st = stRes.data;
      if (st?.has_consent && st.has_saved_profile && !st.is_banned) {
        const res = await apiFetch<FaceSearchResponse>("/api/v1/face/my-photos");
        if (res.data) {
          setFaceFilter({
            profileId: res.data.profile_id,
            profileLabel: res.data.profile_label || "ใบหน้าของฉัน",
            anglesUsed: res.data.angles_used || st.saved_angles_count || 1,
            searchMs: res.data.search_ms,
            matches: res.data.matches,
            namedProfiles: st.named_profiles,
          });
          setShowFaceCircles(true);
          pushToast({
            title: `AI กรองใบหน้า: พบ ${res.data.total_matches.toLocaleString("th-TH")} รูป`,
            description: `แสดงวงกลมไฮไลต์ใบหน้าพร้อมเปอร์เซ็นต์ความเหมือนแล้ว`,
            tone: "success",
          });
          return;
        }
      }
      openAiFaceModal();
    } catch {
      openAiFaceModal();
    } finally {
      setFaceFilterLoading(false);
    }
  }, [faceFilter, pushToast]);

  const handleSwitchNamedFaceProfile = useCallback(
    async (profileId: string, label: string) => {
      setFaceFilterLoading(true);
      try {
        const res = await apiFetch<FaceSearchResponse>(
          `/api/v1/face/my-photos?profile_id=${encodeURIComponent(profileId)}`
        );
        if (res.data) {
          setFaceFilter((prev) => ({
            profileId,
            profileLabel: res.data.profile_label || label,
            anglesUsed: res.data.angles_used || 1,
            searchMs: res.data.search_ms,
            matches: res.data.matches,
            namedProfiles: prev?.namedProfiles,
          }));
        }
      } catch {
        pushToast({ title: "ไม่สามารถสลับโปรไฟล์ใบหน้าได้", tone: "error" });
      } finally {
        setFaceFilterLoading(false);
      }
    },
    [pushToast]
  );

  const faceMatchMap = useMemo(() => {
    const map = new Map<string, FaceMatchBox>();
    if (!faceFilter) return map;
    for (const m of faceFilter.matches) {
      map.set(m.photo.id, {
        bbox_x: m.bbox_x,
        bbox_y: m.bbox_y,
        bbox_w: m.bbox_w,
        bbox_h: m.bbox_h,
        similarity: m.similarity,
        confidence_pct: computeConfidencePct(m.similarity, m.confidence_pct),
      });
    }
    return map;
  }, [faceFilter]);

  const displayedPhotos = useMemo(() => {
    if (!faceFilter) return photos;
    let list = faceFilter.matches.map((m) => m.photo);
    if (filters.event && filters.event !== ALL_EVENTS_SENTINEL) {
      list = list.filter((p) => p.event.slug === filters.event);
    }
    if (filters.albums.length > 0) {
      const aSet = new Set(filters.albums);
      list = list.filter((p) => aSet.has(p.album.slug));
    }
    return list;
  }, [faceFilter, photos, filters.event, filters.albums]);

  // Restore saved display density scale from localStorage
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("scphoto_grid_scale"));
      if ((GRID_SCALE_STEPS as readonly number[]).includes(saved)) {
        setGridScale(saved as GridScale);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleChangeGridScale = useCallback((next: GridScale) => {
    setGridScale(next);
    try {
      localStorage.setItem("scphoto_grid_scale", String(next));
    } catch {
      // ignore
    }
  }, []);

  const bumpLocalDownloads = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    setPhotos((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, download_count: p.download_count + 1 } : p))
    );
    setTrendingPhotos((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, download_count: p.download_count + 1 } : p))
    );
    setShufflePhotos((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, download_count: p.download_count + 1 } : p))
    );
    if (ids.length > 0) {
      trackRewardSignal("download", {
        eventSlug: filters.event || undefined,
        count: ids.length,
      });
    }
  }, [filters.event]);

  // Track AI search signals for rewards & personalization
  useEffect(() => {
    if (filters.q.trim() || filters.aiCategory) {
      trackRewardSignal("ai_search", { eventSlug: filters.event || undefined });
    }
  }, [filters.q, filters.aiCategory, filters.event]);

  // Full macOS (Cmd ⌘) + Windows (Ctrl) keyboard shortcut parity on the main gallery
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxIdx !== null || takedownPhoto) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      const mod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl+K or '/' focuses search bar identically on Mac & Windows
      if ((mod && e.key.toLowerCase() === "k") || (!isTyping && !mod && e.key === "/")) {
        e.preventDefault();
        playTapSound();
        window.dispatchEvent(new Event("scphoto:focus-search"));
        return;
      }

      if (isTyping) return;

      // F opens FilterPanel
      if (!mod && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        playTapSound();
        setFilterPanelOpen((v) => !v);
        return;
      }

      // S toggles Select Mode for ZIP download
      if (!mod && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        playTapSound();
        setSelectMode((v) => {
          if (v) {
            setSelectedIds(new Set());
            lastSelectedIdx.current = null;
            return false;
          }
          return true;
        });
        return;
      }

      // Cmd/Ctrl+A selects up to maxZip visible photos when Select Mode is open
      if (mod && e.key.toLowerCase() === "a" && selectMode) {
        e.preventDefault();
        const next = new Set<string>();
        for (const p of displayedPhotos) {
          if (next.size >= maxZip) break;
          next.add(p.id);
        }
        setSelectedIds(next);
        pushToast({
          title: `เลือกแล้ว ${next.size} รูป (สูงสุด ${maxZip} รูปต่อ ZIP)`,
          tone: "info",
        });
        return;
      }

      if (e.key === "Escape") {
        if (filterPanelOpen) {
          setFilterPanelOpen(false);
        } else if (displaySettingsOpen) {
          setDisplaySettingsOpen(false);
        } else if (selectMode) {
          setSelectMode(false);
          setSelectedIds(new Set());
          lastSelectedIdx.current = null;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    lightboxIdx,
    takedownPhoto,
    selectMode,
    filterPanelOpen,
    displaySettingsOpen,
    displayedPhotos,
    maxZip,
    pushToast,
  ]);

  // Show auth error toast if redirected from OAuth callback
  useEffect(() => {
    const authErr = searchParams.get("auth_error");
    if (!authErr) return;
    const msg =
      authErr === "PUBLIC_SCHOOL_EMAIL_ONLY"
        ? "หน้าแกลเลอรี่หลักอนุญาตให้เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu) เท่านั้น"
        : authErr === "ADMIN_ACCESS_DENIED"
          ? "บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้านสภานักเรียน"
          : authErr === "AUTH_DOMAIN_NOT_ALLOWED"
            ? "กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu)"
            : "ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง";
    pushToast({ title: "เข้าสู่ระบบไม่สำเร็จ", description: msg, tone: "error" });
  }, [searchParams, pushToast]);

  // Load published events once (skip if already provided by SSR)
  useEffect(() => {
    if (initialData && initialData.events.length > 0) return;
    apiFetch<EventSummary[]>("/api/v1/events")
      .then((res) => setEvents(res.data ?? []))
      .catch(() => {});
  }, [initialData]);

  const updateFilters = useCallback(
    (patch: Partial<GalleryFilterState>) => {
      const merged: GalleryFilterState = { ...rawFilters, ...patch };
      const qs = buildURLQueryFromFilters(merged);
      router.replace(qs ? `/?${qs}` : "/", { scroll: false });
    },
    [rawFilters, router]
  );

  // Sync search input with URL without clobbering fast typing (Thai IME / rapid keystrokes)
  const lastCommittedQueryRef = useRef(rawFilters.q.trim());
  const searchInputRef = useRef(searchInput);
  searchInputRef.current = searchInput;

  useEffect(() => {
    const urlQ = filters.q.trim();
    // Only overwrite local input when URL changed externally (e.g. "ล้างทั้งหมด", chip close, Back/Forward)
    if (urlQ !== lastCommittedQueryRef.current) {
      lastCommittedQueryRef.current = urlQ;
      if (urlQ !== searchInputRef.current.trim()) {
        setSearchInput(filters.q);
      }
    }
  }, [filters.q]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === lastCommittedQueryRef.current) return;
    const timer = window.setTimeout(() => {
      const latest = searchInputRef.current.trim();
      if (latest !== lastCommittedQueryRef.current) {
        lastCommittedQueryRef.current = latest;
        updateFilters({ q: latest });
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [searchInput, updateFilters]);

  // Fetch initial photos + facets whenever filters change (restore from memory cache first so returning keeps exact position!)
  useEffect(() => {
    const cached = loadGalleryMemorySnapshot(currentQueryKey);
    if (cached && cached.photos.length > 0) {
      consumedInitialRef.current = true;
      setPhotos(cached.photos);
      setFacets(cached.facets);
      setNextCursor(cached.nextCursor);
      setHasMore(cached.hasMore);
      setAppendedEventSlugs(cached.appendedEventSlugs ?? []);
      setContinuationEventSlug(
        cached.appendedEventSlugs?.length
          ? cached.appendedEventSlugs[cached.appendedEventSlugs.length - 1]
          : null
      );
      setLoadingInitial(false);
      if (cached.scrollY > 40) {
        pendingRestoreScrollRef.current = cached.scrollY;
      }
      return;
    }

    if (!consumedInitialRef.current && hasHydratedMatch) {
      consumedInitialRef.current = true;
      setLoadingInitial(false);
      const stored = loadGalleryStorageMeta(currentQueryKey);
      if (stored && stored.scrollY > 60) {
        pendingRestoreScrollRef.current = stored.scrollY;
        pendingTargetCountRef.current = Math.min(288, stored.loadedCount);
      }
      return;
    }
    consumedInitialRef.current = true;

    const controller = new AbortController();
    setLoadingInitial(true);
    setPhotos([]);
    setNextCursor(undefined);
    setHasMore(false);
    setAppendedEventSlugs([]);
    setContinuationEventSlug(null);

    const photoQS = buildAPIPhotoQuery(filters, undefined, 48, true);
    const facetQS = buildAPIPhotoQuery(filters, undefined, 1, false);

    Promise.all([
      apiFetch<PhotoCard[]>(`/api/v1/photos?${photoQS}`, { signal: controller.signal }),
      apiFetch<PhotoFacets>(`/api/v1/photos/facets?${facetQS}`, { signal: controller.signal }),
    ])
      .then(([photoRes, facetRes]) => {
        setPhotos(photoRes.data ?? []);
        setNextCursor(photoRes.pagination?.next_cursor);
        setHasMore(Boolean(photoRes.pagination?.has_more));
        setFacets(facetRes.data ?? null);
        const stored = loadGalleryStorageMeta(currentQueryKey);
        if (stored && stored.scrollY > 60) {
          pendingRestoreScrollRef.current = stored.scrollY;
          pendingTargetCountRef.current = Math.min(288, stored.loadedCount);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingInitial(false);
      });

    return () => controller.abort();
  }, [filters, hasHydratedMatch, currentQueryKey]);

  // Continuously persist memory + sessionStorage snapshot so switching pages/tabs resumes at exact spot
  useEffect(() => {
    if (loadingInitial || photos.length === 0 || typeof window === "undefined") return;
    if (window.location.pathname !== "/") return;
    const url = window.location.pathname + window.location.search;
    saveGalleryMemorySnapshot({
      queryKey: currentQueryKey,
      url,
      photos,
      facets,
      nextCursor,
      hasMore,
      scrollY: window.scrollY,
      appendedEventSlugs,
      savedAt: Date.now(),
    });
  }, [currentQueryKey, photos, facets, nextCursor, hasMore, appendedEventSlugs, loadingInitial]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: number | null = null;
    const persistNow = () => {
      if (loadingInitial || photos.length === 0) return;
      if (window.location.pathname !== "/") return;
      const url = window.location.pathname + window.location.search;
      updateGalleryScrollY(currentQueryKey, url, window.scrollY, photos.length);
    };
    const onScroll = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        persistNow();
      }, 160);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") persistNow();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persistNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      persistNow();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persistNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [currentQueryKey, loadingInitial, photos.length]);

  // Restore saved scroll position once virtualized grid height is ready
  useEffect(() => {
    if (loadingInitial || photos.length === 0) return;
    const targetY = pendingRestoreScrollRef.current;
    if (targetY === null || targetY <= 0) return;

    // If sessionStorage restored after a full tab reload, load missing pages first so height matches
    if (pendingTargetCountRef.current > photos.length && hasMore && !loadingMore && nextCursor) {
      return;
    }

    let attempts = 0;
    let rafId = 0;
    const tryRestore = () => {
      attempts++;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (maxScroll >= targetY - 120 || attempts >= 18) {
        window.scrollTo({ top: Math.min(targetY, maxScroll), behavior: "instant" as ScrollBehavior });
        pendingRestoreScrollRef.current = null;
        pendingTargetCountRef.current = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tryRestore);
    };
    rafId = window.requestAnimationFrame(tryRestore);
    return () => window.cancelAnimationFrame(rafId);
  }, [loadingInitial, photos.length, hasMore, loadingMore, nextCursor]);

  // Fetch trending strip whenever the selected event changes
  useEffect(() => {
    if (
      !consumedInitialTrendingRef.current &&
      initialData?.trendingPhotos !== undefined &&
      initialData.trendingEventSlug === filters.event
    ) {
      consumedInitialTrendingRef.current = true;
      return;
    }
    consumedInitialTrendingRef.current = true;

    const controller = new AbortController();
    const qs = filters.event
      ? `limit=12&event=${encodeURIComponent(filters.event)}`
      : "limit=12";
    apiFetch<PhotoCard[]>(`/api/v1/photos/trending?${qs}`, { signal: controller.signal })
      .then((res) => setTrendingPhotos(res.data ?? []))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [filters.event, initialData]);

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore || !nextCursor) return;
    setLoadingMore(true);
    const activeFilterForMore: GalleryFilterState = continuationEventSlug
      ? { ...EMPTY_FILTER_STATE, event: continuationEventSlug, sort: filters.sort }
      : filters;
    const qs = buildAPIPhotoQuery(activeFilterForMore, nextCursor, 48, true);
    apiFetch<PhotoCard[]>(`/api/v1/photos?${qs}`)
      .then((res) => {
        const incoming = res.data ?? [];
        setPhotos((prev) => {
          const existing = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((p) => !existing.has(p.id))];
        });
        setNextCursor(res.pagination?.next_cursor);
        setHasMore(Boolean(res.pagination?.has_more));
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  }, [loadingMore, hasMore, nextCursor, filters, continuationEventSlug]);

  // Auto-chain pages when restoring a deep scroll position after a full browser tab reload
  useEffect(() => {
    if (
      pendingTargetCountRef.current > photos.length &&
      hasMore &&
      !loadingMore &&
      !loadingInitial &&
      nextCursor
    ) {
      loadMore();
    }
  }, [photos.length, hasMore, loadingMore, loadingInitial, nextCursor, loadMore]);

  const handleAppendEventToFeed = useCallback(
    (slug: string) => {
      if (appendingSlug) return;
      setAppendingSlug(slug);
      const qs = buildAPIPhotoQuery(
        { ...EMPTY_FILTER_STATE, event: slug, sort: filters.sort },
        undefined,
        48
      );
      apiFetch<PhotoCard[]>(`/api/v1/photos?${qs}`)
        .then((res) => {
          const incoming = res.data ?? [];
          setPhotos((prev) => {
            const existing = new Set(prev.map((p) => p.id));
            return [...prev, ...incoming.filter((p) => !existing.has(p.id))];
          });
          setContinuationEventSlug(slug);
          setAppendedEventSlugs((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
          setNextCursor(res.pagination?.next_cursor);
          setHasMore(Boolean(res.pagination?.has_more));
          const evTitle = events.find((e) => e.slug === slug)?.title ?? slug;
          pushToast({
            title: `นำภาพงาน "${evTitle}" มาแสดงต่อด้านล่างแล้ว`,
            description: "เลื่อนลงเพื่อชมภาพต่อได้ทันที",
            tone: "success",
          });
        })
        .catch(() => {
          pushToast({ title: "ไม่สามารถโหลดภาพจากกิจกรรมนี้ได้", tone: "error" });
        })
        .finally(() => setAppendingSlug(null));
    },
    [appendingSlug, filters.sort, events, pushToast]
  );

  const openShuffleMode = useCallback(() => {
    if (shuffleLoading) return;
    setShuffleLoading(true);
    setShuffleHasMore(true);
    apiFetch<PhotoCard[]>("/api/v1/photos/random?limit=24")
      .then((res) => {
        const list = res.data ?? [];
        if (list.length === 0) {
          pushToast({ title: "ยังไม่มีรูปภาพสำหรับสุ่มความทรงจำ", tone: "info" });
          return;
        }
        setShufflePhotos(list);
        setShuffleHasMore(list.length >= 12);
        setLightboxSource("shuffle");
        setLightboxIdx(0);
      })
      .catch(() => {
        pushToast({ title: "ไม่สามารถสุ่มภาพได้ในขณะนี้", tone: "error" });
      })
      .finally(() => setShuffleLoading(false));
  }, [shuffleLoading, pushToast]);

  const loadMoreShuffle = useCallback(() => {
    if (shuffleLoadingMore || !shuffleHasMore) return;
    setShuffleLoadingMore(true);
    const exclude = shufflePhotos
      .slice(-150)
      .map((p) => p.id)
      .join(",");
    const qs = exclude ? `limit=24&exclude=${encodeURIComponent(exclude)}` : "limit=24";
    apiFetch<PhotoCard[]>(`/api/v1/photos/random?${qs}`)
      .then((res) => {
        const incoming = res.data ?? [];
        if (incoming.length === 0) {
          setShuffleHasMore(false);
          return;
        }
        setShufflePhotos((prev) => {
          const existing = new Set(prev.map((p) => p.id));
          const fresh = incoming.filter((p) => !existing.has(p.id));
          if (fresh.length === 0) {
            setShuffleHasMore(false);
            return prev;
          }
          return [...prev, ...fresh];
        });
      })
      .catch(() => {})
      .finally(() => setShuffleLoadingMore(false));
  }, [shuffleLoadingMore, shuffleHasMore, shufflePhotos]);

  const toggleSelectPhoto = useCallback(
    (photoId: string, globalIndex: number, shiftKey: boolean) => {
      setSelectMode(true);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastSelectedIdx.current !== null) {
          const [start, end] =
            lastSelectedIdx.current < globalIndex
              ? [lastSelectedIdx.current, globalIndex]
              : [globalIndex, lastSelectedIdx.current];
          for (let i = start; i <= end; i++) {
            const p = photos[i];
            if (!p) continue;
            if (next.size >= maxZip && !next.has(p.id)) {
              pushToast({
                title: `เลือกได้สูงสุด ${maxZip} รูปต่อการโหลด ZIP 1 ครั้ง`,
                tone: "info",
              });
              break;
            }
            next.add(p.id);
          }
          return next;
        }

        if (next.has(photoId)) {
          next.delete(photoId);
        } else {
          if (next.size >= maxZip) {
            pushToast({
              title: `เลือกได้สูงสุด ${maxZip} รูปต่อการโหลด ZIP 1 ครั้ง`,
              tone: "info",
            });
            return prev;
          }
          next.add(photoId);
        }
        lastSelectedIdx.current = globalIndex;
        return next;
      });
    },
    [photos, maxZip, pushToast]
  );

  const selectGroupIds = useCallback(
    (ids: string[]) => {
      setSelectMode(true);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (next.size >= maxZip) {
            pushToast({
              title: `เลือกครบเพดาน ${maxZip} รูปแล้ว`,
              tone: "info",
            });
            break;
          }
          next.add(id);
        }
        return next;
      });
    },
    [maxZip, pushToast]
  );

  const activeFilterCount = countActiveSecondaryFilters(filters);
  const searchPrivacyWarning = useMemo(
    () => detectPersonalClassroomQuery(searchInput || filters.q),
    [searchInput, filters.q]
  );
  const isUploadBatchView = Boolean(
    filters.uploadedBy || filters.uploadedFrom || filters.uploadedTo
  );

  // Scroll smoothly to top when jumping into a specific upload batch from a notification
  useEffect(() => {
    if (isUploadBatchView && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [isUploadBatchView, filters.uploadedBy, filters.uploadedFrom, filters.uploadedTo]);

  return (
    <div className="flex min-h-dvh flex-col bg-transparent">
      <PublicHeader
        events={events}
        activeEventSlug={filters.event}
        onSelectEvent={(slug) =>
          updateFilters({
            ...EMPTY_FILTER_STATE,
            event: slug === "" ? ALL_EVENTS_SENTINEL : slug,
          })
        }
        searchQuery={searchInput}
        onSearchChange={setSearchInput}
        activeFilterCount={activeFilterCount}
        onOpenFilters={() => setFilterPanelOpen(true)}
        gridScale={gridScale}
        onOpenDisplaySettings={() => setDisplaySettingsOpen(true)}
        selectMode={selectMode}
        onToggleSelectMode={() => {
          if (selectMode) {
            setSelectMode(false);
            setSelectedIds(new Set());
            lastSelectedIdx.current = null;
          } else {
            setSelectMode(true);
          }
        }}
        mobileCols={mobileCols}
        onCycleMobileCols={() =>
          setMobileCols((c) => (c === 2 ? 3 : c === 3 ? 1 : 2))
        }
      />

      <main className="flex-1">
        <TrafficAlertBanner initialStatus={initialData?.trafficStatus} />

        <AnnouncementBanner initialItems={initialData?.announcements} />

      <AlbumPillBar
        albums={facets?.albums ?? []}
        selectedAlbums={filters.albums}
        onToggleAlbum={(slug) => {
          const exists = filters.albums.includes(slug);
          updateFilters({
            albums: exists
              ? filters.albums.filter((a) => a !== slug)
              : [...filters.albums, slug],
          });
        }}
        onClearAlbums={() => updateFilters({ albums: [] })}
        dates={facets?.dates ?? []}
        selectedDate={filters.date}
        onSelectDate={(ymd) => updateFilters({ date: ymd, dateFrom: "", dateTo: "" })}
        sort={filters.sort}
        onChangeSort={(nextSort) => updateFilters({ sort: nextSort })}
        onOpenShuffle={openShuffleMode}
        shuffleLoading={shuffleLoading}
        faceFilterActive={Boolean(faceFilter)}
        faceFilterLabel={faceFilter?.profileLabel}
        faceFilterCount={displayedPhotos.length}
        faceFilterLoading={faceFilterLoading}
        onTriggerFaceFilter={() => void handleTriggerMainFaceFilter()}
      />

      <ActiveFilterChips
        filters={filters}
        facets={facets}
        onPatch={updateFilters}
        onResetAll={() =>
          updateFilters({
            ...EMPTY_FILTER_STATE,
            event: rawFilters.event,
          })
        }
      />

      {searchPrivacyWarning.matched && (
        <div className="mx-auto max-w-[1800px] px-3 pt-2.5 md:px-6">
          <div className="liquid-glass flex flex-col gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/10 p-3.5 md:flex-row md:items-center md:justify-between md:px-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-300 md:text-sm">
                  {searchPrivacyWarning.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)] md:text-xs">
                  {searchPrivacyWarning.description}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 md:pl-0">
              <button
                type="button"
                onClick={() => openAiFaceModal()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
              >
                <ScanFace className="h-3.5 w-3.5" />
                <span>ใช้ AI หาใบหน้าตัวเอง</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  updateFilters({ q: "" });
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                <span>ล้างคำค้นหา</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {faceFilter && (
        <div className="mx-auto max-w-[1800px] px-3 pt-2.5 md:px-6">
          <div className="liquid-glass flex flex-col gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/8 p-3.5 md:flex-row md:items-center md:justify-between md:px-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                <ScanFace className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[var(--text-primary)] md:text-sm">
                  AI กรองตามใบหน้า: {faceFilter.profileLabel} ({displayedPhotos.length.toLocaleString("th-TH")} รูป)
                </p>
                <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  วิเคราะห์จาก {faceFilter.anglesUsed} มุม • ใช้เวลา {faceFilter.searchMs} ms •
                  {displayedPhotos.length !== faceFilter.matches.length
                    ? ` (พบทั้งหมด ${faceFilter.matches.length} รูปในทุกกิจกรรม)`
                    : " แสดงวงกลมไฮไลต์ตำแหน่งใบหน้าพร้อมเปอร์เซ็นต์ความเหมือน"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {faceFilter.namedProfiles && faceFilter.namedProfiles.length > 1 && (
                <div className="flex flex-wrap items-center gap-1">
                  {faceFilter.namedProfiles.map((np) => (
                    <button
                      key={np.id}
                      type="button"
                      disabled={faceFilterLoading}
                      onClick={() => void handleSwitchNamedFaceProfile(np.id, np.label)}
                      className={`h-8 rounded-full px-3 text-[11px] font-semibold transition-colors ${
                        faceFilter.profileId === np.id
                          ? "bg-emerald-600 text-white"
                          : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                      }`}
                    >
                      {np.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowFaceCircles((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                {showFaceCircles ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span>{showFaceCircles ? "วงกลมใบหน้า: เปิด" : "วงกลมใบหน้า: ปิด"}</span>
              </button>

              <button
                type="button"
                onClick={() => openAiFaceModal()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <ScanFace className="h-3.5 w-3.5" />
                <span>จัดการ/เพิ่ม 3 มุม</span>
              </button>

              <button
                type="button"
                onClick={() => setFaceFilter(null)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                <span>ปิดตัวกรองใบหน้า</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isUploadBatchView && (
        <div className="mx-auto max-w-[1800px] px-3 pt-2.5 md:px-6">
          <div className="liquid-glass flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--accent-purple)]/35 px-3.5 py-2.5 md:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                <UploadCloud className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                  ชุดภาพที่เพิ่งอัปโหลดใหม่
                  {filters.batchLabel ? ` • โดย ${filters.batchLabel}` : ""}
                </p>
                <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  {loadingInitial
                    ? "กำลังดึงภาพชุดนี้..."
                    : `พบทั้งหมด ${(facets?.total_matching ?? photos.length).toLocaleString("th-TH")} รูปในชุดนี้`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!loadingInitial && photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxSource("grid");
                    setLightboxIdx(0);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>เปิดดูเต็มจอ</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  updateFilters({
                    uploadedBy: "",
                    uploadedFrom: "",
                    uploadedTo: "",
                    batchLabel: "",
                    albums: [],
                    sort: "newest_taken",
                  })
                }
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                <span>ดูภาพทั้งหมด</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isUploadBatchView &&
        !faceFilter &&
        filters.sort === "newest_taken" &&
        filters.albums.length === 0 &&
        !filters.q.trim() &&
        activeFilterCount === 0 &&
        !selectMode && (
          <TrendingStrip
            photos={trendingPhotos}
            eventTitle={events.find((e) => e.slug === filters.event)?.title}
            onOpenPhoto={(idx) => {
              setLightboxSource("trending");
              setLightboxIdx(idx);
            }}
            onViewAllTrending={() => updateFilters({ sort: "trending" })}
            isLiked={engagement.isLiked}
            getLikeCount={engagement.getLikeCount}
            onToggleLike={(photo) => void engagement.toggleLike(photo)}
          />
        )}

      <VirtualJustifiedGrid
        photos={displayedPhotos}
        loadingInitial={faceFilter ? faceFilterLoading : loadingInitial}
        loadingMore={faceFilter ? false : loadingMore}
        hasMore={faceFilter ? false : hasMore}
        onLoadMore={loadMore}
        selectedIds={selectedIds}
        selectMode={selectMode}
        maxSelect={maxZip}
        dragSelectEnabled={
          lightboxIdx === null && !takedownPhoto && !filterPanelOpen && !displaySettingsOpen
        }
        mobileCols={mobileCols}
        gridScale={gridScale}
        filters={filters}
        onOpenPhoto={(idx) => {
          setLightboxSource("grid");
          setLightboxIdx(idx);
        }}
        onToggleSelect={toggleSelectPhoto}
        isLiked={engagement.isLiked}
        isFavorited={engagement.isFavorited}
        getLikeCount={engagement.getLikeCount}
        onToggleLike={(photo) => void engagement.toggleLike(photo)}
        onToggleFavorite={(photo) => void engagement.toggleFavorite(photo)}
        onChangeSelected={(next) => setSelectedIds(next)}
        onEnterSelectMode={() => setSelectMode(true)}
        onSelectLimitReached={() =>
          pushToast({
            title: `เลือกได้สูงสุด ${maxZip} รูปต่อการโหลด ZIP 1 ครั้ง`,
            tone: "info",
          })
        }
        onSelectGroup={selectGroupIds}
        onExpandFullDay={() => updateFilters({ timeFrom: "", timeTo: "" })}
        onResetFilters={() => {
          setFaceFilter(null);
          updateFilters({
            ...EMPTY_FILTER_STATE,
            event: rawFilters.event,
          });
        }}
        activeEvent={events.find((e) => e.slug === filters.event)}
        dropAlertSubscribed={
          (() => {
            const ev = events.find((e) => e.slug === filters.event);
            return ev ? dropAlerts.isSubscribed(ev.id) : false;
          })()
        }
        dropAlertBusy={
          (() => {
            const ev = events.find((e) => e.slug === filters.event);
            return ev ? dropAlerts.isBusy(ev.id) : false;
          })()
        }
        onToggleDropAlert={() => {
          const ev = events.find((e) => e.slug === filters.event);
          if (ev) void dropAlerts.toggleAlert(ev);
        }}
        faceMatchMap={faceFilter ? faceMatchMap : undefined}
        showFaceCircles={showFaceCircles}
      />

      {!loadingInitial && !faceFilter && !hasMore && photos.length > 0 && !selectMode && (
        <EndOfGalleryPicker
          totalShown={photos.length}
          activeEventSlug={filters.event}
          appendedEventSlugs={appendedEventSlugs}
          events={events}
          appendingSlug={appendingSlug}
          onAppendEvent={handleAppendEventToFeed}
          onSwitchEvent={(slug) => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            updateFilters({ ...EMPTY_FILTER_STATE, event: slug });
          }}
          onShowAllEvents={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            updateFilters({ ...EMPTY_FILTER_STATE, event: ALL_EVENTS_SENTINEL });
          }}
          onOpenShuffle={openShuffleMode}
        />
      )}

      <FilterPanel
        open={filterPanelOpen}
        onClose={() => setFilterPanelOpen(false)}
        filters={filters}
        facets={facets}
        onPatch={updateFilters}
        onResetAll={() =>
          updateFilters({
            ...EMPTY_FILTER_STATE,
            event: rawFilters.event,
          })
        }
      />

      <DisplaySettingsSheet
        open={displaySettingsOpen}
        onClose={() => setDisplaySettingsOpen(false)}
        gridScale={gridScale}
        onChangeGridScale={handleChangeGridScale}
      />

      <MultiSelectDock
        visible={selectMode}
        selectedIds={Array.from(selectedIds)}
        maxPhotos={maxZip}
        onDownloaded={bumpLocalDownloads}
        onClear={() => {
          setSelectMode(false);
          setSelectedIds(new Set());
          lastSelectedIdx.current = null;
        }}
      />

      <LightboxViewer
        photos={
          lightboxSource === "trending"
            ? trendingPhotos
            : lightboxSource === "shuffle"
              ? shufflePhotos
              : displayedPhotos
        }
        activeIndex={lightboxIdx}
        onChangeIndex={(idx) => setLightboxIdx(idx)}
        onClose={() => setLightboxIdx(null)}
        hasMore={
          lightboxSource === "grid"
            ? faceFilter
              ? false
              : hasMore
            : lightboxSource === "shuffle"
              ? shuffleHasMore
              : false
        }
        loadingMore={
          lightboxSource === "grid"
            ? loadingMore
            : lightboxSource === "shuffle"
              ? shuffleLoadingMore
              : false
        }
        onLoadMore={
          lightboxSource === "grid"
            ? loadMore
            : lightboxSource === "shuffle"
              ? loadMoreShuffle
              : undefined
        }
        totalCount={
          lightboxSource === "trending"
            ? trendingPhotos.length
            : lightboxSource === "shuffle"
              ? undefined
              : faceFilter
                ? displayedPhotos.length
                : facets?.total_matching
        }
        shuffleMode={lightboxSource === "shuffle"}
        onReshuffle={lightboxSource === "shuffle" ? openShuffleMode : undefined}
        selectedIds={selectedIds}
        isLiked={engagement.isLiked}
        isFavorited={engagement.isFavorited}
        getLikeCount={engagement.getLikeCount}
        getFavoriteCount={engagement.getFavoriteCount}
        onToggleLike={(photo) => void engagement.toggleLike(photo)}
        onToggleFavorite={(photo) => void engagement.toggleFavorite(photo)}
        onDownloaded={(id) => bumpLocalDownloads([id])}
        onToggleSelect={(id) => {
          const idx = displayedPhotos.findIndex((p) => p.id === id);
          toggleSelectPhoto(id, idx >= 0 ? idx : 0, false);
        }}
        onRequestTakedown={(p) => {
          setLightboxIdx(null);
          setTakedownPhoto(p);
        }}
        faceMatchMap={faceFilter && lightboxSource === "grid" ? faceMatchMap : undefined}
        showFaceCircles={showFaceCircles}
      />

      <TakedownModal photo={takedownPhoto} onClose={() => setTakedownPhoto(null)} />
      </main>

      <PublicFooter hiddenOnDesktop={selectMode} />
    </div>
  );
}
