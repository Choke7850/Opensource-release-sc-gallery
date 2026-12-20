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
import Link from "next/link";
import { BarChart3, Layers } from "lucide-react";
import { AIUsageAnalyticsPanel } from "@/components/admin/ai-usage-analytics";

export default function AdminAIStatsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)] md:text-xl">
            <BarChart3 className="h-5 w-5 text-[var(--accent-purple)]" />
            <span>สถิติการค้นหา &amp; พฤติกรรมการใช้งาน AI (Face &amp; Vision)</span>
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            เจาะลึกทุกการกระทำของการใช้งาน AI ทั้งการค้นหาใบหน้า การค้นหาภาษาธรรมชาติ การกรองหมวดหมู่ คำค้นหายอดนิยม 20+ อันดับ ระดับชั้น และอุปกรณ์
          </p>
        </div>

        <Link
          href="/admin/ai"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle)]"
        >
          <Layers className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
          <span>ไปหน้าจัดหมวดหมู่ &amp; บริบทภาพ AI</span>
        </Link>
      </div>

      <AIUsageAnalyticsPanel />
    </div>
  );
}
