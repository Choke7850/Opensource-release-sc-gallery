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
export type AiDockPosition = "bottom-right" | "bottom-left" | "top-right";
export type ControlSize = "sm" | "md" | "lg";

export interface UiPreferences {
  showAiDock: boolean;
  aiDockPosition: AiDockPosition;
  aiDockSize: ControlSize;
  fontScale: ControlSize;
  browserNotifications: boolean;
  soundEffects: boolean;
  soundVolume: number;
  rewardMusic: boolean;
}

export const DEFAULT_UI_PREFS: UiPreferences = {
  showAiDock: true,
  aiDockPosition: "bottom-right",
  aiDockSize: "md",
  fontScale: "md",
  browserNotifications: true,
  soundEffects: true,
  soundVolume: 65,
  rewardMusic: true,
};

const STORAGE_KEY = "scphoto_ui_preferences_v1";
export const UI_PREFS_EVENT = "scphoto-ui-prefs-changed";
export const OPEN_AI_FACE_EVENT = "scphoto-open-ai-face";
export const OPEN_UI_SETTINGS_EVENT = "scphoto-open-ui-settings";

export function loadUiPreferences(): UiPreferences {
  if (typeof window === "undefined") return DEFAULT_UI_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UI_PREFS;
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    return {
      showAiDock: typeof parsed.showAiDock === "boolean" ? parsed.showAiDock : DEFAULT_UI_PREFS.showAiDock,
      aiDockPosition:
        parsed.aiDockPosition === "bottom-left" ||
        parsed.aiDockPosition === "top-right" ||
        parsed.aiDockPosition === "bottom-right"
          ? parsed.aiDockPosition
          : DEFAULT_UI_PREFS.aiDockPosition,
      aiDockSize:
        parsed.aiDockSize === "sm" || parsed.aiDockSize === "md" || parsed.aiDockSize === "lg"
          ? parsed.aiDockSize
          : DEFAULT_UI_PREFS.aiDockSize,
      fontScale:
        parsed.fontScale === "sm" || parsed.fontScale === "md" || parsed.fontScale === "lg"
          ? parsed.fontScale
          : DEFAULT_UI_PREFS.fontScale,
      browserNotifications:
        typeof parsed.browserNotifications === "boolean"
          ? parsed.browserNotifications
          : DEFAULT_UI_PREFS.browserNotifications,
      soundEffects:
        typeof parsed.soundEffects === "boolean"
          ? parsed.soundEffects
          : DEFAULT_UI_PREFS.soundEffects,
      soundVolume:
        typeof parsed.soundVolume === "number" && Number.isFinite(parsed.soundVolume)
          ? Math.max(0, Math.min(100, Math.round(parsed.soundVolume)))
          : DEFAULT_UI_PREFS.soundVolume,
      rewardMusic:
        typeof parsed.rewardMusic === "boolean"
          ? parsed.rewardMusic
          : DEFAULT_UI_PREFS.rewardMusic,
    };
  } catch {
    return DEFAULT_UI_PREFS;
  }
}

export function applyFontScale(scale: ControlSize): void {
  if (typeof document === "undefined") return;
  const pct = scale === "sm" ? "92%" : scale === "lg" ? "110%" : "100%";
  document.documentElement.style.fontSize = pct;
}

export function saveUiPreferences(next: UiPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  applyFontScale(next.fontScale);
  window.dispatchEvent(new CustomEvent(UI_PREFS_EVENT, { detail: next }));
}

export function setBrowserNotificationsEnabled(enabled: boolean): void {
  const cur = loadUiPreferences();
  if (cur.browserNotifications === enabled) return;
  saveUiPreferences({ ...cur, browserNotifications: enabled });
}

export function openAiFaceModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_AI_FACE_EVENT));
  }
}

export function openUiSettingsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_UI_SETTINGS_EVENT));
  }
}

export type BrowserNotifPermissionState = "granted" | "denied" | "default" | "unsupported";

export function getBrowserNotificationPermission(): BrowserNotifPermissionState {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export function sendNativeBrowserNotification(
  title: string,
  body?: string,
  tag?: string,
  actionUrl?: string
): boolean {
  if (typeof window === "undefined" || typeof Notification === "undefined") return false;
  const prefs = loadUiPreferences();
  if (!prefs.browserNotifications || Notification.permission !== "granted") return false;
  try {
    const n = new Notification(title, {
      body: body || undefined,
      icon: "/logo-96.webp",
      tag: tag || undefined,
    });
    n.onclick = () => {
      window.focus();
      const target = (actionUrl || "").trim();
      if (target.startsWith("/") && !target.startsWith("//") && !target.includes("\\")) {
        window.location.href = target;
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
