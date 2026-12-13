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
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import type { EventSummary } from "@/types/api";

export function useEventDropAlerts(
  onUpdateAlertCount?: (eventId: string, nextCount: number) => void
) {
  const { user, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) {
      setSubscribedIds(new Set());
      return;
    }
    let cancelled = false;
    apiFetch<{ event_ids: string[] }>("/api/v1/me/event-alerts")
      .then((res) => {
        if (!cancelled) {
          setSubscribedIds(new Set(res.data?.event_ids ?? []));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  const isSubscribed = useCallback(
    (eventId: string) => subscribedIds.has(eventId),
    [subscribedIds]
  );

  const isBusy = useCallback((eventId: string) => busyIds.has(eventId), [busyIds]);

  const toggleAlert = useCallback(
    async (ev: EventSummary) => {
      if (!user) {
        pushToast({
          title: "เข้าสู่ระบบเพื่อรับการแจ้งเตือนเมื่อลงรูป",
          description: "ใช้อีเมลโรงเรียน (@school.example.edu) เพื่อรับแจ้งเตือนทั้งในเว็บและอีเมลทันทีที่ช่างภาพอัปโหลด",
          tone: "info",
          actionLabel: "เข้าสู่ระบบ",
          onAction: () => loginWithGoogle(),
        });
        return;
      }
      if (busyIds.has(ev.id)) return;
      setBusyIds((prev) => new Set(prev).add(ev.id));
      try {
        const res = await apiFetch<{ subscribed: boolean; alert_count: number }>(
          `/api/v1/events/${ev.id}/drop-alert`,
          { method: "POST" }
        );
        const nowSub = Boolean(res.data?.subscribed);
        const nextCount = Number(res.data?.alert_count ?? 0);
        setSubscribedIds((prev) => {
          const next = new Set(prev);
          if (nowSub) next.add(ev.id);
          else next.delete(ev.id);
          return next;
        });
        onUpdateAlertCount?.(ev.id, nextCount);
        pushToast({
          title: nowSub
            ? `ตั้งแจ้งเตือนงาน "${ev.title}" แล้ว`
            : `ยกเลิกแจ้งเตือนงาน "${ev.title}" แล้ว`,
          description: nowSub
            ? "เมื่อช่างภาพอัปโหลดภาพใหม่เข้างานนี้ ระบบจะแจ้งเตือนทั้งในกระดิ่งและอีเมลคุณทันที"
            : undefined,
          tone: nowSub ? "success" : "info",
        });
      } catch {
        pushToast({
          title: "ไม่สามารถตั้งค่าแจ้งเตือนได้ในขณะนี้",
          tone: "error",
        });
      } finally {
        setBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(ev.id);
          return next;
        });
      }
    },
    [user, busyIds, loginWithGoogle, onUpdateAlertCount, pushToast]
  );

  return { isSubscribed, isBusy, toggleAlert };
}
