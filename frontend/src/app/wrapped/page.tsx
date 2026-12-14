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
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Bookmark,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Heart,
  Loader2,
  LogIn,
  RotateCcw,
  Share2,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { BackToGalleryLink } from "@/components/layout/back-to-gallery-link";
import { renderWrappedStoryCanvas } from "@/lib/wrapped-card";
import type { UserWrappedStats } from "@/types/api";
import { cn } from "@/lib/utils";

const TOTAL_SLIDES = 5;

const ORIENT_TH: Record<string, string> = {
  portrait: "ภาพแนวตั้ง (Portrait)",
  landscape: "ภาพแนวนอน (Landscape)",
  square: "ภาพสี่เหลี่ยมจัตุรัส",
};

export default function SchoolWrappedPage() {
  const { user, loading: authLoading, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const [stats, setStats] = useState<UserWrappedStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.canShare === "function") {
        const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
        setCanNativeShare(navigator.canShare({ files: [probe] }));
      }
    } catch {
      setCanNativeShare(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<UserWrappedStats>("/api/v1/me/wrapped")
      .then((res) => setStats(res.data ?? null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  // Pre-render the shareable 9:16 Wrapped card once stats are loaded
  useEffect(() => {
    if (!stats) return;
    let cancelled = false;
    let localUrl: string | null = null;
    setCardBusy(true);

    renderWrappedStoryCanvas(stats)
      .then((canvas) => {
        if (cancelled) return;
        canvasRef.current = canvas;
        return new Promise<string>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(URL.createObjectURL(b)) : reject(new Error("blob failed"))),
            "image/jpeg",
            0.92
          );
        });
      })
      .then((url) => {
        if (!url) return;
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        localUrl = url;
        setCardPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCardBusy(false);
      });

    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [stats]);

  const goTo = useCallback((next: number) => {
    setSlide((cur) => {
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
      setDirection(clamped >= cur ? 1 : -1);
      return clamped;
    });
  }, []);

  const goNext = useCallback(() => goTo(slide + 1), [goTo, slide]);
  const goPrev = useCallback(() => goTo(slide - 1), [goTo, slide]);

  useEffect(() => {
    if (!stats) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stats, goNext, goPrev]);

  const exportWrappedPng = async (preferShare: boolean) => {
    if (!stats || !canvasRef.current) return;
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvasRef.current!.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("export failed"))),
          "image/png",
          1.0
        );
      });
      const filename = `SCHOOL-WRAPPED-${stats.year_be}.png`;
      const file = new File([blob], filename, { type: "image/png" });

      if (
        preferShare &&
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Year-End Wrapped ${stats.year_be}`,
          text: `สรุปความทรงจำคลังภาพโรงเรียนของคุณ (Your School)ของฉัน (${window.location.origin}/wrapped)`,
        });
        pushToast({ title: "เปิดเมนูแชร์เรียบร้อยแล้ว", tone: "success" });
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      pushToast({
        title: "บันทึกการ์ด Year-End Wrapped แล้ว",
        description: "พร้อมแชร์ลง Instagram Story (9:16)",
        tone: "success",
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      pushToast({ title: "ไม่สามารถบันทึกการ์ดได้", tone: "error" });
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-transparent px-4 py-12">
        <div className="liquid-glass-strong w-full max-w-md rounded-3xl p-8 text-center">
          <img
            src="/logo.svg"
            alt="ตราสภานักเรียน"
            width={56}
            height={56}
            className="mx-auto h-14 w-14 rounded-full object-cover ring-2 ring-[var(--accent-purple)]"
          />
          <p className="mt-4 text-xs font-bold tracking-wider text-[var(--accent-purple-text)] uppercase">
            Year-End Wrapped
          </p>
          <h1 className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
            สรุปความทรงจำคลังภาพของคุณ
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.example.edu) เพื่อดูสถิติส่วนตัว ยอดดาวน์โหลด งานที่อินที่สุด
            ช่างภาพคนโปรด และสร้างการ์ดแชร์ลง IG Story ของคุณเอง
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => loginWithGoogle("/wrapped")}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <LogIn className="h-4 w-4" />
              <span>เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.example.edu)</span>
            </button>
            <Link
              href="/"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>กลับหน้าแกลเลอรี่</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-transparent px-3 pt-3 pb-8 md:px-6">
      {/* Compact Top Navigation */}
      <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 pb-3">
        <BackToGalleryLink className="liquid-glass inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" />
          <span>แกลเลอรี่</span>
        </BackToGalleryLink>
        <div className="liquid-glass inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
          <Award className="h-4 w-4 text-[var(--accent-purple)]" />
          <span>Year-End Wrapped {stats?.year_be ?? ""}</span>
        </div>
        <Link
          href="/favorites"
          className="liquid-glass inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Bookmark className="h-4 w-4" />
          <span className="hidden sm:inline">รายการโปรด</span>
        </Link>
      </header>

      {/* Main Story-Deck Stage */}
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center">
        {loading || authLoading ? (
          <div className="liquid-glass-strong flex aspect-[9/14] max-h-[78dvh] w-full flex-col items-center justify-center gap-3 rounded-[30px] p-8">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-purple)]" />
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              กำลังรวบรวมความทรงจำของคุณ...
            </p>
          </div>
        ) : !stats ? (
          <div className="liquid-glass-strong rounded-[30px] p-8 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              ไม่สามารถโหลดข้อมูล Wrapped ได้ในขณะนี้
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex h-10 items-center rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
            >
              กลับหน้าแรก
            </Link>
          </div>
        ) : (
          <div
            onTouchStart={(e) => {
              if (e.touches.length === 1) touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || e.changedTouches.length !== 1) return;
              const dx = e.changedTouches[0].clientX - touchStartX.current;
              touchStartX.current = null;
              if (dx < -45) goNext();
              else if (dx > 45) goPrev();
            }}
            className="liquid-glass-strong relative flex min-h-[560px] flex-col overflow-hidden rounded-[30px] border border-[var(--glass-border)] p-5 md:min-h-[620px] md:p-7"
          >
            {/* Solid Top Purple Accent Bar */}
            <div className="absolute inset-x-0 top-0 h-1 bg-[var(--accent-purple)]" />

            {/* Story Progress Indicators */}
            <div className="mb-5 flex items-center gap-1.5 pt-1">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`สไลด์ที่ ${idx + 1}`}
                  onClick={() => goTo(idx)}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full transition-all duration-300",
                      idx <= slide ? "w-full bg-[var(--accent-purple)]" : "w-0 bg-transparent"
                    )}
                  />
                </button>
              ))}
            </div>

            {/* Animated Slide Body */}
            <div className="relative flex flex-1 flex-col justify-center overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                {slide === 0 && (
                  <motion.div
                    key="slide-0"
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5 text-center"
                  >
                    <img
                      src="/logo.svg"
                      alt="ตราสภานักเรียน"
                      width={68}
                      height={68}
                      className="mx-auto h-17 w-17 rounded-full object-cover ring-2 ring-[var(--accent-purple)]"
                    />
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-bold tracking-wider text-[var(--accent-purple-text)] uppercase">
                        Year-End Wrapped {stats.year_be}
                      </span>
                      <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-3xl">
                        {stats.display_name}
                      </h1>
                      {(stats.class_room || stats.study_plan) && (
                        <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                          {[stats.class_room, stats.study_plan].filter(Boolean).join(" • ")}
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                      <p className="text-[11px] font-semibold tracking-wide text-[var(--accent-purple-text)] uppercase">
                        สไตล์การเก็บความทรงจำของคุณ
                      </p>
                      <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                        {stats.persona_title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {stats.persona_subtitle}
                      </p>
                    </div>

                    {stats.active_days > 0 && (
                      <p className="tabular-nums text-xs text-[var(--text-muted)]">
                        คุณเข้ามาบันทึกความทรงจำในคลังภาพแล้ว{" "}
                        <strong className="text-[var(--text-primary)]">
                          {stats.active_days.toLocaleString("th-TH")} วัน
                        </strong>
                      </p>
                    )}
                  </motion.div>
                )}

                {slide === 1 && (
                  <motion.div
                    key="slide-1"
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div className="text-center">
                      <p className="text-xs font-semibold tracking-wide text-[var(--accent-purple-text)] uppercase">
                        สถิติความทรงจำของคุณ
                      </p>
                      <h2 className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                        ตลอดช่วงเวลาที่ผ่านมา
                      </h2>
                      {stats.top_percentile > 0 && stats.top_percentile <= 50 && (
                        <span className="tabular-nums mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-rose)]">
                          <Award className="h-3.5 w-3.5" />
                          ติดอันดับ Top {stats.top_percentile}% ผู้ใช้งานที่แอคทีฟที่สุด
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-center">
                        <Download className="mx-auto h-5 w-5 text-[var(--accent-purple)]" />
                        <p className="tabular-nums mt-2 text-3xl font-bold text-[var(--text-primary)]">
                          {stats.total_downloads.toLocaleString("th-TH")}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">ดาวน์โหลดภาพ</p>
                      </div>

                      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-center">
                        <Heart className="mx-auto h-5 w-5 text-[var(--accent-rose)]" />
                        <p className="tabular-nums mt-2 text-3xl font-bold text-[var(--text-primary)]">
                          {stats.total_likes.toLocaleString("th-TH")}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">กดถูกใจ (หัวใจ)</p>
                      </div>

                      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-center">
                        <Bookmark className="mx-auto h-5 w-5 text-amber-500" />
                        <p className="tabular-nums mt-2 text-3xl font-bold text-[var(--text-primary)]">
                          {stats.total_favorites.toLocaleString("th-TH")}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">บันทึกรายการโปรด</p>
                      </div>
                    </div>

                    {stats.total_interactions === 0 && (
                      <div className="rounded-2xl bg-[var(--surface-subtle)] p-4 text-center text-xs text-[var(--text-secondary)]">
                        เริ่มกดถูกใจ บันทึก หรือดาวน์โหลดรูปในแกลเลอรี่ แล้วกลับมาดูสถิติอัปเดตสดที่นี่ได้ทุกเวลา
                      </div>
                    )}
                  </motion.div>
                )}

                {slide === 2 && (
                  <motion.div
                    key="slide-2"
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div className="text-center">
                      <p className="text-xs font-semibold tracking-wide text-[var(--accent-purple-text)] uppercase">
                        กิจกรรมที่อินที่สุด
                      </p>
                      <h2 className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                        {stats.top_event ? stats.top_event.title : "รอคุณเลือกกิจกรรมโปรด"}
                      </h2>
                    </div>

                    {stats.top_event?.cover_thumb_url && (
                      <div className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-black">
                        <img
                          src={stats.top_event.cover_thumb_url}
                          alt={stats.top_event.title}
                          className="aspect-[16/9] w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                          <span>ช่วงเวลาที่เข้าส่องบ่อยสุด</span>
                        </div>
                        <p className="tabular-nums mt-1.5 text-base font-bold text-[var(--text-primary)]">
                          {stats.has_peak_hour
                            ? `${String(stats.peak_hour).padStart(2, "0")}:00 – ${String(stats.peak_hour).padStart(2, "0")}:59 น.`
                            : "ยังไม่ระบุช่วงเวลา"}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          <Calendar className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                          <span>แนวภาพที่คุณชอบ</span>
                        </div>
                        <p className="mt-1.5 text-base font-bold text-[var(--text-primary)]">
                          {ORIENT_TH[stats.favorite_orientation] ?? "ครบทุกมุมมอง"}
                        </p>
                      </div>
                    </div>

                    {stats.top_event && (
                      <div className="text-center">
                        <Link
                          href={`/?event=${encodeURIComponent(stats.top_event.slug)}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-4 text-xs font-semibold text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
                        >
                          <span>กลับไปดูรูปงาน {stats.top_event.title}</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    )}
                  </motion.div>
                )}

                {slide === 3 && (
                  <motion.div
                    key="slide-3"
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5 text-center"
                  >
                    <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                      <Camera className="h-8 w-8" />
                    </div>

                    <div>
                      <p className="text-xs font-semibold tracking-wide text-[var(--accent-purple-text)] uppercase">
                        ช่างภาพคนโปรดของคุณ
                      </p>
                      <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                        {stats.top_photographer
                          ? stats.top_photographer.display_name
                          : "ทีมช่างภาพสภานักเรียน"}
                      </h2>
                      {stats.top_photographer?.department && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {stats.top_photographer.department}
                        </p>
                      )}
                      {stats.top_photographer && (
                        <p className="tabular-nums mt-2 text-xs text-[var(--text-muted)]">
                          คุณถูกใจและเก็บภาพจากช่างภาพท่านนี้ทั้งหมด{" "}
                          <strong className="text-[var(--text-primary)]">
                            {stats.top_photographer.count.toLocaleString("th-TH")} ครั้ง
                          </strong>
                        </p>
                      )}
                    </div>

                    {stats.top_photographer?.instagram_handle && (
                      <div>
                        <a
                          href={`https://www.instagram.com/${encodeURIComponent(stats.top_photographer.instagram_handle.replace(/^@/, ""))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-rose-soft)] px-4 text-xs font-semibold text-[var(--accent-rose)] transition-opacity hover:opacity-85"
                        >
                          <InstagramIcon className="h-4 w-4" />
                          <span>ติดตาม {stats.top_photographer.instagram_handle}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    )}

                    {stats.highlight_photos.length > 0 && (
                      <div className="grid grid-cols-4 gap-1.5 pt-2">
                        {stats.highlight_photos.map((hp) => (
                          <Link
                            key={hp.id}
                            href={`/p/${encodeURIComponent(hp.short_code)}`}
                            className="overflow-hidden rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]"
                          >
                            <img
                              src={hp.thumb_url}
                              alt={hp.short_code}
                              className="aspect-square w-full object-cover"
                            />
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}

                {slide === 4 && (
                  <motion.div
                    key="slide-4"
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4 text-center"
                  >
                    <div>
                      <p className="text-xs font-semibold tracking-wide text-[var(--accent-purple-text)] uppercase">
                        แชร์ให้เพื่อนดูเลย
                      </p>
                      <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                        การ์ด Year-End Wrapped (9:16)
                      </h2>
                    </div>

                    <div className="flex justify-center">
                      <div className="relative aspect-[9/16] w-[196px] overflow-hidden rounded-[20px] border border-[var(--hairline)] bg-black shadow-lg sm:w-[216px]">
                        {cardPreviewUrl ? (
                          <img
                            src={cardPreviewUrl}
                            alt="การ์ด Year-End Wrapped"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-purple)]" />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={cardBusy || !cardPreviewUrl}
                        onClick={() => void exportWrappedPng(canNativeShare)}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                      >
                        {canNativeShare ? (
                          <InstagramIcon className="h-4 w-4" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        <span>
                          {canNativeShare ? "แชร์ลง IG Story" : "บันทึกการ์ด PNG (9:16)"}
                        </span>
                      </button>

                      {canNativeShare && (
                        <button
                          type="button"
                          disabled={cardBusy || !cardPreviewUrl}
                          onClick={() => void exportWrappedPng(false)}
                          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                        >
                          <Download className="h-4 w-4" />
                          <span>บันทึก PNG</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Slide Navigation Controls */}
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
              <button
                type="button"
                onClick={goPrev}
                disabled={slide === 0}
                className="inline-flex h-10 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>ก่อนหน้า</span>
              </button>

              <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
                {slide + 1} / {TOTAL_SLIDES}
              </span>

              {slide < TOTAL_SLIDES - 1 ? (
                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex h-10 items-center gap-1 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goTo(0)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>ดูซ้ำ</span>
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
