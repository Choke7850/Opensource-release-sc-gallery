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

import type { PhotoCard, PhotoFacets } from "@/types/api";

export interface GallerySessionSnapshot {
  queryKey: string;
  url: string;
  photos: PhotoCard[];
  facets: PhotoFacets | null;
  nextCursor?: string;
  hasMore: boolean;
  scrollY: number;
  appendedEventSlugs: string[];
  savedAt: number;
}

interface PersistedMeta {
  queryKey: string;
  url: string;
  scrollY: number;
  loadedCount: number;
  savedAt: number;
}

const STORAGE_KEY = "scphoto_gallery_pos_v1";
const LAST_URL_KEY = "scphoto_gallery_last_url_v1";
const MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

export function isValidGalleryURL(u: string | null | undefined): u is string {
  if (!u) return false;
  return u === "/" || u.startsWith("/?");
}

// Module-level memory cache survives all Next.js App Router client navigations instantaneously
const memoryCache = new Map<string, GallerySessionSnapshot>();

export function saveGalleryMemorySnapshot(snap: GallerySessionSnapshot): void {
  memoryCache.set(snap.queryKey, snap);
  if (memoryCache.size > 8) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  saveGalleryStorageMeta({
    queryKey: snap.queryKey,
    url: snap.url,
    scrollY: snap.scrollY,
    loadedCount: snap.photos.length,
    savedAt: snap.savedAt,
  });
}

export function updateGalleryScrollY(queryKey: string, url: string, scrollY: number, loadedCount: number): void {
  const existing = memoryCache.get(queryKey);
  if (existing) {
    existing.scrollY = scrollY;
    existing.savedAt = Date.now();
  }
  saveGalleryStorageMeta({
    queryKey,
    url,
    scrollY,
    loadedCount,
    savedAt: Date.now(),
  });
}

export function loadGalleryMemorySnapshot(queryKey: string): GallerySessionSnapshot | null {
  const snap = memoryCache.get(queryKey);
  if (!snap) return null;
  if (Date.now() - snap.savedAt > MAX_AGE_MS) {
    memoryCache.delete(queryKey);
    return null;
  }
  return snap;
}

function saveGalleryStorageMeta(meta: PersistedMeta): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const map: Record<string, PersistedMeta> = raw ? (JSON.parse(raw) as Record<string, PersistedMeta>) : {};
    map[meta.queryKey] = meta;
    // Keep at most 12 recent keys
    const entries = Object.entries(map)
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, 12);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    if (isValidGalleryURL(meta.url)) {
      window.sessionStorage.setItem(LAST_URL_KEY, meta.url);
    }
  } catch {
    // ignore private browsing / quota errors
  }
}

export function loadGalleryStorageMeta(queryKey: string): PersistedMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, PersistedMeta>;
    const found = map[queryKey];
    if (!found || Date.now() - found.savedAt > MAX_AGE_MS) return null;
    return found;
  } catch {
    return null;
  }
}

export function getLastGalleryURL(): string {
  if (typeof window === "undefined") return "/";
  try {
    const u = window.sessionStorage.getItem(LAST_URL_KEY);
    if (isValidGalleryURL(u)) return u;
    if (u) window.sessionStorage.removeItem(LAST_URL_KEY);
  } catch {
    // ignore
  }
  return "/";
}
