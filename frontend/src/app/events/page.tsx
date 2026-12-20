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
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, BellRing, Calendar, Clock, Download, Eye, Heart, Images, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDatePill } from "@/lib/date-bkk";
import { useEventDropAlerts } from "@/hooks/use-event-drop-alerts";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { BackToGalleryLink } from "@/components/layout/back-to-gallery-link";
import { PublicFooter } from "@/components/layout/software-info";
import type { EventSummary } from "@/types/api";
import { cn } from "@/lib/utils";

export default function AllEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const handleUpdateAlertCount = useCallback((eventId: string, nextCount: number) => {
    setEvents((prev) =>
      prev.map((e) => (e.id === eventId ? { ...e, alert_count: nextCount } : e))
    );
  }, []);

  const { isSubscribed, isBusy, toggleAlert } = useEventDropAlerts(handleUpdateAlertCount);

  useEffect(() => {
    apiFetch<EventSummary[]>("/api/v1/events")
      .then((res) => setEvents(res.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-transparent">
      <header className="sticky top-[3px] z-40 mx-auto w-full max-w-[1400px] px-4 pt-3">
        <div className="liquid-glass flex h-14 items-center justify-between rounded-full px-4">
          <div className="flex items-center gap-3">
            <BackToGalleryLink
              aria-label="กลับหน้าแกลเลอรี่"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </BackToGalleryLink>
            <img
              src="/logo-96.webp"
              alt="โลโก้สภานักเรียน"
              width={32}
              height={32}
              decoding="async"
              className="h-8 w-8 rounded-full object-cover"
            />
            <h1 className="text-sm font-semibold text-[var(--text-primary)]">
              รวมกิจกรรมทั้งหมด
            </h1>
          </div>
          <ThemeToggleButton className="bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-8 pb-12">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer aspect-[16/10] rounded-2xl" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="py-24 text-center text-sm text-[var(--text-secondary)]">
            ยังไม่มีกิจกรรมที่เผยแพร่ในขณะนี้
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const isComingSoon = ev.photo_count === 0;
              const subscribed = isSubscribed(ev.id);
              const busy = isBusy(ev.id);
              const waitingCount = ev.alert_count ?? 0;

              return (
                <div
                  key={ev.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <Link
                    href={`/?event=${encodeURIComponent(ev.slug)}`}
                    className="relative block aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]"
                  >
                    {ev.cover_thumb_url ? (
                      <img
                        src={ev.cover_thumb_url}
                        alt={ev.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : isComingSoon ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--surface-subtle)] px-6 text-center">
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                          <Clock className="h-6 w-6" />
                        </span>
                        <span className="rounded-full bg-[var(--accent-purple)] px-3 py-0.5 text-[11px] font-bold text-white">
                          เร็วๆ นี้ • กำลังเตรียมภาพ
                        </span>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          กดแจ้งเตือนไว้ เมื่อลงภาพระบบจะแจ้งทันที
                        </p>
                      </div>
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Images className="h-8 w-8 text-[var(--text-muted)]" />
                      </div>
                    )}

                    {isComingSoon && ev.cover_thumb_url && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple)] px-3 py-1 text-[11px] font-semibold text-white">
                        <Clock className="h-3 w-3" />
                        เร็วๆ นี้
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col p-4">
                    <Link href={`/?event=${encodeURIComponent(ev.slug)}`}>
                      <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] group-hover:text-[var(--accent-purple)]">
                        {ev.title}
                      </h2>
                    </Link>
                    {ev.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {ev.description}
                      </p>
                    )}

                    <div className="tabular-nums mt-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatThaiDatePill(ev.event_date)}
                      </span>
                      <span className="font-medium text-[var(--accent-purple)]">
                        {isComingSoon
                          ? "กำลังเตรียมภาพ"
                          : `${ev.photo_count.toLocaleString("th-TH")} รูป`}
                      </span>
                    </div>

                    {!isComingSoon && (
                      <div className="tabular-nums mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--surface-subtle)]/75 px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
                        <div className="flex items-center justify-center gap-1" title="ยอดถูกใจรวมสะสม">
                          <Heart className="h-3 w-3 shrink-0 text-[var(--accent-rose)]" />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {(ev.total_likes ?? 0).toLocaleString("th-TH")}
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-1 border-x border-[var(--hairline)]" title="ยอดดาวน์โหลดรวมสะสม">
                          <Download className="h-3 w-3 shrink-0 text-[var(--accent-purple)]" />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {(ev.total_downloads ?? 0).toLocaleString("th-TH")}
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-1" title="ยอดเข้าชมรวมสะสม">
                          <Eye className="h-3 w-3 shrink-0 text-[var(--status-info)]" />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {(ev.total_views ?? 0).toLocaleString("th-TH")}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Event Drop Alert Toggle Bar */}
                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleAlert(ev)}
                        className={cn(
                          "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors active:scale-[0.98] disabled:opacity-60",
                          subscribed
                            ? "bg-[var(--accent-purple)] text-white hover:bg-[var(--accent-purple-hover)]"
                            : isComingSoon
                              ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
                              : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                        )}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : subscribed ? (
                          <BellRing className="h-3.5 w-3.5" />
                        ) : (
                          <Bell className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {subscribed
                            ? "ตั้งแจ้งเตือนแล้ว"
                            : isComingSoon
                              ? "เตือนฉันเมื่อลงรูป"
                              : "เตือนเมื่อลงรูปเพิ่ม"}
                        </span>
                      </button>

                      {waitingCount > 0 && (
                        <span className="tabular-nums shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                          {waitingCount.toLocaleString("th-TH")} คนรอ
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
