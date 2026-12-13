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
import { CheckCircle2, XCircle, ShieldAlert, ExternalLink } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import type { TakedownReport } from "@/types/api";

export default function AdminTakedownsPage() {
  const { config } = useAuth();
  const { pushToast } = useToast();
  const [reports, setReports] = useState<TakedownReport[]>([]);
  const [selected, setSelected] = useState<TakedownReport | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");
  const highlightHandledRef = useRef(false);

  const load = (forcedHighlightId?: string) => {
    apiFetch<TakedownReport[]>(
      `/api/v1/admin/takedowns${statusFilter ? `?status=${statusFilter}` : ""}`
    )
      .then((res) => {
        const list = res.data ?? [];
        setReports(list);
        if (forcedHighlightId) {
          const hit = list.find((r) => r.id === forcedHighlightId);
          if (hit) {
            highlightHandledRef.current = true;
            setSelected(hit);
            return;
          }
          // If deep-linked report was already resolved, switch to all statuses so admin sees it immediately
          if (statusFilter !== "") {
            setStatusFilter("");
            return;
          }
          highlightHandledRef.current = true;
        }
        setSelected((prev) => list.find((r) => r.id === prev?.id) ?? list[0] ?? null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    let highlightId = "";
    if (typeof window !== "undefined" && !highlightHandledRef.current) {
      highlightId = new URLSearchParams(window.location.search).get("highlight") || "";
    }
    load(highlightId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleDecision = async (action: "approve" | "reject") => {
    if (!selected) return;
    const res = await apiFetch<{ cache_purged?: boolean }>(
      `/api/v1/admin/takedowns/${selected.id}/${action}`,
      {
        method: "POST",
        body: JSON.stringify({ review_note: reviewNote.trim() }),
      }
    );
    setReviewNote("");
    pushToast({
      title:
        action === "approve"
          ? `อนุมัติซ่อนรูป #${selected.photo_short_code} เรียบร้อย${res.data?.cache_purged ? " + ล้าง Cloudflare Cache แล้ว" : ""}`
          : "ปฏิเสธคำร้องเรียบร้อย",
      tone: "success",
    });
    load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            คิวตรวจสอบคำร้องขอลบรูป (PDPA Moderation)
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            อนุมัติเพื่อซ่อนรูป ย้ายออกจาก Public SSD เข้า Quarantine และสั่ง Cloudflare Cache Purge ทันที
          </p>
        </div>
        <div className="flex gap-1.5">
          {[
            { v: "open", l: "รอตรวจสอบ" },
            { v: "approved", l: "อนุมัติแล้ว" },
            { v: "rejected", l: "ปฏิเสธแล้ว" },
            { v: "", l: "ทั้งหมด" },
          ].map((tab) => (
            <button
              key={tab.v}
              type="button"
              onClick={() => setStatusFilter(tab.v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                statusFilter === tab.v
                  ? "bg-[var(--accent-purple)] text-white"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]"
              }`}
            >
              {tab.l}
            </button>
          ))}
        </div>
      </div>

      {/* Split View 2 Columns on PC/iPad, stacked on Mobile */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <div className="space-y-2 md:col-span-5">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              ไม่มีคำร้องในสถานะนี้
            </div>
          ) : (
            reports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelected(rep)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  selected?.id === rep.id
                    ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
                    : "border-[var(--hairline)] bg-[var(--surface)]"
                }`}
              >
                {rep.photo_thumb_url ? (
                  <img
                    src={rep.photo_thumb_url}
                    alt={rep.photo_short_code}
                    className="h-14 w-16 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)]">
                    <ShieldAlert className="h-5 w-5 text-[var(--text-muted)]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                      #{rep.photo_short_code}
                    </span>
                    <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {rep.reason_category}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {rep.reporter_email}
                  </p>
                  <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
                    {formatThaiDateTime(rep.created_at)}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="md:col-span-7">
          {selected ? (
            <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
              {selected.photo_thumb_url && (
                <img
                  src={selected.photo_thumb_url}
                  alt={selected.photo_short_code}
                  className="max-h-72 w-full rounded-xl bg-black object-contain"
                />
              )}
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                    #{selected.photo_short_code} — {selected.event_title} ({selected.album_title})
                  </p>
                  <a
                    href={
                      config?.gallery_public_host
                        ? `https://${config.gallery_public_host}/p/${selected.photo_short_code}`
                        : `/p/${selected.photo_short_code}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--accent-purple)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
                  >
                    <span>เปิดดูรูปต้นทาง</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="text-[var(--text-secondary)]">ผู้แจ้ง: {selected.reporter_email}</p>
                <p className="text-[var(--text-secondary)]">หมวดเหตุผล: {selected.reason_category}</p>
                {selected.reason_detail && (
                  <p className="rounded-xl bg-[var(--surface-subtle)] p-3 text-[var(--text-primary)]">
                    {selected.reason_detail}
                  </p>
                )}
              </div>

              {selected.status === "open" && (
                <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
                  <textarea
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="หมายเหตุการพิจารณา (จะแสดงให้ผู้แจ้งเห็นและบันทึกลง Audit Log)..."
                    className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDecision("approve")}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-rose)] px-4 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      อนุมัติซ่อนรูป + ล้าง Cache
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision("reject")}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <XCircle className="h-4 w-4" />
                      ปฏิเสธคำร้อง
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-12 text-center text-xs text-[var(--text-muted)]">
              เลือกรายการทางซ้ายเพื่อตรวจสอบรายละเอียด
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
