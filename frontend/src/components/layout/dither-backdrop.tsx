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
import { Dither } from "@/components/ui/dither";

/**
 * Full-viewport Bayer-dithered square-dot backdrop using our solid school purple
 * theme token (`var(--accent-purple)`). Defers WebGL initialization until idle after
 * first paint so FCP/LCP/TBT stay razor fast, and falls back cleanly on software GPUs.
 */
export function DitherBackdrop() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setMounted(true);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(enable, { timeout: 1200 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(enable, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{ transform: "translate3d(0, 0, 0)" }}
      className="pointer-events-none fixed top-0 left-0 -z-10 h-[100lvh] min-h-screen w-full overflow-hidden opacity-45 dark:opacity-60"
    >
      {mounted && (
        <Dither
          pattern="horizon"
          colors="var(--accent-purple)"
          matrix={8}
          dotSize={3}
          intensity={0.5}
          speed={0.55}
          fps={20}
          interactive
        />
      )}
    </div>
  );
}
