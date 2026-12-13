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
import { getLastGalleryURL, isValidGalleryURL } from "@/lib/gallery-session-cache";

interface BackToGalleryLinkProps {
  className?: string;
  "aria-label"?: string;
  children: React.ReactNode;
}

export function BackToGalleryLink({
  className,
  "aria-label": ariaLabel,
  children,
}: BackToGalleryLinkProps) {
  const [href, setHref] = useState("/");

  useEffect(() => {
    const last = getLastGalleryURL();
    setHref(isValidGalleryURL(last) ? last : "/");
  }, []);

  return (
    <Link href={href} aria-label={ariaLabel} className={className}>
      {children}
    </Link>
  );
}
