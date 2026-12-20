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
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  Heart,
  History,
  LogIn,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { usePhotoEngagement } from "@/hooks/use-photo-engagement";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { cn } from "@/lib/utils";
import { LightboxViewer } from "@/components/lightbox/lightbox-viewer";
import { MultiSelectDock } from "@/components/gallery/multi-select-dock";
import { TakedownModal } from "@/components/takedown/takedown-modal";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { BackToGalleryLink } from "@/components/layout/back-to-gallery-link";
import type { PhotoCard } from "@/types/api";

interface ActivitySummary {
  total_likes: number;
  total_favorites: number;
  total_downloads: number;
}

interface ActivityItem {
  id: number;
  action: string;
  photo_id?: string;
  photo_short_code: string;
  thumb_url?: string;
  event_title?: string;
  album_title?: string;
  detail: string;
  created_at: string;
}

interface ActivityFeed {
  summary: ActivitySummary;
  items: ActivityItem[];
}

function actionMeta(action: string): { label: string; icon: typeof Heart; badgeClass: string } {
  switch (action) {
    case "like":
      return {
        label: "กดถูกใจภาพ",
        icon: Heart,
        badgeClass: "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]",
      };
    case "unlike":
      return {
        label: "ยกเลิกถูกใจภาพ",
        icon: Heart,
        badgeClass: "bg-[var(--surface-subtle)] text-[var(--text-muted)]",
      };
    case "favorite":
      return {
        label: "บันทึกลงรายการโปรด",
        icon: Bookmark,
        badgeClass: "bg-amber-500/15 text-amber-500",
      };
    case "unfavorite":
      return {
        label: "นำออกจากรายการโปรด",
        icon: Bookmark,
        badgeClass: "bg-[var(--surface-subtle)] text-[var(--text-muted)]",
      };
    case "download_zip":
      return {
        label: "ดาวน์โหลดชุดไฟล์ ZIP",
        icon: Download,
        badgeClass: "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]",
      };
    default:
      return {
        label: "ดาวน์โหลดภาพต้นฉบับ",
        icon: Download,
        badgeClass: "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]",
      };
  }
}

export default function FavoritesAndHistoryPage() {
  const { user, config, loading: authLoading, loginWithGoogle } = useAuth();

  const [tab, setTab] = useState<"favorites" | "likes" | "history">("favorites");
  const [favorites, setFavorites] = useState<PhotoCard[]>([]);
  const [likedPhotos, setLikedPhotos] = useState<PhotoCard[]>([]);
  const [activity, setActivity] = useState<ActivityFeed | null>(null);
  const [loading, setLoading] = useState(true);

  const trackedPhotoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of favorites) ids.add(p.id);
    for (const p of likedPhotos) ids.add(p.id);
    return Array.from(ids);
  }, [favorites, likedPhotos]);
  const engagement = usePhotoEngagement(trackedPhotoIds);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [takedownPhoto, setTakedownPhoto] = useState<PhotoCard | null>(null);

  const maxZip = config?.bulk_zip_max_photos ?? 30;

  const loadAll = useCallback(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      apiFetch<PhotoCard[]>("/api/v1/me/favorites"),
      apiFetch<PhotoCard[]>("/api/v1/me/likes"),
      apiFetch<ActivityFeed>("/api/v1/me/activity"),
    ])
      .then(([favRes, likeRes, actRes]) => {
        const favList = favRes.data ?? [];
        const likeList = likeRes.data ?? [];
        setFavorites(favList);
        setLikedPhotos(likeList);
        setActivity(actRes.data ?? null);
        setTab((prev) =>
          prev === "favorites" && favList.length === 0 && likeList.length > 0 ? "likes" : prev
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleSelect = (id: string) => {
    setSelectMode(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < maxZip) next.add(id);
      return next;
    });
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 pt-24 pb-12">
        <div className="skeleton-shimmer h-36 rounded-3xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
          <Bookmark className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
          คลังรายการโปรด & ประวัติการใช้งาน
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu) เพื่อบันทึกรูปภาพที่ชอบไว้ดูหรือดาวน์โหลดภายหลัง และดูประวัติการใช้งานของคุณ
        </p>
        <div className="mt-5 flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าแกลเลอรี่
          </Link>
          <button
            type="button"
            onClick={() => loginWithGoogle()}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <LogIn className="h-3.5 w-3.5" />
            เข้าสู่ระบบ
          </button>
        </div>
      </div>
    );
  }

  const activePhotoList = tab === "likes" ? likedPhotos : favorites;

  return (
    <div className="min-h-dvh bg-transparent pb-28">
      {/* Sticky Floating Glass Header (z-40 — always above ViewportEdgeBlur z-30) */}
      <header className="sticky top-[3px] z-40 mx-auto max-w-6xl px-3 pt-2.5 md:px-6">
        <div className="liquid-glass flex h-14 items-center justify-between gap-2 rounded-full px-3 md:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <BackToGalleryLink
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface)]"
              aria-label="กลับหน้าแกลเลอรี่"
            >
              <ArrowLeft className="h-4 w-4" />
            </BackToGalleryLink>
            <div className="min-w-0">
              <h1 className="truncate text-xs font-semibold text-[var(--text-primary)] md:text-sm">
                คลังรายการโปรด & ประวัติของฉัน
              </h1>
              <p className="truncate text-[10px] text-[var(--text-secondary)] md:text-[11px]">
                {user.display_name} • {user.email}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={loadAll}
              aria-label="รีเฟรชข้อมูล"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>
            <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-6 md:px-6">
        {/* SC Wrapped Personal Recap Banner */}
        <Link
          href="/wrapped"
          className="liquid-glass group flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-purple)]/35 px-4 py-3.5 transition-colors hover:border-[var(--accent-purple)] md:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-purple)] text-white">
              <Award className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[var(--text-primary)] md:text-sm">
                SC Wrapped — สรุปความทรงจำคลังภาพของคุณ
              </p>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                ดูสถิติส่วนตัว งานที่อินที่สุด ช่างภาพคนโปรด และสร้างการ์ดแชร์ลง IG Story (9:16)
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors group-hover:bg-[var(--accent-purple)] group-hover:text-white">
            <span>เปิดดู</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        {/* Personal Activity Summary Cards (clickable to switch tabs) */}
        <div className="grid grid-cols-3 gap-2.5 md:gap-4">
          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("favorites");
            }}
            className={cn(
              "rounded-2xl border bg-[var(--surface)] p-3.5 text-left transition-colors md:p-4",
              tab === "favorites"
                ? "border-amber-500/60 ring-1 ring-amber-500/30"
                : "border-[var(--hairline)] hover:border-[var(--accent-purple)]/40"
            )}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <Bookmark className="h-3.5 w-3.5 text-amber-500" />
              <span>รายการโปรด</span>
            </div>
            <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)] md:text-2xl">
              {favorites.length.toLocaleString("th-TH")}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("likes");
            }}
            className={cn(
              "rounded-2xl border bg-[var(--surface)] p-3.5 text-left transition-colors md:p-4",
              tab === "likes"
                ? "border-[var(--accent-rose)]/60 ring-1 ring-[var(--accent-rose)]/30"
                : "border-[var(--hairline)] hover:border-[var(--accent-purple)]/40"
            )}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <Heart className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
              <span>รูปที่กดถูกใจ</span>
            </div>
            <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)] md:text-2xl">
              {likedPhotos.length.toLocaleString("th-TH")}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("history");
            }}
            className={cn(
              "rounded-2xl border bg-[var(--surface)] p-3.5 text-left transition-colors md:p-4",
              tab === "history"
                ? "border-[var(--accent-purple)]/60 ring-1 ring-[var(--accent-purple)]/30"
                : "border-[var(--hairline)] hover:border-[var(--accent-purple)]/40"
            )}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <Download className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>ดาวน์โหลดแล้ว</span>
            </div>
            <p className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)] md:text-2xl">
              {(activity?.summary.total_downloads ?? 0).toLocaleString("th-TH")}
            </p>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--hairline)] pb-3">
          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("favorites");
            }}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors",
              tab === "favorites"
                ? "bg-[var(--accent-purple)] text-white"
                : "bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]"
            )}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>รายการโปรด ({favorites.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("likes");
            }}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors",
              tab === "likes"
                ? "bg-[var(--accent-purple)] text-white"
                : "bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]"
            )}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>รูปที่กดถูกใจ ({likedPhotos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLightboxIdx(null);
              setTab("history");
            }}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors",
              tab === "history"
                ? "bg-[var(--accent-purple)] text-white"
                : "bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]"
            )}
          >
            <History className="h-3.5 w-3.5" />
            <span>ประวัติการใช้งาน</span>
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer aspect-[4/3] rounded-2xl" />
            ))}
          </div>
        ) : tab === "favorites" || tab === "likes" ? (
          activePhotoList.length === 0 ? (
            <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-12 text-center">
              {tab === "favorites" ? (
                <Bookmark className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              ) : (
                <Heart className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              )}
              <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                {tab === "favorites" ? "ยังไม่มีรูปภาพในรายการโปรด" : "ยังไม่มีรูปภาพที่กดถูกใจ"}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {tab === "favorites"
                  ? "กดปุ่มไอคอนบันทึก (Bookmark) บนรูปภาพใดก็ได้ในแกลเลอรี่เพื่อเก็บไว้ดูหรือดาวน์โหลดภายหลัง"
                  : "กดปุ่มหัวใจบนรูปภาพใดก็ได้ในแกลเลอรี่ เพื่อแสดงความถูกใจและเก็บไว้ดูย้อนหลังที่นี่"}
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex h-10 items-center rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
              >
                ไปเลือกดูรูปภาพ
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
              {activePhotoList.map((p, idx) => {
                const selected = selectedIds.has(p.id);
                const liked = engagement.isLiked(p.id);
                const favorited = engagement.isFavorited(p.id);
                const likeCount = engagement.getLikeCount(p);
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      if (selectMode) toggleSelect(p.id);
                      else setLightboxIdx(idx);
                    }}
                    className={cn(
                      "group relative cursor-pointer overflow-hidden rounded-2xl border bg-[var(--surface)] transition-all",
                      selected
                        ? "border-[var(--accent-purple)] ring-2 ring-[var(--accent-purple)]"
                        : "border-[var(--hairline)]"
                    )}
                  >
                    <div className="relative aspect-[4/3] bg-[var(--surface-subtle)]">
                      <img
                        src={p.thumb_url}
                        alt={p.short_code}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="เลือกรูปเพื่อดาวน์โหลด ZIP"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelect(p.id);
                        }}
                        className={cn(
                          "absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full border",
                          selected
                            ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                            : "border-white/75 bg-black/50 text-white opacity-80 md:opacity-0 md:group-hover:opacity-100"
                        )}
                      >
                        {selected && <Check className="h-4 w-4" />}
                      </button>

                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`${liked ? "ยกเลิกถูกใจ" : "ถูกใจ"} (${likeCount.toLocaleString("th-TH")} ถูกใจ)`}
                          title={`ถูกใจแล้ว ${likeCount.toLocaleString("th-TH")} ครั้ง`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void engagement.toggleLike(p).then((nowLiked) => {
                              if (nowLiked === false) {
                                setLikedPhotos((prev) => prev.filter((item) => item.id !== p.id));
                              } else if (nowLiked === true) {
                                setLikedPhotos((prev) =>
                                  prev.some((item) => item.id === p.id) ? prev : [p, ...prev]
                                );
                              }
                            });
                          }}
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold backdrop-blur-md transition-transform active:scale-90",
                            liked ? "bg-[var(--accent-rose)] text-white" : "bg-black/60 text-white hover:bg-black/75"
                          )}
                        >
                          <Heart className={cn("h-3.5 w-3.5 shrink-0", liked && "fill-current")} />
                          <span className="tabular-nums leading-none">
                            {likeCount.toLocaleString("th-TH")}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={favorited ? "นำออกจากรายการโปรด" : "บันทึกลงรายการโปรด"}
                          onClick={(e) => {
                            e.stopPropagation();
                            void engagement.toggleFavorite(p).then((nowFav) => {
                              if (nowFav === false) {
                                setFavorites((prev) => prev.filter((item) => item.id !== p.id));
                              } else if (nowFav === true) {
                                setFavorites((prev) =>
                                  prev.some((item) => item.id === p.id) ? prev : [p, ...prev]
                                );
                              }
                            });
                          }}
                          className={cn(
                            "inline-flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md",
                            favorited ? "bg-amber-500 text-white" : "bg-black/55 text-white"
                          )}
                        >
                          <Bookmark className={cn("h-3.5 w-3.5", favorited && "fill-current")} />
                        </button>
                      </div>
                    </div>
                    <div className="p-2.5 text-xs">
                      <p className="truncate font-medium text-[var(--text-primary)]">{p.album.title}</p>
                      <p className="tabular-nums truncate text-[11px] text-[var(--text-muted)]">
                        #{p.short_code} • {p.event.title}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-2">
            {(activity?.items ?? []).length === 0 ? (
              <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-muted)]">
                ยังไม่มีประวัติการใช้งานในบัญชีนี้
              </div>
            ) : (
              (activity?.items ?? []).map((it) => {
                const meta = actionMeta(it.action);
                const Icon = meta.icon;
                return (
                  <div
                    key={it.id}
                    className="flex items-center gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3"
                  >
                    {it.thumb_url ? (
                      <Link
                        href={it.photo_short_code ? `/p/${it.photo_short_code}` : "/"}
                        className="h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-subtle)]"
                      >
                        <img
                          src={it.thumb_url}
                          alt={it.photo_short_code}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </Link>
                    ) : (
                      <div
                        className={cn(
                          "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                          meta.badgeClass
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            meta.badgeClass
                          )}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        {it.photo_short_code && (
                          <Link
                            href={`/p/${it.photo_short_code}`}
                            className="tabular-nums text-xs font-semibold text-[var(--accent-purple)] hover:underline"
                          >
                            #{it.photo_short_code}
                          </Link>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {[it.event_title, it.album_title, it.detail].filter(Boolean).join(" • ") ||
                          "กิจกรรมในคลังภาพ"}
                      </p>
                      <p className="tabular-nums mt-0.5 text-[10px] text-[var(--text-muted)]">
                        {formatThaiDateTime(it.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <MultiSelectDock
          visible={selectMode && selectedIds.size > 0}
          selectedIds={Array.from(selectedIds)}
          maxPhotos={maxZip}
          onClear={() => {
            setSelectMode(false);
            setSelectedIds(new Set());
          }}
        />

        <LightboxViewer
          photos={activePhotoList}
          activeIndex={lightboxIdx}
          onChangeIndex={(idx) => setLightboxIdx(idx)}
          onClose={() => setLightboxIdx(null)}
          totalCount={activePhotoList.length}
          selectedIds={selectedIds}
          isLiked={engagement.isLiked}
          isFavorited={engagement.isFavorited}
          getLikeCount={engagement.getLikeCount}
          getFavoriteCount={engagement.getFavoriteCount}
          onToggleLike={(photo) =>
            void engagement.toggleLike(photo).then((nowLiked) => {
              if (nowLiked === false) {
                setLikedPhotos((prev) => prev.filter((item) => item.id !== photo.id));
              } else if (nowLiked === true) {
                setLikedPhotos((prev) =>
                  prev.some((item) => item.id === photo.id) ? prev : [photo, ...prev]
                );
              }
            })
          }
          onToggleFavorite={(photo) =>
            void engagement.toggleFavorite(photo).then((nowFav) => {
              if (nowFav === false) {
                setFavorites((prev) => prev.filter((item) => item.id !== photo.id));
              } else if (nowFav === true) {
                setFavorites((prev) =>
                  prev.some((item) => item.id === photo.id) ? prev : [photo, ...prev]
                );
              }
            })
          }
          onToggleSelect={(id) => toggleSelect(id)}
          onRequestTakedown={(p) => {
            setLightboxIdx(null);
            setTakedownPhoto(p);
          }}
        />

        <TakedownModal photo={takedownPhoto} onClose={() => setTakedownPhoto(null)} />
      </main>
    </div>
  );
}
