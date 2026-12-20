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
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useDragControls, type PanInfo } from "motion/react";
import {
  LayoutDashboard,
  Activity,
  BarChart3,
  UploadCloud,
  Link2,
  Calendar,
  Images,
  Sparkles,
  Trophy,
  Flag,
  Bug,
  Megaphone,
  Users,
  Cpu,
  FileClock,
  BookOpen,
  Code2,
  LogIn,
  LogOut,
  ExternalLink,
  ShieldAlert,
  Info,
  Menu,
  Monitor,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { NotificationBell } from "@/components/ui/notification-bell";
import { ProgressiveBlur } from "@/components/ui/progressive-blur";
import { SoftwareInfoSheet } from "@/components/layout/software-info";
import { APP_META } from "@/lib/app-meta";
import { ROLE_LABELS_TH, canUseMonitorMode, isAdminRole, isMonitorAccount, type ExternalSubmissionStats, type UserRole } from "@/types/api";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const ADMIN_INNER_BLUR = [0.4, 0.8, 1.5, 2.5, 4, 7, 11];

const ROLE_RANK: Record<UserRole, number> = {
  student: 1,
  photographer: 2,
  admin: 3,
  super_admin: 4,
};

const NAV_ITEMS: {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  minRole: UserRole;
}[] = [
  { href: "/admin", label: "ภาพรวมระบบ", shortLabel: "ภาพรวม", icon: LayoutDashboard, minRole: "photographer" },
  { href: "/admin/health", label: "สุขภาพระบบ & สถิติ", shortLabel: "สุขภาพ", icon: Activity, minRole: "super_admin" },
  { href: "/admin/upload", label: "อัปโหลดรูป", shortLabel: "อัปโหลด", icon: UploadCloud, minRole: "photographer" },
  { href: "/admin/submissions", label: "ลิงก์รับรูป & ตรวจรับ", shortLabel: "รับรูปนอก", icon: Link2, minRole: "admin" },
  { href: "/admin/events", label: "อีเวนต์และอัลบั้ม", shortLabel: "อีเวนต์", icon: Calendar, minRole: "photographer" },
  { href: "/admin/photos", label: "จัดการรูปภาพ", shortLabel: "รูปภาพ", icon: Images, minRole: "photographer" },
  { href: "/admin/ai", label: "AI บริบท & หมวดหมู่ภาพ", shortLabel: "AI บริบท", icon: Sparkles, minRole: "admin" },
  { href: "/admin/ai-stats", label: "สถิติ & คำค้นหา AI", shortLabel: "สถิติ AI", icon: BarChart3, minRole: "admin" },
  { href: "/admin/rewards", label: "รางวัล & สถิติความสำเร็จ", shortLabel: "รางวัล", icon: Trophy, minRole: "admin" },
  { href: "/admin/takedowns", label: "คำร้องขอลบรูป", shortLabel: "PDPA", icon: Flag, minRole: "admin" },
  { href: "/admin/reports", label: "รายงานปัญหา", shortLabel: "รายงาน", icon: Bug, minRole: "admin" },
  { href: "/admin/announcements", label: "ประกาศข่าวสาร", shortLabel: "ประกาศ", icon: Megaphone, minRole: "admin" },
  { href: "/admin/users", label: "สิทธิ์ผู้ใช้และช่างภาพ", shortLabel: "สิทธิ์ผู้ใช้", icon: Users, minRole: "admin" },
  { href: "/admin/jobs", label: "คิว Worker", shortLabel: "Worker", icon: Cpu, minRole: "super_admin" },
  { href: "/admin/audit", label: "Audit Logs", shortLabel: "Audit", icon: FileClock, minRole: "super_admin" },
  { href: "/admin/guide", label: "คู่มือและสิทธิ์", shortLabel: "คู่มือ", icon: BookOpen, minRole: "photographer" },
  { href: "/admin/opensource", label: "Open-Source & ไลเซนส์", shortLabel: "Open-Source", icon: Code2, minRole: "photographer" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, config, loading, loginWithGoogle, logout, refreshUser } = useAuth();
  const { pushToast } = useToast();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [drawerSettled, setDrawerSettled] = useState(false);
  const [badges, setBadges] = useState<{
    pending_submissions: number;
    open_takedowns: number;
    open_reports: number;
    failed_jobs: number;
    queued_jobs: number;
    ai_pending: number;
  }>({
    pending_submissions: 0,
    open_takedowns: 0,
    open_reports: 0,
    failed_jobs: 0,
    queued_jobs: 0,
    ai_pending: 0,
  });
  const [togglingMonitor, setTogglingMonitor] = useState(false);
  const drawerDragControls = useDragControls();
  const canToggleMonitor = canUseMonitorMode(user);
  const monitorOnly = isMonitorAccount(user);

  const handleToggleMonitorMode = async () => {
    if (!canToggleMonitor || togglingMonitor) return;
    const next = !monitorOnly;
    setTogglingMonitor(true);
    try {
      await apiFetch("/api/v1/admin/telemetry/monitor-mode", {
        method: "PATCH",
        body: JSON.stringify({ enabled: next }),
      });
      await refreshUser();
      pushToast({
        title: next
          ? "เปิดโหมดมอนิเตอร์ประหยัดฐานข้อมูลแล้ว (0 DB)"
          : "ปิดโหมดมอนิเตอร์แล้ว กลับสู่หน้าแอดมินปกติ",
        tone: "success",
      });
    } catch {
      pushToast({ title: "ไม่สามารถสลับโหมดมอนิเตอร์ได้", tone: "error" });
    } finally {
      setTogglingMonitor(false);
    }
  };

  useEffect(() => {
    if (!user || !isAdminRole(user.role) || monitorOnly) return;
    let active = true;
    const loadBadges = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      apiFetch<{
        pending_submissions: number;
        open_takedowns: number;
        open_reports: number;
        failed_jobs: number;
        queued_jobs: number;
        ai_pending: number;
      }>("/api/v1/admin/sidebar/badges")
        .then((res) => {
          if (active && res.data) setBadges(res.data);
        })
        .catch(() => {});
    };
    loadBadges();
    const timer = window.setInterval(loadBadges, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, pathname, monitorOnly]);

  const getBadgeForHref = (href: string): { count: number; tone: "red" | "amber" } | null => {
    if (monitorOnly) return null;
    if (href === "/admin/submissions" && badges.pending_submissions > 0) {
      return { count: badges.pending_submissions, tone: "red" };
    }
    if (href === "/admin/takedowns" && badges.open_takedowns > 0) {
      return { count: badges.open_takedowns, tone: "red" };
    }
    if (href === "/admin/reports" && badges.open_reports > 0) {
      return { count: badges.open_reports, tone: "red" };
    }
    if (href === "/admin/jobs") {
      if (badges.failed_jobs > 0) return { count: badges.failed_jobs, tone: "red" };
      if (badges.queued_jobs > 0) return { count: badges.queued_jobs, tone: "amber" };
    }
    if (href === "/admin/ai" && badges.ai_pending > 0) {
      return { count: badges.ai_pending, tone: "amber" };
    }
    return null;
  };

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const err = new URLSearchParams(window.location.search).get("auth_error");
    if (!err) return;
    const msg =
      err === "ADMIN_ACCESS_DENIED"
        ? "บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้านสภานักเรียน กรุณาใช้อีเมลที่ลงทะเบียนไว้กับสภาฝ่าย IT"
        : "ไม่สามารถเข้าสู่ระบบหลังบ้านได้ กรุณาลองใหม่อีกครั้ง";
    pushToast({ title: "ไม่อนุญาตให้เข้าถึงระบบหลังบ้าน", description: msg, tone: "error" });
  }, [pushToast]);

  const publicHref = config?.gallery_public_host
    ? `https://${config.gallery_public_host}`
    : "/";

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-transparent">
        <div className="skeleton-shimmer h-16 w-64 rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-transparent p-4">
        <div className="w-full max-w-sm rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-7 text-center">
          <img
            src="/logo-96.webp"
            alt="สภานักเรียนโรงเรียนของคุณ (Your School)"
            width={64}
            height={64}
            className="mx-auto h-16 w-16 rounded-full object-cover ring-1 ring-[var(--hairline)]"
          />
          <h1 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            พอร์ทัลหลังบ้านสภานักเรียน
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            สำหรับช่างภาพและคณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School)
          </p>
          <button
            type="button"
            onClick={() => loginWithGoogle("/admin")}
            className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <LogIn className="h-4 w-4" />
            เข้าสู่ระบบด้วย Google
          </button>
        </div>
      </div>
    );
  }

  if (user.role === "student") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-transparent p-4">
        <div className="w-full max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-7 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--accent-rose)]" />
          <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
            ไม่มีสิทธิ์เข้าถึงส่วนหลังบ้าน
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            บัญชี {user.email} มีสิทธิ์ระดับนักเรียน กรุณาติดต่อสภาฝ่าย IT เพื่อขอเปิดสิทธิ์ช่างภาพหรือกรรมการสภา
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <a
              href={publicHref}
              className="rounded-full bg-[var(--accent-purple)] px-4 py-2 text-xs font-semibold text-white"
            >
              กลับหน้าแกลเลอรี่
            </a>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full bg-[var(--surface-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              สลับบัญชี
            </button>
          </div>
        </div>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) => ROLE_RANK[user.role] >= ROLE_RANK[item.minRole]
  );
  const currentNav = visibleNav.find((n) => n.href === pathname) ?? visibleNav[0];
  const mobileQuickItems = visibleNav.filter((item) =>
    ["/admin", "/admin/upload", "/admin/photos"].includes(item.href)
  );

  const handleDrawerDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 85 || info.velocity.y > 400) {
      setMobileDrawerOpen(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-transparent pt-[3px] lg:h-dvh lg:flex-row lg:overflow-hidden">
      {/* Desktop Fixed Independent Sidebar (NEVER scrolls or stretches with main content) */}
      <aside className="relative z-40 hidden w-64 shrink-0 flex-col border-r border-[var(--hairline)] bg-[var(--surface)] p-4 lg:flex lg:h-full">
        <div className="flex shrink-0 items-center justify-between gap-2 px-2 py-2">
          <Link
            href="/admin"
            aria-label="กลับหน้าแรกหลังบ้าน"
            className="flex min-w-0 items-center gap-2.5 rounded-xl transition-opacity hover:opacity-85 active:scale-[0.98]"
          >
            <img src="/logo-96.webp" alt="โลโก้สภา" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                SC Admin Portal
              </p>
              <p className="truncate text-[11px] font-medium text-[var(--accent-purple)]">
                {monitorOnly ? "โหมดมอนิเตอร์ (0 DB)" : ROLE_LABELS_TH[user.role]}
              </p>
            </div>
          </Link>
          <NotificationBell mode="admin" align="left" buttonClassName="h-8 w-8 md:h-8 md:w-8" />
        </div>

        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto pr-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const badge = getBadgeForHref(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {badge && (
                  <span
                    className={cn(
                      "tabular-nums inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                      active
                        ? "bg-white/25 text-white"
                        : badge.tone === "red"
                          ? "bg-rose-500 text-white shadow-sm shadow-rose-500/40"
                          : "bg-amber-500/20 text-amber-400"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        badge.tone === "red" ? "bg-white animate-pulse" : "bg-amber-400"
                      )}
                    />
                    {badge.count > 99 ? "99+" : badge.count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-3 shrink-0 space-y-2 border-t border-[var(--hairline)] pt-3">
          {canToggleMonitor && (
            <button
              type="button"
              disabled={togglingMonitor}
              onClick={() => void handleToggleMonitorMode()}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60",
                monitorOnly
                  ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/35 hover:bg-emerald-500/20"
                  : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              )}
            >
              <span className="flex items-center gap-1.5">
                <Monitor className="h-3.5 w-3.5" />
                <span>โหมดมอนิเตอร์ (0 DB)</span>
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-bold",
                  monitorOnly ? "bg-emerald-500 text-white" : "bg-[var(--surface)] text-[var(--text-muted)]"
                )}
              >
                {togglingMonitor ? "..." : monitorOnly ? "เปิดอยู่" : "ปิด"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="flex w-full items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>{APP_META.developer}</span>
            </span>
            <span className="tabular-nums font-semibold text-[var(--accent-purple)]">
              {APP_META.version}
            </span>
          </button>
          <a
            href={publicHref}
            className="flex items-center justify-between rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span>เปิดหน้าแกลเลอรี่</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <div className="flex items-center justify-between px-1">
            <span className="max-w-[140px] truncate text-[11px] text-[var(--text-secondary)]">
              {user.email}
            </span>
            <div className="flex items-center gap-1">
              <ThemeToggleButton className="h-8 w-8 bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="ออกจากระบบ"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--accent-rose)]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Minimal Floating Top Pill Header (NO horizontal scrolling bar!) */}
      <header className="sticky top-[3px] z-40 shrink-0 px-2.5 pt-2 lg:hidden">
        <div className="liquid-glass flex h-12 items-center justify-between gap-2 rounded-full px-3">
          <Link
            href="/admin"
            aria-label="กลับหน้าแรกหลังบ้าน"
            className="flex min-w-0 items-center gap-2 rounded-full transition-opacity active:scale-[0.97]"
          >
            <img src="/logo-96.webp" alt="โลโก้สภา" width={28} height={28} className="h-7 w-7 shrink-0 rounded-full object-cover" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold leading-tight text-[var(--text-primary)]">
                {currentNav?.label ?? "SC Admin"}
              </p>
              <p className="truncate text-[10px] font-medium leading-tight text-[var(--accent-purple)]">
                {monitorOnly ? "โหมดมอนิเตอร์ (0 DB)" : ROLE_LABELS_TH[user.role]}
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <NotificationBell mode="admin" align="right" buttonClassName="h-9 w-9 md:h-9 md:w-9" />
            <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="เปิดเมนูหลังบ้านทั้งหมด"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3.5 text-[11px] font-semibold text-white transition-transform active:scale-95"
            >
              <Menu className="h-3.5 w-3.5" />
              <span>เมนู</span>
            </button>
          </div>
        </div>
      </header>

      {/* Independent Scrollable Main Content Container with Strictly Scoped Inner ProgressiveBlur */}
      <div className="relative flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
        {/* Top Scoped Progressive Blur strictly inside main content pane */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 hidden h-8 lg:block"
        >
          <ProgressiveBlur position="top" height="100%" blurLevels={ADMIN_INNER_BLUR} />
        </div>

        <main className="relative flex-1 p-4 pb-28 md:p-6 lg:h-full lg:overflow-y-auto lg:p-8 lg:pb-24">
          {(() => {
            const matchedNav = NAV_ITEMS.find(
              (item) =>
                item.href !== "/admin" &&
                (pathname === item.href || pathname.startsWith(item.href + "/"))
            );
            const requiredRank = matchedNav ? ROLE_RANK[matchedNav.minRole] : 0;
            const userRank = ROLE_RANK[user.role] ?? 0;
            if (requiredRank > userRank) {
              return (
                <div className="mx-auto mt-12 max-w-md rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
                    <ShieldAlert className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                    ไม่มีสิทธิ์เข้าถึงหน้านี้
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    หน้านี้จำกัดเฉพาะผู้ดูแลระบบที่มีระดับสิทธิ์สูงกว่าบัญชีปัจจุบันของคุณ
                  </p>
                  <Link
                    href="/admin"
                    className="mt-5 inline-flex h-9 items-center rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                  >
                    กลับหน้าภาพรวมระบบ
                  </Link>
                </div>
              );
            }
            return children;
          })()}
        </main>

        {/* Bottom Scoped Progressive Blur strictly inside main content pane */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 hidden h-10 lg:block"
        >
          <ProgressiveBlur position="bottom" height="100%" blurLevels={ADMIN_INNER_BLUR} />
        </div>
      </div>

      {/* Mobile Bottom Floating Liquid Glass Thumb Dock */}
      <nav
        aria-label="แถบควบคุมด่วนสำหรับผู้ดูแลระบบบนมือถือ"
        className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="liquid-glass-strong pointer-events-auto flex items-center gap-1 rounded-full p-1">
          {mobileQuickItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-all active:scale-95",
                  active
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-[11px] font-semibold text-[var(--text-primary)] transition-transform active:scale-95"
          >
            <Menu className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
            <span>ทั้งหมด</span>
          </button>
        </div>
      </nav>

      {/* Mobile / Tablet iOS-Style Bottom Drawer with Blurred Backdrop */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-[75] flex items-end justify-center lg:hidden">
            {/* Blurred Backdrop */}
            <motion.div
              key="admin-drawer-backdrop"
              exit={{ opacity: 0, transition: { duration: 0.16 } }}
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
              className="sc-modal-backdrop fixed inset-0"
            />

            {/* Bottom Sheet Drawer Panel (entire frame tracks finger smoothly) */}
            <motion.div
              key="admin-drawer-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="เมนูระบบหลังบ้านสภานักเรียน"
              drag="y"
              dragControls={drawerDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.9 }}
              dragMomentum={false}
              onDragEnd={handleDrawerDragEnd}
              onAnimationStart={() => setDrawerSettled(false)}
              onAnimationComplete={() => setDrawerSettled(true)}
              transformTemplate={(_, generated) =>
                !generated || generated === "none"
                  ? drawerSettled
                    ? "translate3d(0, 0, 0)"
                    : "translate3d(0, 0, 0.01px)"
                  : generated
              }
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{
                y: "100%",
                transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
              }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-glass-strong relative z-10 flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-[28px] pb-[env(safe-area-inset-bottom)]"
            >
              {/* Drag-down handle + Header (pulls whole drawer down smoothly) */}
              <div
                onPointerDown={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target?.closest("button, a")) return;
                  drawerDragControls.start(e);
                }}
                className="shrink-0 touch-none select-none"
              >
                <div className="flex cursor-grab justify-center pt-3 pb-1.5 active:cursor-grabbing">
                  <div className="h-1.5 w-11 rounded-full bg-[var(--text-muted)]/45" />
                </div>

                {/* Drawer Header */}
                <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src="/logo-96.webp"
                      alt="โลโก้สภา"
                      width={36}
                      height={36}
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[var(--hairline)]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {user.display_name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--accent-purple)]">
                        {ROLE_LABELS_TH[user.role]} • {user.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="ปิดลิ้นชักเมนู"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 2-Column Tactile Menu Grid */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="grid grid-cols-2 gap-2.5">
                  {visibleNav.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    const badge = getBadgeForHref(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileDrawerOpen(false)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-xs font-medium transition-transform active:scale-[0.97]",
                          active
                            ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white"
                            : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)]"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {badge && (
                          <span
                            className={cn(
                              "tabular-nums shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                              active
                                ? "bg-white/25 text-white"
                                : badge.tone === "red"
                                  ? "bg-rose-500 text-white"
                                  : "bg-amber-500/20 text-amber-400"
                            )}
                          >
                            {badge.count > 99 ? "99+" : badge.count}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>

                {/* Drawer Utility Actions */}
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--hairline)] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setAboutOpen(true);
                    }}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <Info className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                    <span>ซอฟต์แวร์ {APP_META.version}</span>
                  </button>

                  <a
                    href={publicHref}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>หน้าแกลเลอรี่</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void logout();
                    }}
                    className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-4 text-xs font-semibold text-[var(--accent-rose)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <SoftwareInfoSheet open={aboutOpen} onClose={() => setAboutOpen(false)} mode="admin" />
    </div>
  );
}
