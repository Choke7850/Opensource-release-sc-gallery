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

import { useState } from "react";
import { ArrowDownCircle, Calendar, ExternalLink, Images, Loader2, Shuffle } from "lucide-react";
import type { EventSummary } from "@/types/api";
import { formatThaiDatePill } from "@/lib/date-bkk";
import { cn } from "@/lib/utils";

interface EndOfGalleryPickerProps {
  totalShown: number;
  activeEventSlug: string;
  appendedEventSlugs: string[];
  events: EventSummary[];
  appendingSlug: string | null;
  onAppendEvent: (slug: string) => void;
  onSwitchEvent: (slug: string) => void;
  onShowAllEvents: () => void;
  onOpenShuffle?: () => void;
}

export function EndOfGalleryPicker({
  totalShown,
  activeEventSlug,
  appendedEventSlugs,
  events,
  appendingSlug,
  onAppendEvent,
  onSwitchEvent,
  onShowAllEvents,
  onOpenShuffle,
}: EndOfGalleryPickerProps) {
  const [expanded, setExpanded] = useState(true);

  const shownSet = new Set<string>([
    ...(activeEventSlug ? [activeEventSlug] : []),
    ...appendedEventSlugs,
  ]);
  const otherEvents = events.filter((e) => e.photo_count > 0 && !shownSet.has(e.slug));

  return (
    <section
      aria-label="ดูรูปภาพเพิ่มเติมจากกิจกรรมอื่น"
      className="mx-auto mt-10 max-w-4xl px-2 pb-10"
    >
      <div className="liquid-glass rounded-3xl border border-[var(--hairline)] p-5 text-center md:p-7">
        <p className="tabular-nums text-xs font-semibold text-[var(--accent-purple-text)]">
          แสดงครบทั้งหมด {totalShown.toLocaleString("th-TH")} รูปแล้ว
        </p>
        <h2 className="mt-1 text-base font-bold text-[var(--text-primary)] md:text-lg">
          {otherEvents.length > 0
            ? "อยากดูรูปภาพเพิ่มเติมต่อไหม? เลือกกิจกรรมที่ต้องการได้เลย"
            : "คุณเลื่อนชมภาพครบทุกกิจกรรมในหน้านี้แล้ว"}
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {otherEvents.length > 0
            ? "กด 'นำมาแสดงต่อด้านล่าง' เพื่อโหลดรูปจากงานอื่นต่อท้ายทันที หรือกด 'เปิดงานนี้' เพื่อสลับไปดูเฉพาะงานนั้น"
            : "ลองเปิดโหมดสุ่มความทรงจำ หรือสลับไปดูรวมทุกกิจกรรมทั้งหมด"}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {otherEvents.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
            >
              <ArrowDownCircle className="h-4 w-4" />
              <span>{expanded ? "ซ่อนตัวเลือกงานอื่น" : "ดูรูปเพิ่มเติม (เลือกงานต่อ)"}</span>
            </button>
          )}
          {activeEventSlug && (
            <button
              type="button"
              onClick={onShowAllEvents}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <Images className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>ดูรวมทุกกิจกรรมทั้งหมด</span>
            </button>
          )}
          {onOpenShuffle && (
            <button
              type="button"
              onClick={onOpenShuffle}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
              <span>สุ่มความทรงจำข้ามปี</span>
            </button>
          )}
        </div>

        {expanded && otherEvents.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
            {otherEvents.map((ev) => {
              const busy = appendingSlug === ev.slug;
              return (
                <div
                  key={ev.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--surface-subtle)]">
                    {ev.cover_thumb_url ? (
                      <img
                        src={ev.cover_thumb_url}
                        alt={ev.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Images className="h-6 w-6 text-[var(--text-muted)]" />
                      </div>
                    )}
                    <span className="tabular-nums absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                      {ev.photo_count.toLocaleString("th-TH")} รูป
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-3">
                    <h3 className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {ev.title}
                    </h3>
                    <p className="tabular-nums mt-0.5 inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                      <Calendar className="h-3 w-3" />
                      <span>{formatThaiDatePill(ev.event_date)}</span>
                    </p>

                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(appendingSlug)}
                        onClick={() => onAppendEvent(ev.slug)}
                        className={cn(
                          "inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent-purple)] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-55"
                        )}
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <ArrowDownCircle className="h-3 w-3" />
                        )}
                        <span>{busy ? "กำลังโหลด..." : "นำมาแสดงต่อ"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchEvent(ev.slug)}
                        aria-label={`เปิดดูเฉพาะงาน ${ev.title}`}
                        title="เปิดดูเฉพาะงานนี้"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
