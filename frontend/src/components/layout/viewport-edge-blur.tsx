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
import { usePathname } from "next/navigation";
import { ProgressiveBlur } from "@/components/ui/progressive-blur";

/**
 * Visible yet refined optical ProgressiveBlur along the top and bottom viewport edges
 * for public gallery pages. Admin pages use their own strictly inner-scoped blur so
 * the fixed admin sidebar and header are never blurred.
 *
 * IMPORTANT (Mobile Chrome / Safari): Top and bottom overlays MUST be independent
 * `fixed top-0` and `fixed bottom-0` elements (NEVER children of a single `fixed inset-0`
 * container), otherwise the bottom blur detaches and floats upward when the mobile
 * dynamic URL bar collapses/expands during scrolling.
 */
const EDGE_BLUR_LEVELS = [0.5, 1, 2, 4, 8, 14, 20, 26];

export function ViewportEdgeBlur() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || pathname.startsWith("/submit")) {
    return null;
  }

  return (
    <>
      {/* Top Progressive Blur — anchored directly to viewport top */}
      <div
        aria-hidden="true"
        style={{ transform: "translate3d(0, 0, 0)" }}
        className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(74px+env(safe-area-inset-top))] overflow-hidden"
      >
        <ProgressiveBlur
          position="top"
          height="100%"
          blurLevels={EDGE_BLUR_LEVELS}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--canvas) 44%, transparent) 0%, transparent 100%)",
          }}
        />
      </div>

      {/* Bottom Progressive Blur — anchored directly to viewport bottom (below z-40 floating pills) */}
      <div
        aria-hidden="true"
        style={{ transform: "translate3d(0, 0, 0)" }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(72px+env(safe-area-inset-bottom))] overflow-hidden"
      >
        <ProgressiveBlur
          position="bottom"
          height="100%"
          blurLevels={EDGE_BLUR_LEVELS}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to top, color-mix(in srgb, var(--canvas) 48%, transparent) 0%, transparent 100%)",
          }}
        />
      </div>
    </>
  );
}
