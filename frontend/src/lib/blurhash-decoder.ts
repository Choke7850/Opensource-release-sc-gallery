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

import { decode } from "blurhash";

const blurCache = new Map<string, string>();
const MAX_CACHE = 800;

export function decodeBlurHashToDataURL(hash: string, width = 24, height = 18): string {
  if (!hash || hash.length < 6 || typeof document === "undefined") return "";
  const key = `${hash}:${width}x${height}`;
  const cached = blurCache.get(key);
  if (cached) return cached;

  try {
    const pixels = decode(hash, width, height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const imageData = ctx.createImageData(width, height);
    imageData.data.set(pixels);
    ctx.putImageData(imageData, 0, 0);
    const dataURL = canvas.toDataURL("image/png");

    if (blurCache.size >= MAX_CACHE) {
      const firstKey = blurCache.keys().next().value;
      if (firstKey) blurCache.delete(firstKey);
    }
    blurCache.set(key, dataURL);
    return dataURL;
  } catch {
    return "";
  }
}
