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

import { Suspense } from "react";
import { preload } from "react-dom";
import {
  GalleryClient,
  type GalleryClientInitialData,
} from "@/components/gallery/gallery-client";
import {
  buildAPIPhotoQuery,
  parseFiltersFromParams,
  resolveDefaultEventSlug,
} from "@/lib/filter-url";
import type {
  Announcement,
  EventSummary,
  PhotoCard,
  PhotoFacets,
  PublicTrafficStatus,
} from "@/types/api";

export const dynamic = "force-dynamic";

interface APIEnvelope<T> {
  data: T;
  pagination?: {
    next_cursor?: string;
    has_more?: boolean;
  };
}

async function fetchInternalJSON<T>(path: string): Promise<APIEnvelope<T> | null> {
  const base = process.env.INTERNAL_API_BASE_URL;
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${base}${path}`, {
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as APIEnvelope<T>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(rawParams)) {
    if (typeof v === "string") usp.set(k, v);
    else if (Array.isArray(v) && v.length > 0) usp.set(k, v[0]);
  }

  const rawFilters = parseFiltersFromParams(usp);

  // Fetch events first (alongside announcements & traffic status) so we can resolve
  // the default high-priority pinned event when visiting `/` with no explicit `?event=`.
  const [eventsRes, annRes, statusRes] = await Promise.all([
    fetchInternalJSON<EventSummary[]>("/api/v1/events"),
    fetchInternalJSON<Announcement[]>("/api/v1/announcements"),
    fetchInternalJSON<PublicTrafficStatus>("/api/v1/status/traffic"),
  ]);

  const events = eventsRes?.data ?? [];
  const effectiveEvent = resolveDefaultEventSlug(rawFilters.event, events);
  const filters = { ...rawFilters, event: effectiveEvent };
  const photoQS = buildAPIPhotoQuery(filters, undefined, 48);
  const facetQS = buildAPIPhotoQuery(filters, undefined, 1);

  const trendingQS = effectiveEvent
    ? `limit=12&event=${encodeURIComponent(effectiveEvent)}`
    : "limit=12";

  const [photosRes, facetsRes, trendingRes] = await Promise.all([
    fetchInternalJSON<PhotoCard[]>(`/api/v1/photos?${photoQS}`),
    fetchInternalJSON<PhotoFacets>(`/api/v1/photos/facets?${facetQS}`),
    fetchInternalJSON<PhotoCard[]>(`/api/v1/photos/trending?${trendingQS}`),
  ]);

  let initialData: GalleryClientInitialData | undefined;
  if (photosRes) {
    const initialPhotos = photosRes.data ?? [];
    // Emit high-priority image preloads directly in initial SSR HTML for instant LCP discovery
    for (const p of initialPhotos.slice(0, 2)) {
      if (p.thumb_url) {
        preload(p.thumb_url, { as: "image", fetchPriority: "high" });
      }
    }

    initialData = {
      queryKey: photoQS,
      events,
      photos: initialPhotos,
      facets: facetsRes?.data ?? null,
      nextCursor: photosRes.pagination?.next_cursor,
      hasMore: Boolean(photosRes.pagination?.has_more),
      announcements: annRes?.data ?? [],
      trafficStatus: statusRes?.data ?? null,
      trendingEventSlug: effectiveEvent,
      trendingPhotos: trendingRes?.data ?? [],
    };
  }

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1800px] px-4 pt-20">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer aspect-[3/2] rounded-[13px]" />
            ))}
          </div>
        </div>
      }
    >
      <GalleryClient initialData={initialData} />
    </Suspense>
  );
}
