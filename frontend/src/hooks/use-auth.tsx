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
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { setBrowserNotificationsEnabled } from "@/lib/ui-preferences";
import { setRewardsAuthState } from "@/lib/rewards-tracker";
import { isMonitorAccount, type PublicConfig, type User } from "@/types/api";

interface AuthContextValue {
  user: User | null;
  config: PublicConfig | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  loginWithGoogle: (returnTo?: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  config: null,
  loading: true,
  refreshUser: async () => {},
  loginWithGoogle: () => {},
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ authenticated: boolean; user: User | null }>(
        "/api/v1/auth/session"
      );
      setUser(res.data?.authenticated ? res.data.user : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
    apiFetch<PublicConfig>("/api/v1/config/public")
      .then((res) => setConfig(res.data))
      .catch(() => {});
  }, [refreshUser]);

  // Sync reward tracker auth state & auto-merge 15-day guest cookie into DB on login
  useEffect(() => {
    if (loading) return;
    setRewardsAuthState(Boolean(user));
  }, [user, loading]);

  // Auto-request browser notification permission immediately after login (default ON for logged-in users)
  useEffect(() => {
    if (!user || isMonitorAccount(user) || typeof window === "undefined") return;
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      setBrowserNotificationsEnabled(true);
      return;
    }
    if (Notification.permission !== "default") return;

    const promptKey = `scphoto_notif_prompted_${user.id}`;
    try {
      if (window.localStorage.getItem(promptKey) === "1") return;
    } catch {
      // ignore storage errors
    }

    let triggered = false;
    const askPermission = () => {
      if (triggered || Notification.permission !== "default") return;
      triggered = true;
      try {
        window.localStorage.setItem(promptKey, "1");
      } catch {
        // ignore
      }
      Notification.requestPermission()
        .then((res) => {
          const granted = res === "granted";
          setBrowserNotificationsEnabled(granted);
          if (granted) {
            void apiFetch("/api/v1/me/notification-preferences", {
              method: "PATCH",
              body: JSON.stringify({ browser_enabled: true }),
            }).catch(() => {});
          }
        })
        .catch(() => {});
    };

    // Attempt immediately upon login, and also attach a one-time gesture fallback if browser requires user interaction
    const timer = window.setTimeout(askPermission, 900);
    const onFirstGesture = () => {
      askPermission();
      window.removeEventListener("pointerdown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onFirstGesture);
    };
  }, [user]);

  const loginWithGoogle = useCallback((returnTo?: string) => {
    const target =
      returnTo ??
      (typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/");
    window.location.href = `/api/v1/auth/google/login?return_to=${encodeURIComponent(target)}`;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, config, loading, refreshUser, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
