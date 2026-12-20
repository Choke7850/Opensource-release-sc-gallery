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
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Flag, ShieldOff, Copy, Camera, Calendar, Maximize2 } from "lucide-react";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { notifyPhotosAutoLiked } from "@/lib/smart-download";
import { formatBytes } from "@/lib/utils";
import type { PhotoCard } from "@/types/api";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { BackToGalleryLink } from "@/components/layout/back-to-gallery-link";
import { TakedownModal } from "@/components/takedown/takedown-modal";
import { StoryShareSheet } from "@/components/lightbox/story-share-sheet";
import { LightboxViewer } from "@/components/lightbox/lightbox-viewer";
import { useToast } from "@/components/ui/toast-provider";

export default function DirectPhotoPage() {
  const params = useParams<{ shortCode: string }>();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const [photo, setPhoto] = useState<PhotoCard | null>(null);
  const [removedInfo, setRemovedInfo] = useState<{
    eventSlug?: string;
    albumSlug?: string;
    albumTitle?: string;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [takedownOpen, setTakedownOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [zoomViewerOpen, setZoomViewerOpen] = useState(false);

  useEffect(() => {
    const code = params.shortCode;
    if (!code) return;
    apiFetch<PhotoCard>(`/api/v1/photos/${encodeURIComponent(code)}`)
      .then((res) => {
        setPhoto(res.data);
        if (searchParams.get("report") === "1") {
          setTakedownOpen(true);
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && err.code === "PHOTO_REMOVED") {
          setRemovedInfo({
            eventSlug: String(err.details?.event_slug ?? ""),
            albumSlug: String(err.details?.album_slug ?? ""),
            albumTitle: String(err.details?.album_title ?? ""),
          });
        } else {
          setNotFound(true);
        }
      })
      .finally(() => setLoading(false));
  }, [params.shortCode, searchParams]);

  return (
    <div className="min-h-dvh bg-transparent pb-16">
      <header className="sticky top-[3px] z-40 mx-auto max-w-5xl px-4 pt-3">
        <div className="liquid-glass flex h-14 items-center justify-between rounded-full px-4">
          <BackToGalleryLink className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <ArrowLeft className="h-4 w-4" />
            <span>กลับหน้าแกลเลอรี่</span>
          </BackToGalleryLink>
          <ThemeToggleButton className="bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-8">
        {loading ? (
          <div className="skeleton-shimmer aspect-[16/10] w-full rounded-2xl" />
        ) : removedInfo ? (
          <div className="mx-auto max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
            <ShieldOff className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
            <h1 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              รูปภาพนี้ถูกนำออกจากระบบแล้ว
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              ภาพนี้ถูกซ่อนหรือถอนออกจากการเผยแพร่ตามคำร้องขอหรือการตรวจสอบของสภานักเรียน
            </p>
            <Link
              href={
                removedInfo.eventSlug
                  ? `/?event=${encodeURIComponent(removedInfo.eventSlug)}${
                      removedInfo.albumSlug ? `&albums=${encodeURIComponent(removedInfo.albumSlug)}` : ""
                    }`
                  : "/"
              }
              className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
            >
              กลับไปดูอัลบั้ม {removedInfo.albumTitle || "ทั้งหมด"}
            </Link>
          </div>
        ) : notFound || !photo ? (
          <div className="mx-auto max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
            <h1 className="text-base font-semibold text-[var(--text-primary)]">
              ไม่พบรูปภาพที่ต้องการ
            </h1>
            <Link
              href="/"
              className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
            >
              กลับหน้าแรก
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div
              onClick={() => setZoomViewerOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setZoomViewerOpen(true);
                }
              }}
              aria-label="เปิดดูภาพเต็มจอพร้อมซูม"
              className="group relative cursor-zoom-in overflow-hidden rounded-2xl bg-black"
            >
              <img
                src={photo.preview_url}
                alt={photo.short_code}
                className="mx-auto max-h-[75dvh] w-auto object-contain"
              />
              <span className="liquid-glass pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-white opacity-90 transition-opacity group-hover:opacity-100">
                <Maximize2 className="h-3.5 w-3.5" />
                <span>แตะเพื่อซูมเต็มจอ</span>
              </span>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:flex-row md:items-center">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
                    #{photo.short_code}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {photo.event.title} • {photo.album.title}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{photo.photographer.display_name}</span>
                    {photo.photographer.instagram_handle && (
                      <a
                        href={`https://www.instagram.com/${encodeURIComponent(photo.photographer.instagram_handle.replace(/^@/, ""))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-[var(--accent-rose-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-rose)]"
                      >
                        IG {photo.photographer.instagram_handle}
                      </a>
                    )}
                    {photo.camera_model ? ` (${photo.camera_model})` : ""}
                  </span>
                  <span className="tabular-nums inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatThaiDateTime(photo.taken_at)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={photo.download_url}
                  onClick={() => notifyPhotosAutoLiked([photo.id])}
                  className="tabular-nums inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                >
                  <Download className="h-4 w-4" />
                  ดาวน์โหลดต้นฉบับ ({formatBytes(photo.file_size)})
                </a>
                <button
                  type="button"
                  onClick={() => setStoryOpen(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3.5 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple)] hover:text-white"
                >
                  <InstagramIcon className="h-3.5 w-3.5" />
                  การ์ด IG Story
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(window.location.href);
                    pushToast({ title: "คัดลอกลิงก์รูปแล้ว", tone: "success" });
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  คัดลอกลิงก์
                </button>
                <button
                  type="button"
                  onClick={() => setTakedownOpen(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3.5 text-xs font-medium text-[var(--accent-rose)]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  แจ้งขอลบรูป
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <StoryShareSheet
        photo={storyOpen ? photo : null}
        onClose={() => setStoryOpen(false)}
      />

      <LightboxViewer
        photos={photo ? [photo] : []}
        activeIndex={zoomViewerOpen && photo ? 0 : null}
        onChangeIndex={() => {}}
        onClose={() => setZoomViewerOpen(false)}
        selectedIds={new Set()}
        onToggleSelect={() => {}}
        onRequestTakedown={() => {
          setZoomViewerOpen(false);
          setTakedownOpen(true);
        }}
      />

      <TakedownModal
        photo={takedownOpen ? photo : null}
        onClose={() => setTakedownOpen(false)}
      />
    </div>
  );
}
