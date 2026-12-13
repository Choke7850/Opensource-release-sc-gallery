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
import { ArrowLeft, LogIn, Clock, CheckCircle2, XCircle } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import type { TakedownReport } from "@/types/api";

export default function MyReportsPage() {
  const { user, loading: authLoading, loginWithGoogle } = useAuth();
  const [items, setItems] = useState<TakedownReport[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiFetch<TakedownReport[]>("/api/v1/takedowns/mine")
      .then((res) => setItems(res.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="min-h-dvh bg-transparent pb-16">
      <header className="sticky top-[3px] z-40 mx-auto max-w-4xl px-4 pt-3">
        <div className="liquid-glass flex h-14 items-center justify-between rounded-full px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-sm font-semibold text-[var(--text-primary)]">
              ติดตามคำร้องขอลบรูปของฉัน (PDPA)
            </h1>
          </div>
          <ThemeToggleButton className="bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-8">
        {authLoading ? (
          <div className="skeleton-shimmer h-36 rounded-2xl" />
        ) : !user ? (
          <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.example.edu) เพื่อดูสถานะคำร้องของคุณ
            </p>
            <button
              type="button"
              onClick={() => loginWithGoogle("/my-reports")}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
            >
              <LogIn className="h-4 w-4" />
              เข้าสู่ระบบด้วย Google
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
            คุณยังไม่เคยส่งคำร้องขอลบรูปภาพ
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                      #{rep.photo_short_code}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {rep.event_title} • {rep.album_title}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold">
                    {rep.status === "open" ? (
                      <>
                        <Clock className="h-3.5 w-3.5 text-[var(--status-warning)]" />
                        <span>รอแอดมินตรวจสอบ</span>
                      </>
                    ) : rep.status === "approved" ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                        <span>ดำเนินการซ่อนรูปแล้ว</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                        <span>ปฏิเสธคำร้อง</span>
                      </>
                    )}
                  </span>
                </div>
                {rep.reason_detail && (
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">{rep.reason_detail}</p>
                )}
                {rep.review_note && (
                  <p className="mt-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]">
                    หมายเหตุแอดมิน: {rep.review_note}
                  </p>
                )}
                <p className="tabular-nums mt-2 text-[11px] text-[var(--text-muted)]">
                  ส่งคำร้องเมื่อ {formatThaiDateTime(rep.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
