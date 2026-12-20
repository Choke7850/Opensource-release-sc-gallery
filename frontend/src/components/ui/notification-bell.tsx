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
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  Flag,
  UploadCloud,
  Calendar,
  Megaphone,
  CheckCircle2,
  CheckCheck,
  ExternalLink,
  ArrowRight,
  MailCheck,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { sendNativeBrowserNotification } from "@/lib/ui-preferences";
import { playNotificationSound } from "@/lib/sound-engine";
import { isMonitorAccount, type AppNotification, type NotificationFeedResponse } from "@/types/api";
import { cn } from "@/lib/utils";

interface NotificationBellProps {
  mode: "public" | "admin";
  align?: "right" | "left";
  buttonClassName?: string;
}

const ANON_READ_STORAGE_KEY = "scphoto_anon_read_notifs_v1";
// Shared across all mounted NotificationBell instances (Desktop + Mobile) so each notification only toasts ONCE
const GLOBAL_TOASTED_NOTIF_IDS = new Set<string>();

function loadAnonReadSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(ANON_READ_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveAnonReadSet(set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    const arr = Array.from(set).slice(-120);
    window.localStorage.setItem(ANON_READ_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function iconForKind(kind: string) {
  switch (kind) {
    case "takedown_report":
      return Flag;
    case "takedown_resolved":
      return CheckCircle2;
    case "photos_uploaded":
    case "event_drop":
      return UploadCloud;
    case "event_created":
    case "album_created":
      return Calendar;
    case "announcement":
      return Megaphone;
    default:
      return Bell;
  }
}

function toneForSeverity(sev: AppNotification["severity"]): "info" | "success" | "warning" | "error" {
  if (sev === "urgent") return "error";
  if (sev === "warning") return "warning";
  if (sev === "success") return "success";
  return "info";
}

function badgeColorForSeverity(sev: AppNotification["severity"]): string {
  if (sev === "urgent") return "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]";
  if (sev === "warning") return "bg-[var(--status-warn)]/15 text-[var(--status-warn)]";
  if (sev === "success") return "bg-[var(--status-ok)]/15 text-[var(--status-ok)]";
  return "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]";
}

export function NotificationBell({
  mode,
  align = "right",
  buttonClassName,
}: NotificationBellProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [testingEmail, setTestingEmail] = useState(false);

  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const authBlockedRef = useRef(false);

  useEffect(() => {
    authBlockedRef.current = false;
  }, [user?.id, mode]);

  const feedEndpoint =
    mode === "admin" ? "/api/v1/admin/notifications?limit=30" : "/api/v1/notifications?limit=25";

  const navigateAction = useCallback(
    (url: string) => {
      const trimmed = (url || "").trim();
      if (!trimmed) return;
      setOpen(false);
      // Relative same-origin path (reject protocol-relative "//")
      if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
        router.push(trimmed);
        return;
      }
      // Strict HTTPS allowlist for external notification links
      try {
        const parsed = new URL(trimmed);
        const allowedHosts = new Set([
          "gallery.example.org",
          "admin.example.org",
          window.location.hostname,
        ]);
        if (parsed.protocol === "https:" && allowedHosts.has(parsed.hostname)) {
          window.open(parsed.toString(), "_blank", "noopener,noreferrer");
        }
      } catch {
        // Ignore malformed or unsafe URL schemes (e.g. javascript:, data:)
      }
    },
    [router]
  );

  const markSingleRead = useCallback(
    async (id: string) => {
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, is_read: true } : it)));
      setUnreadCount((c) => Math.max(0, c - 1));

      if (!user) {
        const anonSet = loadAnonReadSet();
        anonSet.add(id);
        saveAnonReadSet(anonSet);
        return;
      }
      const endpoint =
        mode === "admin"
          ? `/api/v1/admin/notifications/${id}/read`
          : `/api/v1/notifications/${id}/read`;
      try {
        await apiFetch(endpoint, { method: "POST" });
      } catch {
        // ignore transient errors
      }
    },
    [mode, user]
  );

  const fetchFeed = useCallback(async () => {
    if (mode === "admin" && (!user || authBlockedRef.current)) return;
    try {
      const res = await apiFetch<NotificationFeedResponse>(feedEndpoint);
      const rawList = res.data?.items ?? [];

      const anonRead = !user ? loadAnonReadSet() : null;
      const normalized = rawList.map((it) =>
        anonRead ? { ...it, is_read: anonRead.has(it.id) } : it
      );

      setItems(normalized);
      setUnreadCount(
        anonRead
          ? normalized.filter((it) => !it.is_read).length
          : (res.data?.unread_count ?? normalized.filter((it) => !it.is_read).length)
      );

      if (!initializedRef.current) {
        normalized.forEach((it) => seenIdsRef.current.add(it.id));
        initializedRef.current = true;
        return;
      }

      // Surface newly arrived notifications immediately via AnimatedList Toast with Quick Action!
      const fresh = normalized.filter((it) => !seenIdsRef.current.has(it.id));
      fresh.forEach((it) => seenIdsRef.current.add(it.id));

      for (const n of fresh.slice(0, 2)) {
        if (GLOBAL_TOASTED_NOTIF_IDS.has(n.id)) continue;
        GLOBAL_TOASTED_NOTIF_IDS.add(n.id);
        playNotificationSound(n.severity === "urgent");
        const actionUrl = n.primary_action_url || "";
        const actionLabel = n.primary_action_label || "";
        pushToast({
          title: n.title,
          description: n.message || undefined,
          tone: toneForSeverity(n.severity),
          durationMs: n.severity === "urgent" ? 10000 : 7500,
          actionLabel: actionLabel || undefined,
          onAction: actionUrl
            ? () => {
                void markSingleRead(n.id);
                navigateAction(actionUrl);
              }
            : undefined,
        });
        sendNativeBrowserNotification(n.title, n.message || undefined, n.id, actionUrl);
      }
    } catch (err) {
      // Stop background admin polling if session expired (401/403) to avoid noisy 401 bursts
      if (mode === "admin" && err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        authBlockedRef.current = true;
      }
    }
  }, [feedEndpoint, markSingleRead, mode, navigateAction, pushToast, user]);

  useEffect(() => {
    if (isMonitorAccount(user)) return;
    void fetchFeed();
    const pollMs = mode === "admin" ? 2000 : 10000;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchFeed();
      }
    }, pollMs);
    return () => window.clearInterval(interval);
  }, [fetchFeed, mode, user]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    if (isMonitorAccount(user)) {
      void fetchFeed();
    }
    const onDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
    setUnreadCount(0);

    if (!user) {
      const anonSet = loadAnonReadSet();
      items.forEach((it) => anonSet.add(it.id));
      saveAnonReadSet(anonSet);
      return;
    }
    const endpoint =
      mode === "admin" ? "/api/v1/admin/notifications/read-all" : "/api/v1/notifications/read-all";
    try {
      await apiFetch(endpoint, { method: "POST" });
    } catch {
      // ignore
    }
  };

  const handleTestEmail = async () => {
    if (testingEmail) return;
    setTestingEmail(true);
    try {
      const res = await apiFetch<{ sent: boolean; to: string }>(
        "/api/v1/admin/notifications/test-email",
        {
          method: "POST",
          body: JSON.stringify({ to: user?.email || "" }),
        }
      );
      pushToast({
        title: "ส่งอีเมลทดสอบเรียบร้อยแล้ว",
        description: `ส่งไปยัง ${res.data?.to ?? user?.email} ผ่านระบบ SMTP สำเร็จ`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "ส่งอีเมลทดสอบไม่สำเร็จ",
        description: err instanceof Error ? err.message : "กรุณาตรวจสอบการตั้งค่า SMTP",
        tone: "error",
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const hasUrgentUnread = items.some((it) => !it.is_read && it.severity === "urgent");

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void fetchFeed();
        }}
        aria-label="เปิดศูนย์การแจ้งเตือน"
        className={cn(
          "relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] md:h-10 md:w-10",
          open && "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]",
          buttonClassName
        )}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            className={cn(
              "tabular-nums absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ring-2 ring-[var(--bg-canvas)]",
              hasUrgentUnread ? "bg-[var(--accent-rose)]" : "bg-[var(--accent-purple)]"
            )}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="notif-popover"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={cn(
              "liquid-glass-strong fixed inset-x-3 top-16 z-[72] flex max-h-[76dvh] flex-col overflow-hidden rounded-2xl sm:absolute sm:inset-x-auto sm:top-12 sm:w-[410px] md:w-[440px]",
              align === "left" ? "sm:left-0 sm:origin-top-left" : "sm:right-0 sm:origin-top-right"
            )}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <Bell className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                <span className="truncate text-xs font-semibold text-[var(--text-primary)] md:whitespace-nowrap">
                  {mode === "admin" ? "ศูนย์แจ้งเตือนสภา & แอดมิน" : "การแจ้งเตือนอัปเดตคลังภาพ"}
                </span>
                {unreadCount > 0 && (
                  <span className="tabular-nums shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                    ใหม่ {unreadCount}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    title="ทำเครื่องหมายว่าอ่านทั้งหมด"
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <CheckCheck className="h-3 w-3 shrink-0" />
                    <span>อ่านทั้งหมด</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="ปิดหน้าต่างแจ้งเตือน"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Notification List */}
            <div className="flex-1 divide-y divide-[var(--hairline)] overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <Bell className="mx-auto h-7 w-7 text-[var(--text-muted)]/60" />
                  <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">
                    ยังไม่มีการแจ้งเตือนใหม่ในขณะนี้
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    เมื่อมีการอัปโหลดภาพใหม่ อัลบั้มใหม่ หรือคำร้อง ระบบจะแจ้งเตือนที่นี่ทันที
                  </p>
                </div>
              ) : (
                items.map((n) => {
                  const Icon = iconForKind(n.kind);
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        "flex gap-3 px-4 py-3 transition-colors",
                        !n.is_read ? "bg-[var(--accent-purple-soft)]/35" : "hover:bg-[var(--surface-subtle)]/60"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                          badgeColorForSeverity(n.severity)
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold leading-snug text-[var(--text-primary)]">
                            {n.title}
                          </p>
                          {!n.is_read && (
                            <span
                              aria-label="ยังไม่ได้อ่าน"
                              className={cn(
                                "mt-1 h-2 w-2 shrink-0 rounded-full",
                                n.severity === "urgent"
                                  ? "bg-[var(--accent-rose)]"
                                  : "bg-[var(--accent-purple)]"
                              )}
                            />
                          )}
                        </div>
                        {n.message && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {n.message}
                          </p>
                        )}
                        <p className="tabular-nums mt-1 text-[10px] text-[var(--text-muted)]">
                          {formatThaiDateTime(n.created_at)}
                          {n.actor_name ? ` • ${n.actor_name}` : ""}
                        </p>

                        {/* Quick Action Buttons */}
                        {(n.primary_action_url || n.secondary_action_url) && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {n.primary_action_url && (
                              <button
                                type="button"
                                onClick={() => {
                                  void markSingleRead(n.id);
                                  navigateAction(n.primary_action_url || "");
                                }}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition-transform active:scale-95",
                                  n.severity === "urgent"
                                    ? "bg-[var(--accent-rose)]"
                                    : "bg-[var(--accent-purple)]"
                                )}
                              >
                                <span>{n.primary_action_label || "เปิดดูทันที"}</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                            {mode === "admin" && n.secondary_action_url && (
                              <button
                                type="button"
                                onClick={() => {
                                  void markSingleRead(n.id);
                                  navigateAction(n.secondary_action_url || "");
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                              >
                                <span>{n.secondary_action_label || "จัดการ"}</span>
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer: Super Admin SMTP Test Action */}
            {mode === "admin" && user?.role === "super_admin" && (
              <div className="border-t border-[var(--hairline)] bg-[var(--surface)]/70 px-4 py-2.5">
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={() => void handleTestEmail()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-60"
                >
                  <MailCheck className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>
                    {testingEmail ? "กำลังส่งอีเมลทดสอบ..." : "ทดสอบส่งอีเมลแจ้งเตือน (SMTP)"}
                  </span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
