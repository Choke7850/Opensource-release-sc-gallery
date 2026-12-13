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
import { AlertTriangle } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useAuth } from "@/hooks/use-auth";
import type { AuditLog } from "@/types/api";

export default function AdminAuditPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    apiFetch<AuditLog[]>("/api/v1/admin/audit-logs?limit=150")
      .then((res) => setLogs(res.data ?? []))
      .catch(() => {});
  }, [isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-8 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-[var(--accent-rose)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          เฉพาะแอดมินระดับสูง (Super Admin) เท่านั้น
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          เมนูบันทึกประวัติระบบ (Audit Logs) สงวนสิทธิ์ไว้สำหรับผู้ดูแลระบบระดับสูงเท่านั้น
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          ประวัติการทำงานระบบ (Audit Logs)
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          บันทึกการอัปโหลด ซ่อนรูป อนุมัติคำร้อง PDPA และปรับสิทธิ์ผู้ใช้แบบตรวจสอบย้อนหลังได้
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--hairline)] text-[11px] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">เวลา</th>
              <th className="px-4 py-3">ผู้ดำเนินการ</th>
              <th className="px-4 py-3">การกระทำ</th>
              <th className="px-4 py-3">เป้าหมาย</th>
              <th className="px-4 py-3">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[var(--text-muted)]">
                  {formatThaiDateTime(l.created_at)}
                </td>
                <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                  {l.actor_email || "-"}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-purple)]">
                    {l.action}
                  </span>
                </td>
                <td className="tabular-nums px-4 py-3 text-[var(--text-secondary)]">
                  {l.target_type}:{l.target_id.slice(0, 12)}
                </td>
                <td className="tabular-nums px-4 py-3 text-[var(--text-muted)]">
                  {l.ip_address || "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
