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
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  Search,
  SlidersHorizontal,
  CheckSquare,
  ChevronDown,
  LogIn,
  LogOut,
  Flag,
  LayoutGrid,
  X,
  Calendar,
  Info,
  CheckCircle2,
  Bookmark,
  Award,
  Trophy,
  ScanFace,
  Code2,
  BookOpen,
  Bug,
  Menu,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { openAiFaceModal, openUiSettingsModal } from "@/lib/ui-preferences";
import { playTapSound } from "@/lib/sound-engine";
import { useAuth } from "@/hooks/use-auth";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { NotificationBell } from "@/components/ui/notification-bell";
import { SoftwareInfoSheet } from "@/components/layout/software-info";
import { APP_META } from "@/lib/app-meta";
import { ROLE_LABELS_TH, type EventSummary } from "@/types/api";
import { cn } from "@/lib/utils";

interface PublicHeaderProps {
  events: EventSummary[];
  activeEventSlug: string;
  onSelectEvent: (slug: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilterCount: number;
  onOpenFilters: () => void;
  gridScale: number;
  onOpenDisplaySettings: () => void;
  selectMode: boolean;
  onToggleSelectMode: () => void;
  mobileCols: 1 | 2 | 3;
  onCycleMobileCols: () => void;
}

export function PublicHeader({
  events,
  activeEventSlug,
  onSelectEvent,
  searchQuery,
  onSearchChange,
  activeFilterCount,
  onOpenFilters,
  gridScale,
  onOpenDisplaySettings,
  selectMode,
  onToggleSelectMode,
  mobileCols,
  onCycleMobileCols,
}: PublicHeaderProps) {
  const { user, loginWithGoogle, logout } = useAuth();
  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [hideTopBar, setHideTopBar] = useState(false);
  const lastScrollY = useRef(0);
  const headerRef = useRef<HTMLElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const handleDrawerDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 80 || info.velocity.x > 420) {
      setDrawerOpen(false);
    }
  };

  useEffect(() => {
    const onFocusSearch = () => {
      if (window.innerWidth >= 768 && desktopSearchRef.current) {
        desktopSearchRef.current.focus();
        desktopSearchRef.current.select();
      } else {
        setMobileSearchOpen(true);
      }
    };
    window.addEventListener("scphoto:focus-search", onFocusSearch);
    return () => window.removeEventListener("scphoto:focus-search", onFocusSearch);
  }, []);

  useEffect(() => {
    if (!eventMenuOpen && !userMenuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setEventMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEventMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [eventMenuOpen, userMenuOpen]);

  useEffect(() => {
    const onScroll = () => {
      if (eventMenuOpen || userMenuOpen || mobileSearchOpen || drawerOpen) {
        setHideTopBar(false);
        return;
      }
      const y = window.scrollY;
      if (y > 90 && y > lastScrollY.current + 8) {
        setHideTopBar(true);
      } else if (y < lastScrollY.current - 8 || y < 40) {
        setHideTopBar(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [eventMenuOpen, userMenuOpen, mobileSearchOpen, drawerOpen]);

  const currentEvent = events.find((e) => e.slug === activeEventSlug);

  return (
    <>
      <header
        ref={headerRef}
        className={cn(
          "sticky top-[3px] z-50 transition-transform duration-200 md:translate-y-0",
          hideTopBar ? "-translate-y-full md:translate-y-0" : "translate-y-0"
        )}
      >
        <div className="mx-auto max-w-[1800px] px-2.5 pt-2 md:px-6 md:pt-2.5">
          <div className="liquid-glass flex h-13 items-center justify-between gap-1.5 rounded-full px-2.5 md:h-15 md:gap-3 md:px-4">
            {/* Left: Official Crest + Event Switcher */}
            <div className="relative flex min-w-0 items-center gap-1.5 md:gap-2.5">
              <Link href="/" className="flex shrink-0 items-center gap-2">
                <img
                  src="/logo-96.webp"
                  alt="สภานักเรียนโรงเรียนของคุณ (Your School)"
                  width={36}
                  height={36}
                  decoding="async"
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-[var(--hairline)] md:h-9 md:w-9"
                />
                <span className="hidden text-sm font-semibold tracking-tight text-[var(--text-primary)] lg:inline">
                  SC Gallery
                </span>
              </Link>

              <div className="h-4 w-px bg-[var(--hairline)] md:h-5" />

              <button
                type="button"
                onClick={() => {
                  setEventMenuOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                className="flex h-9 min-w-0 items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] md:h-auto md:gap-1.5 md:px-3 md:py-1.5 md:text-sm"
              >
                <span className="max-w-[115px] truncate sm:max-w-[200px]">
                  {currentEvent ? currentEvent.title : "ทุกกิจกรรม"}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200",
                    eventMenuOpen && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence>
                {eventMenuOpen && (
                  <motion.div
                    key="event-menu"
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="liquid-glass-strong absolute top-12 left-0 z-50 w-72 origin-top-left overflow-hidden rounded-2xl p-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectEvent("");
                        setEventMenuOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                        activeEventSlug === ""
                          ? "bg-[var(--accent-purple)] text-white"
                          : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                      )}
                    >
                      <span>ทุกกิจกรรมทั้งหมด</span>
                    </button>
                    <div className="my-1 h-px bg-[var(--hairline)]" />
                    <div className="max-h-64 space-y-0.5 overflow-y-auto">
                      {events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            onSelectEvent(ev.slug);
                            setEventMenuOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors",
                            activeEventSlug === ev.slug
                              ? "bg-[var(--accent-purple)] font-medium text-white"
                              : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                          )}
                        >
                          <span className="truncate">{ev.title}</span>
                          <span className="tabular-nums shrink-0 opacity-75">
                            {ev.photo_count}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="my-1 h-px bg-[var(--hairline)]" />
                    <Link
                      href="/events"
                      onClick={() => setEventMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--accent-purple)] hover:bg-[var(--surface-subtle)]"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>ดูหน้ารวมกิจกรรมทั้งหมด</span>
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Center: Quick Search (PC / iPad) */}
            <div className="hidden max-w-md flex-1 items-center md:flex">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  ref={desktopSearchRef}
                  data-gallery-search="true"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="ค้นหาด้วย AI เช่น วิ่งแข่ง, เวที, เสื้อสีแดง, ช่างภาพ หรือกด / หรือ ⌘K"
                  className="h-10 w-full rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)]/80 pr-9 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange("")}
                    aria-label="ล้างคำค้นหา"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-primary)] opacity-90 transition-all hover:bg-[var(--surface-hover)] hover:opacity-100 active:scale-90"
                  >
                    <X className="h-4 w-4" strokeWidth={2.8} />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Filter, Select Mode, Theme Toggler, Account */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenFilters}
                className={cn(
                  "hidden h-10 items-center gap-2 rounded-full px-3.5 text-xs font-medium transition-colors md:inline-flex",
                  activeFilterCount > 0
                    ? "bg-[var(--accent-purple)] text-white"
                    : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                )}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>ตัวกรอง</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-[11px] font-semibold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenDisplaySettings}
                title="ตั้งค่าขนาดและความหนาแน่นรูปภาพ"
                className={cn(
                  "hidden h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors md:inline-flex",
                  gridScale !== 100
                    ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                    : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
                <span className="tabular-nums hidden xl:inline">{gridScale}%</span>
              </button>

              <button
                type="button"
                onClick={onToggleSelectMode}
                className={cn(
                  "hidden h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors md:inline-flex",
                  selectMode
                    ? "bg-[var(--accent-purple)] text-white"
                    : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                )}
              >
                <CheckSquare className="h-4 w-4" />
                <span className="hidden lg:inline">{selectMode ? "กำลังเลือกรูป" : "เลือกโหลด ZIP"}</span>
              </button>

              <Link
                href="/rewards"
                onClick={() => playTapSound()}
                title="คลังรางวัล & ความสำเร็จของฉัน (รองรับทั้งล็อกอินและผู้เยี่ยมชม 15 วัน)"
                className="hidden h-10 items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/18 via-purple-500/15 to-rose-500/18 px-3 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/30 transition-all hover:from-amber-500/28 hover:to-rose-500/28 active:scale-95 md:inline-flex"
              >
                <Trophy className="h-4 w-4 text-amber-400" />
                <span className="hidden xl:inline">รางวัลของฉัน</span>
              </Link>

              <NotificationBell mode="public" align="right" />

              <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] md:h-10 md:w-10" />

              {/* Desktop Account Dropdown (logged-in) or Login + Drawer Menu (guest) */}
              {user ? (
                <div className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen((v) => !v);
                      setEventMenuOpen(false);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] pr-2.5 pl-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] md:h-10 md:gap-2 md:pr-2.5 md:pl-1.5"
                  >
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.display_name}
                        className="h-6 w-6 rounded-full object-cover md:h-7 md:w-7"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-purple)] text-[10px] font-semibold text-white md:h-7 md:w-7 md:text-[11px]">
                        {user.display_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-[110px] truncate xl:inline">
                      {user.display_name}
                    </span>
                    <span className="max-w-[82px] truncate rounded-full bg-[var(--accent-purple-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)] sm:max-w-none sm:px-2">
                      {ROLE_LABELS_TH[user.role]}
                    </span>
                  </button>

                  <AnimatePresence>
                    {userMenuOpen && (
                      <motion.div
                        key="user-menu"
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="liquid-glass-strong absolute top-12 right-0 z-50 w-76 origin-top-right rounded-2xl p-2.5"
                      >
                        <div className="flex items-start gap-3 rounded-xl bg-[var(--surface)]/80 p-3">
                          {user.avatar_url ? (
                            <img
                              src={user.avatar_url}
                              alt={user.display_name}
                              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[var(--hairline)]"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-purple)] text-sm font-semibold text-white">
                              {user.display_name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {user.display_name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">
                              {user.email}
                            </p>
                            {(user.class_room || user.student_id) && (
                              <p className="tabular-nums mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                                {[
                                  user.class_room,
                                  user.study_plan,
                                  user.student_id ? `รหัส ${user.student_id}` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </p>
                            )}
                            {user.department && (
                              <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--accent-purple)]">
                                {user.department}
                                {user.position ? ` • ${user.position}` : ""}
                              </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="inline-block rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                                {ROLE_LABELS_TH[user.role]}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--status-ok)]">
                                <CheckCircle2 className="h-3 w-3" />
                                ยืนยันแล้ว
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="my-2 h-px bg-[var(--hairline)]" />
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            openAiFaceModal();
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple-soft)]"
                        >
                          <span className="flex items-center gap-2">
                            <ScanFace className="h-4 w-4 text-[var(--accent-purple)]" />
                            <span>ค้นหารูปตัวเองด้วย AI</span>
                          </span>
                          <span className="rounded-full bg-gradient-to-r from-[var(--accent-purple)] to-indigo-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            AI
                          </span>
                        </button>
                        <Link
                          href="/rewards"
                          onClick={() => {
                            playTapSound();
                            setUserMenuOpen(false);
                          }}
                          className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-amber-400 transition-colors hover:bg-amber-500/15"
                        >
                          <span className="flex items-center gap-2">
                            <Trophy className="h-4 w-4 text-amber-400" />
                            <span>รางวัลของฉัน & ป้ายความสำเร็จ</span>
                          </span>
                          <span className="rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            24+
                          </span>
                        </Link>
                        <Link
                          href="/wrapped"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple-soft)]"
                        >
                          <span className="flex items-center gap-2">
                            <Award className="h-4 w-4 text-[var(--accent-purple)]" />
                            <span>SC Wrapped ของฉัน</span>
                          </span>
                          <span className="rounded-full bg-[var(--accent-purple)] px-1.5 py-0.5 text-[9px] font-bold text-white">
                            ใหม่
                          </span>
                        </Link>
                        <Link
                          href="/favorites"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <Bookmark className="h-4 w-4 text-amber-500" />
                          <span>รายการโปรด & ประวัติของฉัน</span>
                        </Link>
                        <Link
                          href="/my-reports"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <Flag className="h-4 w-4 text-[var(--text-secondary)]" />
                          <span>คำร้องขอลบรูปของฉัน</span>
                        </Link>
                        <Link
                          href="/report"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <span className="flex items-center gap-2">
                            <Bug className="h-4 w-4 text-[var(--accent-rose)]" />
                            <span>รายงานปัญหาระบบ / แจ้งด่วน</span>
                          </span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            openUiSettingsModal();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
                          <span>การตั้งค่า</span>
                        </button>
                        <Link
                          href="/guide"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <BookOpen className="h-4 w-4 text-[var(--accent-purple)]" />
                          <span>คู่มือการใช้งาน & คีย์ลัด</span>
                        </Link>
                        <Link
                          href="/license"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <span className="flex items-center gap-2">
                            <Code2 className="h-4 w-4 text-[var(--accent-purple)]" />
                            <span>Open-Source & สัญญาอนุญาต</span>
                          </span>
                          <span className="rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-secondary)]">
                            GitHub
                          </span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            setAboutOpen(true);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <span className="flex items-center gap-2">
                            <Info className="h-4 w-4 text-[var(--accent-purple)]" />
                            <span>ข้อมูลซอฟต์แวร์ & ติดต่อสภา</span>
                          </span>
                          <span className="tabular-nums text-[10px] text-[var(--text-muted)]">
                            {APP_META.version}
                          </span>
                        </button>
                        <div className="my-1.5 h-px bg-[var(--hairline)]" />
                        <button
                          type="button"
                          onClick={async () => {
                            setUserMenuOpen(false);
                            await logout();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--accent-rose)] transition-colors hover:bg-[var(--accent-rose-soft)]"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>ออกจากระบบ</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="hidden items-center gap-1.5 md:flex">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      loginWithGoogle();
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-purple-hover)]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>เข้าสู่ระบบ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setEventMenuOpen(false);
                      setUserMenuOpen(false);
                      setDrawerOpen(true);
                    }}
                    aria-label="เปิดเมนูทั้งหมด"
                    title="เมนูทั้งหมด (คู่มือ, รางวัล, AI, ตั้งค่า)"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-all hover:bg-[var(--surface-hover)] active:scale-95"
                  >
                    <Menu className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Mobile Unified 3-Line Slide-Out Drawer Trigger (keeps top bar clean: only Bell + Theme + Menu!) */}
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setEventMenuOpen(false);
                  setUserMenuOpen(false);
                  setDrawerOpen(true);
                }}
                aria-label="เปิดเมนูทั้งหมด"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-all hover:bg-[var(--surface-hover)] active:scale-95 md:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
                {user && (
                  <span className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[var(--surface)]" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile inline expandable search */}
          <AnimatePresence>
            {mobileSearchOpen && (
              <motion.div
                key="mobile-search"
                initial={{ opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
                className="mt-2 md:hidden"
              >
                <div className="liquid-glass-strong relative flex items-center rounded-full px-3 py-1.5">
                  <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="ค้นหาด้วย AI เช่น วิ่งแข่ง, เวที, #IMG-xxxx..."
                    className="h-9 w-full bg-transparent px-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange("");
                      setMobileSearchOpen(false);
                    }}
                    aria-label="ปิดช่องค้นหา"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-90"
                  >
                    <X className="h-4 w-4" strokeWidth={2.8} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Mobile Thumb-Zone Bottom Floating Pill Bar (hidden when Multi-Select Dock replaces it) */}
      <AnimatePresence>
        {!selectMode && (
          <motion.nav
            key="mobile-pill-nav"
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            aria-label="แถบควบคุมสำหรับมือถือ"
            className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] md:hidden"
          >
            <div className="liquid-glass-strong pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full p-1">
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className={cn(
                  "inline-flex h-11 items-center gap-1 rounded-full px-3.5 text-xs font-medium transition-transform active:scale-95",
                  mobileSearchOpen || searchQuery
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-primary)]"
                )}
              >
                <Search className="h-3.5 w-3.5" />
                <span>ค้นหา</span>
              </button>

              <button
                type="button"
                onClick={onOpenFilters}
                className={cn(
                  "inline-flex h-11 items-center gap-1 rounded-full px-3.5 text-xs font-medium transition-transform active:scale-95",
                  activeFilterCount > 0
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-primary)]"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>ตัวกรอง</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-semibold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleSelectMode}
                className="inline-flex h-11 items-center gap-1 rounded-full px-3.5 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-95"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>เลือก</span>
              </button>

              <button
                type="button"
                onClick={onCycleMobileCols}
                aria-label="สลับจำนวนคอลัมน์รูปภาพ"
                className="tabular-nums inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-95"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>{mobileCols}</span>
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
      <SoftwareInfoSheet open={aboutOpen} onClose={() => setAboutOpen(false)} />

      {/* Ultra-Smooth Slide-Out Side Drawer (Mobile All Users + Desktop Guests) */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-[80] flex justify-end">
            {/* Soft Frosted Backdrop */}
            <motion.div
              key="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />

            {/* Spring Slide-Out Panel (supports smooth swipe-right to close) */}
            <motion.aside
              key="drawer-panel"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 36, mass: 0.86 }}
              drag="x"
              dragConstraints={{ left: 0, right: 360 }}
              dragElastic={{ left: 0, right: 0.18 }}
              onDragEnd={handleDrawerDragEnd}
              aria-label="เมนูนำทางหลัก"
              className="liquid-glass-strong relative z-10 flex h-full w-[min(88vw,340px)] flex-col overflow-hidden border-l border-[var(--glass-border)] shadow-2xl"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))]">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/logo-96.webp"
                    alt="SC Gallery"
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-[var(--hairline)]"
                  />
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">SC Gallery</p>
                    <p className="tabular-nums text-[10px] font-medium text-[var(--text-muted)]">
                      {APP_META.version} • เมนู &amp; การควบคุมทั้งหมด
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="ปิดเมนู"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-transform hover:bg-[var(--surface-hover)] active:scale-90"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                {/* 1. Account / Prominent Login Hero Card */}
                {user ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/85 p-3">
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.display_name}
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-[var(--accent-purple)]/40"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-purple)] text-sm font-bold text-white">
                        {user.display_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {user.display_name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {user.email}
                      </p>
                      {(user.class_room || user.student_id) && (
                        <p className="tabular-nums mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          {[user.class_room, user.study_plan, user.student_id ? `รหัส ${user.student_id}` : ""]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                          {ROLE_LABELS_TH[user.role]}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-[var(--status-ok)]">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ยืนยันแล้ว
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[var(--accent-purple)]/40 bg-gradient-to-br from-[var(--accent-purple)]/18 via-[var(--surface)] to-indigo-500/12 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                      <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                      <span className="truncate">เข้าสู่ระบบเพื่อปลดล็อกครบทุกฟีเจอร์</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      ใช้ AI หารูปตัวเอง 3 มุม บันทึกรายการโปรด รับป้ายรางวัลถาวร และดู SC Wrapped
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        loginWithGoogle();
                      }}
                      className="mt-3 flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--accent-purple)] px-4 text-xs font-bold text-white shadow-lg shadow-purple-500/25 transition-transform hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
                    >
                      <LogIn className="h-4 w-4 shrink-0" />
                      <span>เข้าสู่ระบบ (@school.edu)</span>
                    </button>
                  </div>
                )}

                {/* 2. PC-Class Quick Gallery Controls (accessible on Mobile!) */}
                <div className="space-y-1.5">
                  <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    เครื่องมือควบคุมแกลเลอรี่
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        onOpenFilters();
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 rounded-2xl border px-1.5 py-2.5 text-[11px] font-semibold transition-transform active:scale-95",
                        activeFilterCount > 0
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                          : "border-[var(--hairline)] bg-[var(--surface)]/80 text-[var(--text-primary)]"
                      )}
                    >
                      <SlidersHorizontal className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">ตัวกรอง{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        onToggleSelectMode();
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 rounded-2xl border px-1.5 py-2.5 text-[11px] font-semibold transition-transform active:scale-95",
                        selectMode
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                          : "border-[var(--hairline)] bg-[var(--surface)]/80 text-[var(--text-primary)]"
                      )}
                    >
                      <CheckSquare className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">{selectMode ? "กำลังเลือก" : "โหลด ZIP"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        onOpenDisplaySettings();
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/80 px-1.5 py-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition-transform active:scale-95"
                    >
                      <LayoutGrid className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                      <span className="tabular-nums whitespace-nowrap">ขนาด {gridScale}%</span>
                    </button>
                  </div>
                </div>

                {/* 3. Open Features (Available Instantly — No Login Required!) */}
                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    เมนูหลัก (ใช้งานได้ไม่ต้องล็อกอิน)
                  </p>
                  <div className="space-y-0.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/75 p-1.5">
                    <Link
                      href="/rewards"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-semibold text-amber-400 transition-colors hover:bg-amber-500/15"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                        <span className="truncate">รางวัลของฉัน</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        {user ? "24+" : "15 วัน"}
                      </span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        openAiFaceModal();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple-soft)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <ScanFace className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                        <span className="truncate">ค้นหารูปตัวเองด้วย AI</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-gradient-to-r from-[var(--accent-purple)] to-indigo-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        3 มุม
                      </span>
                    </button>

                    <Link
                      href="/events"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <Calendar className="h-4 w-4 shrink-0 text-sky-400" />
                      <span className="truncate">รวมกิจกรรมทั้งหมด</span>
                    </Link>

                    <Link
                      href="/guide"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                        <span className="truncate">คู่มือ 3D &amp; คีย์ลัด</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-purple-text)]">
                        7 อุปกรณ์
                      </span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        openUiSettingsModal();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      <span className="truncate">การตั้งค่า &amp; เสียงเอฟเฟกต์</span>
                    </button>

                    <Link
                      href="/report"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <Bug className="h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
                      <span className="truncate">รายงานปัญหา / แจ้งด่วน</span>
                    </Link>
                  </div>
                </div>

                {/* 4. Member Personal Collection (when logged in) */}
                {user && (
                  <div className="space-y-1">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      พื้นที่ส่วนตัวของฉัน
                    </p>
                    <div className="space-y-0.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/75 p-1.5">
                      <Link
                        href="/wrapped"
                        onClick={() => {
                          playTapSound();
                          setDrawerOpen(false);
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-semibold text-[var(--accent-purple-text)] transition-colors hover:bg-[var(--accent-purple-soft)]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Award className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                          <span className="truncate">SC Wrapped ของฉัน</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-purple)] px-2 py-0.5 text-[10px] font-bold text-white">
                          ใหม่
                        </span>
                      </Link>
                      <Link
                        href="/favorites"
                        onClick={() => {
                          playTapSound();
                          setDrawerOpen(false);
                        }}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <Bookmark className="h-4 w-4 shrink-0 text-amber-500" />
                        <span className="truncate">รายการโปรด &amp; ประวัติของฉัน</span>
                      </Link>
                      <Link
                        href="/my-reports"
                        onClick={() => {
                          playTapSound();
                          setDrawerOpen(false);
                        }}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <Flag className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                        <span className="truncate">คำร้องขอลบรูปของฉัน</span>
                      </Link>
                    </div>
                  </div>
                )}

                {/* 5. Privacy, Open-Source & System Info */}
                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    ข้อมูลระบบ &amp; ความเป็นส่วนตัว
                  </p>
                  <div className="space-y-0.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/75 p-1.5">
                    <Link
                      href="/privacy"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="truncate">นโยบายความเป็นส่วนตัว (PDPA)</span>
                    </Link>
                    <Link
                      href="/license"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Code2 className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                        <span className="truncate">Open-Source &amp; สัญญาอนุญาต</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                        GitHub
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setDrawerOpen(false);
                        setAboutOpen(true);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Info className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                        <span className="truncate">ข้อมูลซอฟต์แวร์ &amp; ติดต่อสภา</span>
                      </span>
                      <span className="tabular-nums shrink-0 whitespace-nowrap text-[10px] text-[var(--text-muted)]">
                        {APP_META.version}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 6. Logout Button (Logged-in users) */}
                {user && (
                  <button
                    type="button"
                    onClick={async () => {
                      playTapSound();
                      setDrawerOpen(false);
                      await logout();
                    }}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)] text-xs font-bold text-[var(--accent-rose)] transition-transform active:scale-[0.98]"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>ออกจากระบบ</span>
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
