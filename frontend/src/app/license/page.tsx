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
import { ArrowLeft } from "lucide-react";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { OpenSourceLicenseContent } from "@/components/layout/opensource-showcase";

export default function LicenseAndOpenSourcePage() {
  return (
    <div className="min-h-dvh bg-transparent pb-24">
      <header className="sticky top-[3px] z-40 mx-auto max-w-4xl px-3 pt-2.5 md:px-4">
        <div className="liquid-glass flex h-12 items-center justify-between rounded-full px-3.5 md:h-14 md:px-4">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] md:h-9 md:w-9"
              aria-label="กลับหน้าแกลเลอรี่"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
              Open-Source & สัญญาอนุญาต (License)
            </span>
          </div>
          <ThemeToggleButton className="h-8 w-8 bg-[var(--surface-subtle)] text-[var(--text-primary)] md:h-9 md:w-9" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-6 md:pt-8">
        <OpenSourceLicenseContent isAdmin={false} />
      </main>
    </div>
  );
}
