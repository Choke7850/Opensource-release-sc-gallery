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
import { apiFetch } from "@/lib/api-client";

const GUEST_COOKIE_NAME = "scphoto_guest_rewards_v1";
const GUEST_MAX_AGE_SEC = 15 * 24 * 60 * 60; // Strictly 15 days for anonymous guests

export interface GuestRewardProgress {
  startedAt: number; // Unix ms
  photos_viewed: number;
  photos_liked: number;
  photos_saved: number;
  photos_downloaded: number;
  stories_shared: number;
  ai_searches: number;
  face_searches: number;
  affEvents: Record<string, number>;
  affPhotographers: Record<string, number>;
}

const EMPTY_GUEST: GuestRewardProgress = {
  startedAt: 0,
  photos_viewed: 0,
  photos_liked: 0,
  photos_saved: 0,
  photos_downloaded: 0,
  stories_shared: 0,
  ai_searches: 0,
  face_searches: 0,
  affEvents: {},
  affPhotographers: {},
};

export function readGuestRewardsCookie(): GuestRewardProgress {
  if (typeof document === "undefined") return { ...EMPTY_GUEST, startedAt: Date.now() };
  try {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${GUEST_COOKIE_NAME}=`));
    if (!match) return { ...EMPTY_GUEST, startedAt: Date.now() };
    const decoded = decodeURIComponent(match.slice(GUEST_COOKIE_NAME.length + 1));
    const parsed = JSON.parse(decoded) as Partial<GuestRewardProgress>;
    const startedAt = typeof parsed.startedAt === "number" && parsed.startedAt > 0 ? parsed.startedAt : Date.now();
    // Enforce 15-day expiry strictly on read as well
    if (Date.now() - startedAt > GUEST_MAX_AGE_SEC * 1000) {
      clearGuestRewardsCookie();
      return { ...EMPTY_GUEST, startedAt: Date.now() };
    }
    return {
      startedAt,
      photos_viewed: Math.max(0, Number(parsed.photos_viewed || 0)),
      photos_liked: Math.max(0, Number(parsed.photos_liked || 0)),
      photos_saved: Math.max(0, Number(parsed.photos_saved || 0)),
      photos_downloaded: Math.max(0, Number(parsed.photos_downloaded || 0)),
      stories_shared: Math.max(0, Number(parsed.stories_shared || 0)),
      ai_searches: Math.max(0, Number(parsed.ai_searches || 0)),
      face_searches: Math.max(0, Number(parsed.face_searches || 0)),
      affEvents: parsed.affEvents && typeof parsed.affEvents === "object" ? parsed.affEvents : {},
      affPhotographers: parsed.affPhotographers && typeof parsed.affPhotographers === "object" ? parsed.affPhotographers : {},
    };
  } catch {
    return { ...EMPTY_GUEST, startedAt: Date.now() };
  }
}

export function writeGuestRewardsCookie(data: GuestRewardProgress): void {
  if (typeof document === "undefined") return;
  try {
    const startedAt = data.startedAt || Date.now();
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const remainingSec = Math.max(60, GUEST_MAX_AGE_SEC - elapsedSec);
    // Trim affinity maps so cookie stays compact (< 2 KB)
    const trimMap = (m: Record<string, number>) => {
      const entries = Object.entries(m)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      return Object.fromEntries(entries);
    };
    const compact: GuestRewardProgress = {
      ...data,
      startedAt,
      affEvents: trimMap(data.affEvents),
      affPhotographers: trimMap(data.affPhotographers),
    };
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${GUEST_COOKIE_NAME}=${encodeURIComponent(
      JSON.stringify(compact)
    )}; Path=/; Max-Age=${remainingSec}; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors
  }
}

export function clearGuestRewardsCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${GUEST_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function getGuestDaysRemaining(progress: GuestRewardProgress): number {
  if (!progress.startedAt) return 15;
  const msLeft = progress.startedAt + GUEST_MAX_AGE_SEC * 1000 - Date.now();
  return Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
}

export function getGuestTopAffinityEvents(): string[] {
  const cur = readGuestRewardsCookie();
  return Object.entries(cur.affEvents)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([slug]) => slug);
}

// Batched pending server sync for logged-in users (flushes every 8s or on demand)
interface PendingSyncDelta {
  add_views: number;
  add_downloads: number;
  add_stories: number;
  add_ai_searches: number;
  add_face_searches: number;
  affinities: { dimension: string; key: string; weight: number }[];
}

const pending: PendingSyncDelta = {
  add_views: 0,
  add_downloads: 0,
  add_stories: 0,
  add_ai_searches: 0,
  add_face_searches: 0,
  affinities: [],
};

let syncTimer: number | null = null;
let isAuthenticatedHint = false;

export function setRewardsAuthState(loggedIn: boolean): void {
  isAuthenticatedHint = loggedIn;
  if (loggedIn) {
    // Automatically merge any 15-day guest cookie history into the user's permanent DB account!
    const guest = readGuestRewardsCookie();
    const hasGuestProgress =
      guest.photos_viewed > 0 ||
      guest.photos_downloaded > 0 ||
      guest.stories_shared > 0 ||
      guest.ai_searches > 0;
    if (hasGuestProgress) {
      pending.add_views += guest.photos_viewed;
      pending.add_downloads += guest.photos_downloaded;
      pending.add_stories += guest.stories_shared;
      pending.add_ai_searches += guest.ai_searches;
      pending.add_face_searches += guest.face_searches;
      for (const [ev, sc] of Object.entries(guest.affEvents)) {
        pending.affinities.push({ dimension: "event", key: ev, weight: Math.min(10, sc) });
      }
      clearGuestRewardsCookie();
      void flushRewardsSync();
    }
  }
}

function scheduleSync(): void {
  if (!isAuthenticatedHint || typeof window === "undefined") return;
  if (syncTimer !== null) return;
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    void flushRewardsSync();
  }, 6000);
}

export async function flushRewardsSync(): Promise<void> {
  if (!isAuthenticatedHint) return;
  const hasAny =
    pending.add_views > 0 ||
    pending.add_downloads > 0 ||
    pending.add_stories > 0 ||
    pending.add_ai_searches > 0 ||
    pending.add_face_searches > 0 ||
    pending.affinities.length > 0;
  if (!hasAny) return;

  const payload: PendingSyncDelta = {
    add_views: pending.add_views,
    add_downloads: pending.add_downloads,
    add_stories: pending.add_stories,
    add_ai_searches: pending.add_ai_searches,
    add_face_searches: pending.add_face_searches,
    affinities: pending.affinities.slice(0, 25),
  };
  pending.add_views = 0;
  pending.add_downloads = 0;
  pending.add_stories = 0;
  pending.add_ai_searches = 0;
  pending.add_face_searches = 0;
  pending.affinities = [];

  try {
    await apiFetch("/api/v1/rewards/sync", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch {
    // silently ignore transient network errors
  }
}

export function trackRewardSignal(
  kind: "view" | "like" | "save" | "download" | "story" | "ai_search" | "face_search",
  meta?: { eventSlug?: string; photographerId?: string; orientation?: string; count?: number }
): void {
  const n = Math.max(1, meta?.count ?? 1);
  const weight =
    kind === "download" ? 6 : kind === "save" ? 5 : kind === "like" ? 4 : kind === "story" ? 5 : 1;

  if (!isAuthenticatedHint) {
    const cur = readGuestRewardsCookie();
    if (kind === "view") cur.photos_viewed += n;
    if (kind === "like") cur.photos_liked += n;
    if (kind === "save") cur.photos_saved += n;
    if (kind === "download") cur.photos_downloaded += n;
    if (kind === "story") cur.stories_shared += n;
    if (kind === "ai_search") cur.ai_searches += n;
    if (kind === "face_search") cur.face_searches += n;
    if (meta?.eventSlug) {
      cur.affEvents[meta.eventSlug] = (cur.affEvents[meta.eventSlug] || 0) + weight;
    }
    if (meta?.photographerId) {
      cur.affPhotographers[meta.photographerId] = (cur.affPhotographers[meta.photographerId] || 0) + weight;
    }
    writeGuestRewardsCookie(cur);
    return;
  }

  if (kind === "view") pending.add_views += n;
  if (kind === "download") pending.add_downloads += n;
  if (kind === "story") pending.add_stories += n;
  if (kind === "ai_search") pending.add_ai_searches += n;
  if (kind === "face_search") pending.add_face_searches += n;
  if (meta?.eventSlug) {
    pending.affinities.push({ dimension: "event", key: meta.eventSlug, weight });
  }
  if (meta?.photographerId) {
    pending.affinities.push({ dimension: "photographer", key: meta.photographerId, weight });
  }
  if (meta?.orientation) {
    pending.affinities.push({ dimension: "orientation", key: meta.orientation, weight: weight * 0.5 });
  }
  scheduleSync();
}
