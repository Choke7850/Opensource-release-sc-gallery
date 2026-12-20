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
import { RotateCw, RefreshCw, AlertTriangle } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import type { ImageJob, JobCounts } from "@/types/api";

export default function AdminJobsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const { pushToast } = useToast();
  const [counts, setCounts] = useState<JobCounts>({ queued: 0, processing: 0, done: 0, failed: 0 });
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [statusFilter, setStatusFilter] = useState("");

  const load = () => {
    if (!isSuperAdmin) return;
    apiFetch<{ counts: JobCounts; jobs: ImageJob[] }>(
      `/api/v1/admin/jobs${statusFilter ? `?status=${statusFilter}` : ""}`
    )
      .then((res) => {
        setCounts(res.data.counts);
        setJobs(res.data.jobs ?? []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
    if (!isSuperAdmin) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        load();
      }
    }, 2000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-[var(--accent-rose)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          เฉพาะแอดมินระดับสูง (Super Admin) เท่านั้น
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          เมนูคิวประมวลผล Worker สงวนสิทธิ์ไว้สำหรับผู้ดูแลระบบระดับสูงเท่านั้น
        </p>
      </div>
    );
  }

  const retryOne = async (id: number) => {
    await apiFetch(`/api/v1/admin/jobs/${id}/retry`, { method: "POST" });
    pushToast({ title: `นำงาน #${id} กลับเข้าคิว Worker แล้ว`, tone: "success" });
    load();
  };

  const retryAll = async () => {
    const res = await apiFetch<{ requeued_count: number }>("/api/v1/admin/jobs/retry-all-failed", {
      method: "POST",
    });
    pushToast({
      title: `นำงานที่ล้มเหลว ${res.data.requeued_count} รายการกลับเข้าคิวแล้ว`,
      tone: "success",
    });
    load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            มอนิเตอร์คิว Worker (`libvips` Queue)
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            ตรวจสอบสถานะงานประมวลผล WebP และสั่ง Retry งานที่ล้มเหลว
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </button>
          {counts.failed > 0 && (
            <button
              type="button"
              onClick={() => void retryAll()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Retry งานพังทั้งหมด ({counts.failed})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: "queued", l: "รอคิว", v: counts.queued },
          { k: "processing", l: "กำลังประมวลผล", v: counts.processing },
          { k: "done", l: "เสร็จสิ้น", v: counts.done },
          { k: "failed", l: "ล้มเหลว", v: counts.failed },
        ].map((c) => (
          <button
            key={c.k}
            type="button"
            onClick={() => setStatusFilter(statusFilter === c.k ? "" : c.k)}
            className={`rounded-2xl border p-4 text-left ${
              statusFilter === c.k
                ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
                : "border-[var(--hairline)] bg-[var(--surface)]"
            }`}
          >
            <p className="text-xs text-[var(--text-secondary)]">{c.l}</p>
            <p className="tabular-nums mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              {c.v}
            </p>
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--hairline)] text-[11px] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Job / รหัสรูป</th>
              <th className="px-4 py-3">สถานะ</th>
              <th className="px-4 py-3">รอบลอง</th>
              <th className="px-4 py-3">ข้อผิดพลาด</th>
              <th className="px-4 py-3">เวลา</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {jobs.map((j) => (
              <tr key={j.id}>
                <td className="tabular-nums px-4 py-3 font-medium text-[var(--text-primary)]">
                  #{j.id} • {j.short_code}
                </td>
                <td className="px-4 py-3">{j.status}</td>
                <td className="tabular-nums px-4 py-3">
                  {j.attempts}/{j.max_attempts}
                </td>
                <td className="max-w-xs truncate px-4 py-3 text-[var(--accent-rose)]">
                  {j.last_error || "-"}
                </td>
                <td className="tabular-nums px-4 py-3 text-[var(--text-muted)]">
                  {formatThaiDateTime(j.created_at)}
                </td>
                <td className="px-4 py-3 text-right">
                  {j.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => void retryOne(j.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple)] px-3 py-1 text-[11px] font-medium text-white"
                    >
                      <RotateCw className="h-3 w-3" />
                      Retry
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
