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
import {
  Bell,
  BellOff,
  CheckCircle2,
  LogIn,
  Mail,
  Music,
  RotateCcw,
  ScanFace,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Type,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { playLikeSound, playNotificationSound, playRewardFanfare, playSaveSound } from "@/lib/sound-engine";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import {
  DEFAULT_UI_PREFS,
  getBrowserNotificationPermission,
  loadUiPreferences,
  openAiFaceModal,
  saveUiPreferences,
  sendNativeBrowserNotification,
  type AiDockPosition,
  type BrowserNotifPermissionState,
  type ControlSize,
  type UiPreferences,
} from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

interface UiSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

interface UserNotificationPreferences {
  email_enabled: boolean;
  email_uploads: boolean;
  email_announcements: boolean;
  email_account: boolean;
  browser_enabled: boolean;
}

const DEFAULT_EMAIL_PREFS: UserNotificationPreferences = {
  email_enabled: true,
  email_uploads: true,
  email_announcements: true,
  email_account: true,
  browser_enabled: true,
};

const POSITION_OPTIONS: { id: AiDockPosition; label: string }[] = [
  { id: "bottom-right", label: "มุมล่างขวา" },
  { id: "bottom-left", label: "มุมล่างซ้าย" },
  { id: "top-right", label: "มุมบนขวา" },
];

const SIZE_OPTIONS: { id: ControlSize; label: string }[] = [
  { id: "sm", label: "เล็ก" },
  { id: "md", label: "กลาง (ปกติ)" },
  { id: "lg", label: "ใหญ่" },
];

function SwitchButton({
  checked,
  disabled,
  onClick,
  ariaLabel,
}: {
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-[var(--accent-purple)]" : "bg-[var(--hairline)]"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}

export function UiSettingsModal({ open, onClose }: UiSettingsModalProps) {
  const { user, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<"display" | "notifications">("display");
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFS);
  const [permState, setPermState] = useState<BrowserNotifPermissionState>("default");
  const [showPermConfirm, setShowPermConfirm] = useState(false);
  const [requestingPerm, setRequestingPerm] = useState(false);

  const [emailPrefs, setEmailPrefs] = useState<UserNotificationPreferences>(DEFAULT_EMAIL_PREFS);
  const [loadingEmailPrefs, setLoadingEmailPrefs] = useState(false);
  const [savingEmailPrefs, setSavingEmailPrefs] = useState(false);

  const loadServerPrefs = useCallback(async () => {
    if (!user) return;
    setLoadingEmailPrefs(true);
    try {
      const res = await apiFetch<UserNotificationPreferences>("/api/v1/me/notification-preferences");
      if (res.data) {
        setEmailPrefs(res.data);
      }
    } catch {
      // keep defaults silently on transient failure
    } finally {
      setLoadingEmailPrefs(false);
    }
  }, [user]);

  useEffect(() => {
    if (open) {
      setPrefs(loadUiPreferences());
      setPermState(getBrowserNotificationPermission());
      setShowPermConfirm(false);
      void loadServerPrefs();
    }
  }, [open, loadServerPrefs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<UiPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveUiPreferences(next);
  };

  const persistServerPrefs = async (patch: Partial<UserNotificationPreferences>, toastTitle?: string) => {
    if (!user) return;
    const optimistic = { ...emailPrefs, ...patch };
    setEmailPrefs(optimistic);
    setSavingEmailPrefs(true);
    try {
      const res = await apiFetch<UserNotificationPreferences>("/api/v1/me/notification-preferences", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (res.data) setEmailPrefs(res.data);
      if (toastTitle) {
        pushToast({ title: toastTitle, tone: "success" });
      }
    } catch (err) {
      setEmailPrefs(emailPrefs);
      const msg = err instanceof ApiError ? err.message : "บันทึกการตั้งค่าแจ้งเตือนไม่สำเร็จ";
      pushToast({ title: "บันทึกไม่สำเร็จ", description: msg, tone: "error" });
    } finally {
      setSavingEmailPrefs(false);
    }
  };

  const handleToggleBrowserNotif = () => {
    const currentPerm = getBrowserNotificationPermission();
    setPermState(currentPerm);

    if (prefs.browserNotifications) {
      update({ browserNotifications: false });
      setShowPermConfirm(false);
      if (user) void persistServerPrefs({ browser_enabled: false });
      pushToast({ title: "ปิดการแจ้งเตือนผ่านเบราว์เซอร์แล้ว", tone: "info" });
      return;
    }

    if (currentPerm === "unsupported") {
      pushToast({
        title: "เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน",
        description: "กรุณาเปิดผ่าน Chrome, Edge หรือ Safari เวอร์ชันล่าสุด",
        tone: "warning",
      });
      return;
    }

    if (currentPerm === "denied") {
      pushToast({
        title: "เบราว์เซอร์ถูกปิดกั้นสิทธิ์แจ้งเตือน",
        description: "กรุณากดไอคอนรูปแม่กุญแจข้างแถบ URL แล้วเปลี่ยน 'การแจ้งเตือน' เป็น 'อนุญาต'",
        tone: "warning",
      });
      return;
    }

    if (currentPerm === "granted") {
      update({ browserNotifications: true });
      if (user) void persistServerPrefs({ browser_enabled: true });
      pushToast({ title: "เปิดรับการแจ้งเตือนผ่านเบราว์เซอร์แล้ว", tone: "success" });
      return;
    }

    // Permission is "default": ask the user explicitly before calling Notification.requestPermission()
    setShowPermConfirm(true);
  };

  const handleRequestBrowserPermission = async () => {
    if (requestingPerm || typeof Notification === "undefined") return;
    setRequestingPerm(true);
    try {
      const result = await Notification.requestPermission();
      setPermState(result);
      setShowPermConfirm(false);
      if (result === "granted") {
        update({ browserNotifications: true });
        if (user) void persistServerPrefs({ browser_enabled: true });
        pushToast({
          title: "เปิดใช้งานการแจ้งเตือนผ่านเบราว์เซอร์แล้ว",
          description: "คุณจะได้รับแจ้งเตือนทันทีเมื่อมีภาพกิจกรรมใหม่หรือประกาศจากสภา",
          tone: "success",
        });
        sendNativeBrowserNotification(
          "เปิดรับการแจ้งเตือนสำเร็จ",
          "ระบบจะแจ้งเตือนคุณเมื่อมีภาพกิจกรรมใหม่หรือประกาศสำคัญจากสภานักเรียน"
        );
      } else {
        update({ browserNotifications: false });
        pushToast({
          title: "ยังไม่ได้รับอนุญาตการแจ้งเตือน",
          description:
            result === "denied"
              ? "คุณปฏิเสธสิทธิ์ในเบราว์เซอร์ สามารถเปิดใหม่ได้จากการตั้งค่าเว็บไซต์ข้างแถบ URL"
              : "คุณสามารถกดเปิดเพื่อขออนุญาตใหม่ได้ทุกเมื่อ",
          tone: "warning",
        });
      }
    } finally {
      setRequestingPerm(false);
    }
  };

  const browserEffectiveOn = prefs.browserNotifications && permState === "granted";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">การตั้งค่า</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                จัดการการแสดงผล ปุ่มลอย และการแจ้งเตือนของคุณ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="border-b border-[var(--hairline)] bg-[var(--surface-subtle)]/40 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--surface-subtle)] p-1 ring-1 ring-[var(--hairline)]">
            <button
              type="button"
              onClick={() => setActiveTab("display")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
                activeTab === "display"
                  ? "bg-[var(--accent-purple)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>การแสดงผล &amp; ปุ่มลอย</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("notifications")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
                activeTab === "notifications"
                  ? "bg-[var(--accent-purple)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>การแจ้งเตือน</span>
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 text-xs">
          {activeTab === "display" ? (
            <div className="space-y-5">
              {/* Show / Hide Floating AI Button */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--text-primary)]">แสดงปุ่มลอย AI หารูปตัวเอง</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    หากซ่อนไว้ ยังสามารถเปิด AI ได้จากเมนูโปรไฟล์หรือคลิกขวาบน PC
                  </p>
                </div>
                <SwitchButton
                  checked={prefs.showAiDock}
                  onClick={() => update({ showAiDock: !prefs.showAiDock })}
                  ariaLabel="แสดงปุ่มลอย AI หารูปตัวเอง"
                />
              </div>

              {/* Floating AI Position */}
              <div
                className={cn(
                  "space-y-2 transition-opacity",
                  !prefs.showAiDock && "pointer-events-none opacity-45"
                )}
              >
                <p className="font-semibold text-[var(--text-primary)]">ตำแหน่งปุ่มลอย AI</p>
                <div className="grid grid-cols-3 gap-2">
                  {POSITION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ aiDockPosition: opt.id })}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                        prefs.aiDockPosition === opt.id
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Floating AI Button Size */}
              <div
                className={cn(
                  "space-y-2 transition-opacity",
                  !prefs.showAiDock && "pointer-events-none opacity-45"
                )}
              >
                <p className="font-semibold text-[var(--text-primary)]">ขนาดปุ่มลอย AI</p>
                <div className="grid grid-cols-3 gap-2">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ aiDockSize: opt.id })}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                        prefs.aiDockSize === opt.id
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Global Font Size */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Type className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>ขนาดตัวอักษรทั้งเว็บไซต์</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ fontScale: opt.id })}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                        prefs.fontScale === opt.id
                          ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                          : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sound Effects & Reward Music Settings */}
              <div className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {prefs.soundEffects ? (
                      <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                    ) : (
                      <VolumeX className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">
                        เสียงเอฟเฟกต์ปุ่มกด (หัวใจ / บันทึก / แตะปุ่ม)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        เสียงป๊อกแป๊กและก๊อกแก๊กเมื่อกดถูกใจ บันทึกรายการโปรด หรือใช้งานปุ่มในแอป
                      </p>
                    </div>
                  </div>
                  <SwitchButton
                    checked={prefs.soundEffects}
                    onClick={() => {
                      const next = !prefs.soundEffects;
                      update({ soundEffects: next });
                      if (next) playLikeSound(true);
                    }}
                    ariaLabel="เปิดหรือปิดเสียงเอฟเฟกต์ปุ่มกด"
                  />
                </div>

                {prefs.soundEffects && (
                  <>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--text-secondary)]">ระดับเสียงเอฟเฟกต์</span>
                        <span className="tabular-nums font-bold text-[var(--text-primary)]">
                          {prefs.soundVolume}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={prefs.soundVolume}
                        onChange={(e) => update({ soundVolume: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-[var(--accent-purple)]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[var(--hairline)] pt-2.5">
                      <div className="flex items-center gap-2">
                        <Music className="h-3.5 w-3.5 text-amber-400" />
                        <span className="text-[11px] font-medium text-[var(--text-primary)]">
                          ดนตรีเอฟเฟกต์ฉลองเมื่อปลดล็อกรางวัล
                        </span>
                      </div>
                      <SwitchButton
                        checked={prefs.rewardMusic}
                        onClick={() => {
                          const next = !prefs.rewardMusic;
                          update({ rewardMusic: next });
                          if (next) playRewardFanfare(true);
                        }}
                        ariaLabel="เปิดหรือปิดดนตรีฉลองรางวัล"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => playLikeSound(true)}
                        className="rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        💗 ทดสอบเสียงหัวใจ
                      </button>
                      <button
                        type="button"
                        onClick={() => playSaveSound(true)}
                        className="rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        🔖 ทดสอบเสียงบันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => playNotificationSound(false, true)}
                        className="rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        🔔 ทดสอบเสียงแจ้งเตือน
                      </button>
                      <button
                        type="button"
                        onClick={() => playRewardFanfare(true)}
                        className="rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        🏆 ทดสอบดนตรีรางวัล
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Quick Open AI + Reset */}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const resetPrefs = {
                      ...DEFAULT_UI_PREFS,
                      browserNotifications: prefs.browserNotifications,
                    };
                    setPrefs(resetPrefs);
                    saveUiPreferences(resetPrefs);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>คืนค่าเริ่มต้น</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openAiFaceModal();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  <span>เปิด AI หารูปตัวเอง</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Browser Notifications */}
              <div className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bell className="h-4 w-4 text-[var(--accent-purple)]" />
                      <p className="font-semibold text-[var(--text-primary)]">
                        แจ้งเตือนผ่านเบราว์เซอร์
                      </p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          permState === "granted"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : permState === "denied"
                              ? "bg-rose-500/15 text-rose-500"
                              : "bg-[var(--surface)] text-[var(--text-muted)]"
                        )}
                      >
                        {permState === "granted"
                          ? "อนุญาตแล้ว"
                          : permState === "denied"
                            ? "ถูกบล็อก"
                            : permState === "unsupported"
                              ? "ไม่รองรับ"
                              : "ยังไม่ได้ขอสิทธิ์"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      เด้งแจ้งเตือนบนหน้าจออุปกรณ์ทันทีเมื่อมีภาพกิจกรรมใหม่ ประกาศสภา หรืออัปเดตสถานะคำร้อง
                    </p>
                  </div>
                  <SwitchButton
                    checked={browserEffectiveOn}
                    disabled={permState === "unsupported"}
                    onClick={handleToggleBrowserNotif}
                    ariaLabel="เปิดรับการแจ้งเตือนผ่านเบราว์เซอร์"
                  />
                </div>

                {/* Explicit Permission Request Prompt before calling Notification.requestPermission() */}
                {showPermConfirm && permState === "default" && (
                  <div className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-3.5">
                    <p className="font-semibold text-[var(--text-primary)]">
                      ขออนุญาตสิทธิ์การแจ้งเตือนจากเบราว์เซอร์
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      ระบบจำเป็นต้องขอสิทธิ์การแจ้งเตือน (Notifications) จากเบราว์เซอร์ของคุณก่อนเปิดใช้งาน กดปุ่มด้านล่างแล้วเลือก &ldquo;อนุญาต (Allow)&rdquo; ที่หน้าต่างของเบราว์เซอร์
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPermConfirm(false)}
                        className="h-8 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        ไว้ทีหลัง
                      </button>
                      <button
                        type="button"
                        disabled={requestingPerm}
                        onClick={() => void handleRequestBrowserPermission()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{requestingPerm ? "กำลังขอสิทธิ์..." : "อนุญาตการแจ้งเตือน"}</span>
                      </button>
                    </div>
                  </div>
                )}

                {permState === "denied" && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-[11px] text-rose-400">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      เบราว์เซอร์ของคุณปิดกั้นการแจ้งเตือนอยู่ กรุณากดไอคอนรูปแม่กุญแจข้างแถบ URL แล้วเปลี่ยนสิทธิ์ &ldquo;การแจ้งเตือน&rdquo; เป็น &ldquo;อนุญาต&rdquo; จากนั้นรีเฟรชหน้าเว็บ
                    </span>
                  </div>
                )}

                {browserEffectiveOn && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const ok = sendNativeBrowserNotification(
                          "ทดสอบการแจ้งเตือน — SC SC Gallery",
                          "การแจ้งเตือนผ่านเบราว์เซอร์พร้อมใช้งานแล้ว"
                        );
                        if (!ok) {
                          pushToast({ title: "ไม่สามารถส่งแจ้งเตือนทดสอบได้", tone: "warning" });
                        }
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      <Bell className="h-3 w-3 text-[var(--accent-purple)]" />
                      <span>ทดสอบแจ้งเตือนเบราว์เซอร์</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Email Notifications (Logged-in Users Only) */}
              <div className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-sky-500" />
                      <p className="font-semibold text-[var(--text-primary)]">
                        แจ้งเตือนผ่านอีเมล
                      </p>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {user
                        ? `ส่งสรุปภาพกิจกรรมใหม่และประกาศไปยัง ${user.email}`
                        : "สำหรับสมาชิกที่เข้าสู่ระบบแล้วเท่านั้น เพื่อส่งแจ้งเตือนตรงเข้าอีเมลของคุณ"}
                    </p>
                  </div>
                  {user && (
                    <SwitchButton
                      checked={emailPrefs.email_enabled}
                      disabled={loadingEmailPrefs || savingEmailPrefs}
                      onClick={() =>
                        void persistServerPrefs(
                          { email_enabled: !emailPrefs.email_enabled },
                          !emailPrefs.email_enabled
                            ? "เปิดรับการแจ้งเตือนทางอีเมลแล้ว"
                            : "ปิดการแจ้งเตือนทางอีเมลแล้ว"
                        )
                      }
                      ariaLabel="เปิดรับการแจ้งเตือนผ่านอีเมล"
                    />
                  )}
                </div>

                {!user ? (
                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5">
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <BellOff className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <span>กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียนเพื่อเปิดรับการแจ้งเตือนทางอีเมล</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        loginWithGoogle(window.location.pathname + window.location.search);
                      }}
                      className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>เข้าสู่ระบบด้วย Google</span>
                    </button>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "space-y-2 border-t border-[var(--hairline)] pt-3 transition-opacity",
                      !emailPrefs.email_enabled && "pointer-events-none opacity-45"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)]">
                          ภาพกิจกรรมและอีเวนต์ใหม่ลงคลัง
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          รับสรุปอัปเดตเมื่อช่างภาพลงภาพชุดใหม่ในกิจกรรม
                        </p>
                      </div>
                      <SwitchButton
                        checked={emailPrefs.email_uploads}
                        disabled={savingEmailPrefs}
                        onClick={() =>
                          void persistServerPrefs({ email_uploads: !emailPrefs.email_uploads })
                        }
                        ariaLabel="แจ้งเตือนภาพกิจกรรมใหม่ทางอีเมล"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)]">
                          ประกาศข่าวสารจากสภานักเรียน
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          รับแจ้งเตือนเมื่อสภานักเรียนเผยแพร่ประกาศใหม่
                        </p>
                      </div>
                      <SwitchButton
                        checked={emailPrefs.email_announcements}
                        disabled={savingEmailPrefs}
                        onClick={() =>
                          void persistServerPrefs({
                            email_announcements: !emailPrefs.email_announcements,
                          })
                        }
                        ariaLabel="แจ้งเตือนประกาศสภาทางอีเมล"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)]">
                          ความปลอดภัยบัญชีและสถานะคำร้องของฉัน
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          แจ้งเตือนผลการพิจารณาคำร้อง PDPA และรายงานปัญหา
                        </p>
                      </div>
                      <SwitchButton
                        checked={emailPrefs.email_account}
                        disabled={savingEmailPrefs}
                        onClick={() =>
                          void persistServerPrefs({ email_account: !emailPrefs.email_account })
                        }
                        ariaLabel="แจ้งเตือนความปลอดภัยบัญชีทางอีเมล"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
