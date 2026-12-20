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
import type { GalleryFilterState, OrientationFilter, SortOrder } from "@/types/api";
import { getGuestTopAffinityEvents } from "@/lib/rewards-tracker";

export const ALL_EVENTS_SENTINEL = "all";

export const EMPTY_FILTER_STATE: GalleryFilterState = {
  event: "",
  albums: [],
  photographers: [],
  date: "",
  dateFrom: "",
  dateTo: "",
  timeFrom: "",
  timeTo: "",
  orientation: "",
  q: "",
  aiCategory: "",
  sort: "newest_taken",
  uploadedBy: "",
  uploadedFrom: "",
  uploadedTo: "",
  batchLabel: "",
};

/**
 * Resolve the effective event slug for the gallery:
 * - Explicit `?event=all` -> show all events (`""`)
 * - Explicit `?event=<slug>` -> show that event
 * - No `?event=` param -> if the top-ranked event has elevated priority (>= 1), default to it;
 *   otherwise show all events (`""`).
 */
export function resolveDefaultEventSlug(
  rawEvent: string,
  events: { slug: string; priority?: number }[]
): string {
  if (rawEvent === ALL_EVENTS_SENTINEL) return "";
  if (rawEvent) return rawEvent;
  const top = events[0];
  if (top && (top.priority ?? 0) >= 1) {
    return top.slug;
  }
  return "";
}

export function parseFiltersFromParams(sp: URLSearchParams): GalleryFilterState {
  const albumsRaw = sp.get("albums") ?? sp.get("album") ?? "";
  const photogsRaw = sp.get("photographers") ?? "";
  const orientRaw = (sp.get("orientation") ?? "") as OrientationFilter;
  const sortRaw = (sp.get("sort") ?? "newest_taken") as SortOrder;

  return {
    event: sp.get("event") ?? "",
    albums: albumsRaw ? albumsRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
    photographers: photogsRaw ? photogsRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
    date: sp.get("date") ?? "",
    dateFrom: sp.get("date_from") ?? "",
    dateTo: sp.get("date_to") ?? "",
    timeFrom: sp.get("from") ?? sp.get("time_from") ?? "",
    timeTo: sp.get("to") ?? sp.get("time_to") ?? "",
    orientation: ["landscape", "portrait", "square"].includes(orientRaw) ? orientRaw : "",
    q: sp.get("q") ?? "",
    aiCategory: sp.get("ai_category") ?? "",
    sort: [
      "newest_taken",
      "oldest_taken",
      "recently_uploaded",
      "most_downloaded",
      "most_liked",
      "trending",
      "for_you",
    ].includes(sortRaw)
      ? sortRaw
      : "newest_taken",
    uploadedBy: sp.get("uploaded_by") ?? "",
    uploadedFrom: sp.get("uploaded_from") ?? "",
    uploadedTo: sp.get("uploaded_to") ?? "",
    batchLabel: sp.get("batch_label") ?? "",
  };
}

export function buildURLQueryFromFilters(f: GalleryFilterState): string {
  const sp = new URLSearchParams();
  if (f.event) sp.set("event", f.event);
  if (f.albums.length > 0) sp.set("albums", f.albums.join(","));
  if (f.photographers.length > 0) sp.set("photographers", f.photographers.join(","));
  if (f.date) sp.set("date", f.date);
  else {
    if (f.dateFrom) sp.set("date_from", f.dateFrom);
    if (f.dateTo) sp.set("date_to", f.dateTo);
  }
  if (f.timeFrom) sp.set("from", f.timeFrom);
  if (f.timeTo) sp.set("to", f.timeTo);
  if (f.orientation) sp.set("orientation", f.orientation);
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.aiCategory) sp.set("ai_category", f.aiCategory);
  if (f.sort && f.sort !== "newest_taken") sp.set("sort", f.sort);
  if (f.uploadedBy) sp.set("uploaded_by", f.uploadedBy);
  if (f.uploadedFrom) sp.set("uploaded_from", f.uploadedFrom);
  if (f.uploadedTo) sp.set("uploaded_to", f.uploadedTo);
  if (f.batchLabel && (f.uploadedBy || f.uploadedFrom || f.uploadedTo)) {
    sp.set("batch_label", f.batchLabel);
  }
  return sp.toString();
}

export function buildAPIPhotoQuery(
  f: GalleryFilterState,
  cursor?: string,
  limit = 48,
  includeClientAffinity = false
): string {
  const sp = new URLSearchParams();
  if (f.event && f.event !== ALL_EVENTS_SENTINEL) sp.set("event", f.event);
  if (f.albums.length > 0) sp.set("albums", f.albums.join(","));
  if (f.photographers.length > 0) sp.set("photographers", f.photographers.join(","));
  if (f.date) sp.set("date", f.date);
  else {
    if (f.dateFrom) sp.set("date_from", f.dateFrom);
    if (f.dateTo) sp.set("date_to", f.dateTo);
  }
  if (f.timeFrom) sp.set("time_from", f.timeFrom);
  if (f.timeTo) sp.set("time_to", f.timeTo);
  if (f.orientation) sp.set("orientation", f.orientation);
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.aiCategory) sp.set("ai_category", f.aiCategory);
  if (f.sort) sp.set("sort", f.sort);
  // Only append cookie-derived guest affinity during explicit client-side async fetches
  // so SSR and initial hydration query keys ALWAYS match 100% (prevents React #418).
  if (includeClientAffinity && f.sort === "for_you" && typeof window !== "undefined") {
    const aff = getGuestTopAffinityEvents();
    if (aff.length > 0) sp.set("aff_events", aff.join(","));
  }
  if (f.uploadedBy) sp.set("uploaded_by", f.uploadedBy);
  if (f.uploadedFrom) sp.set("uploaded_from", f.uploadedFrom);
  if (f.uploadedTo) sp.set("uploaded_to", f.uploadedTo);
  if (cursor) sp.set("cursor", cursor);
  sp.set("limit", String(limit));
  return sp.toString();
}

export function countActiveSecondaryFilters(f: GalleryFilterState): number {
  let count = 0;
  if (f.date || f.dateFrom || f.dateTo) count += 1;
  if (f.timeFrom || f.timeTo) count += 1;
  if (f.photographers.length > 0) count += f.photographers.length;
  if (f.orientation) count += 1;
  if (f.aiCategory) count += 1;
  if (f.sort !== "newest_taken") count += 1;
  if (f.uploadedBy || f.uploadedFrom || f.uploadedTo) count += 1;
  return count;
}
