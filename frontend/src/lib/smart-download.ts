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
import { readCSRFCookie } from "@/lib/api-client";

export const AUTO_LIKE_EVENT = "scphoto:photos-auto-liked";

export function notifyPhotosAutoLiked(photoIds: string[]): void {
  if (typeof window === "undefined") return;
  const clean = photoIds.map((id) => id.trim()).filter(Boolean);
  if (clean.length === 0) return;
  window.dispatchEvent(
    new CustomEvent<{ photoIds: string[] }>(AUTO_LIKE_EVENT, {
      detail: { photoIds: clean },
    })
  );
}

export type DownloadDiagnosticCode =
  | "OFFLINE"
  | "USER_CANCELLED"
  | "RATE_LIMITED"
  | "DOWNLOAD_SERVER_ERROR"
  | "DOWNLOAD_NOT_FOUND"
  | "DOWNLOAD_TIMEOUT"
  | "DOWNLOAD_CORRUPT"
  | "ZIP_SERVER_ERROR"
  | "ZIP_TIMEOUT";

export interface DownloadDiagnosticResult {
  ok: boolean;
  filename?: string;
  code?: DownloadDiagnosticCode;
  httpStatus?: number;
  userTitle?: string;
  userDescription?: string;
  /** True ONLY for genuine server/file/corrupt/timeout faults that admins should investigate. */
  reportableToAdmin?: boolean;
  technicalDetail?: string;
}

function parseFilenameFromHeader(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = /filename="?([^";\n]+)"?/i.exec(disposition);
  return match?.[1]?.trim() || null;
}

function triggerBrowserSave(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Send a verified, non-spam download error report to the Admin Notification Center.
 */
export async function reportDownloadErrorToAdmin(payload: {
  error_code: DownloadDiagnosticCode;
  http_status?: number;
  photo_id?: string;
  photo_short_code?: string;
  download_kind: "single" | "zip";
  detail?: string;
}): Promise<boolean> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const csrf = readCSRFCookie();
    if (csrf) headers["X-CSRF-Token"] = csrf;
    const res = await fetch("/api/v1/diagnostics/download-error", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({
        error_code: payload.error_code,
        http_status: payload.http_status ?? 0,
        photo_id: payload.photo_id ?? "",
        photo_short_code: payload.photo_short_code ?? "",
        download_kind: payload.download_kind,
        detail: payload.detail ?? "",
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Smart single-photo download with client-side fault classification:
 * - Never alerts admins for offline device, user cancel, or 429 rate-limit.
 * - Flags 404 (missing file), 5xx, timeout, or 0-byte/HTML corrupt response as reportable.
 */
export async function smartDownloadSinglePhoto(params: {
  downloadUrl: string;
  photoId: string;
  shortCode: string;
  timeoutMs?: number;
}): Promise<DownloadDiagnosticResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      code: "OFFLINE",
      userTitle: "อุปกรณ์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
      userDescription: "กรุณาตรวจสอบสัญญาณ Wi-Fi หรืออินเทอร์เน็ตมือถือ แล้วลองดาวน์โหลดอีกครั้ง",
      reportableToAdmin: false,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort("timeout"), params.timeoutMs ?? 45000);

  try {
    const res = await fetch(params.downloadUrl, {
      method: "GET",
      credentials: "include",
      signal: controller.signal,
    });

    if (!res.ok) {
      let serverMsg = "";
      try {
        const json = await res.json();
        if (json?.error?.message) serverMsg = String(json.error.message);
      } catch {
        // ignore non-JSON
      }

      if (res.status === 429) {
        return {
          ok: false,
          code: "RATE_LIMITED",
          httpStatus: 429,
          userTitle: "คำขอดาวน์โหลดถี่เกินไป",
          userDescription: "กรุณารอสักครู่แล้วกดดาวน์โหลดใหม่อีกครั้ง",
          reportableToAdmin: false,
        };
      }
      if (res.status === 404 || res.status === 410) {
        return {
          ok: false,
          code: "DOWNLOAD_NOT_FOUND",
          httpStatus: res.status,
          userTitle: `ไม่พบไฟล์ต้นฉบับของ #${params.shortCode}`,
          userDescription: serverMsg || "ไฟล์ต้นฉบับอาจสูญหายหรือยังไม่พร้อมบนเซิร์ฟเวอร์ สามารถกดแจ้งแอดมินให้ตรวจสอบได้ทันที",
          reportableToAdmin: true,
          technicalDetail: `HTTP ${res.status} on ${params.downloadUrl}`,
        };
      }
      return {
        ok: false,
        code: "DOWNLOAD_SERVER_ERROR",
        httpStatus: res.status,
        userTitle: "เซิร์ฟเวอร์ไม่สามารถส่งไฟล์รูปได้",
        userDescription: serverMsg || `เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์ (HTTP ${res.status}) สามารถกดแจ้งแอดมินได้ทันที`,
        reportableToAdmin: true,
        technicalDetail: `HTTP ${res.status} ${serverMsg}`.trim(),
      };
    }

    const ct = (res.headers.get("Content-Type") || "").toLowerCase();
    const blob = await res.blob();
    if (blob.size === 0 || ct.includes("text/html") || ct.includes("application/json")) {
      return {
        ok: false,
        code: "DOWNLOAD_CORRUPT",
        httpStatus: res.status,
        userTitle: "ไฟล์ที่ได้รับไม่สมบูรณ์",
        userDescription: `เซิร์ฟเวอร์ส่งไฟล์ขนาด ${blob.size} bytes (${ct || "unknown"}) กรุณากดแจ้งแอดมินตรวจสอบ`,
        reportableToAdmin: true,
        technicalDetail: `size=${blob.size} content-type=${ct}`,
      };
    }

    const filename =
      parseFilenameFromHeader(res.headers.get("Content-Disposition")) ||
      `NONWIT-${params.shortCode}.jpg`;
    triggerBrowserSave(blob, filename);
    if (params.photoId) {
      notifyPhotosAutoLiked([params.photoId]);
    }
    return { ok: true, filename };
  } catch (err) {
    if (controller.signal.aborted && controller.signal.reason === "timeout") {
      return {
        ok: false,
        code: "DOWNLOAD_TIMEOUT",
        userTitle: "หมดเวลาการเชื่อมต่อขณะดาวน์โหลด",
        userDescription: "เซิร์ฟเวอร์ตอบสนองช้าผิดปกติ สามารถลองใหม่หรือกดแจ้งแอดมินให้ตรวจสอบได้",
        reportableToAdmin: true,
        technicalDetail: `timeout after ${params.timeoutMs ?? 45000}ms`,
      };
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, code: "USER_CANCELLED", reportableToAdmin: false };
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return {
        ok: false,
        code: "OFFLINE",
        userTitle: "การเชื่อมต่ออินเทอร์เน็ตขาดหาย",
        userDescription: "กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง",
        reportableToAdmin: false,
      };
    }
    return {
      ok: false,
      code: "DOWNLOAD_SERVER_ERROR",
      userTitle: "ดาวน์โหลดรูปภาพไม่สำเร็จ",
      userDescription: "ไม่สามารถรับไฟล์จากเซิร์ฟเวอร์ได้ กรุณาลองใหม่หรือแจ้งแอดมินตรวจสอบ",
      reportableToAdmin: true,
      technicalDetail: err instanceof Error ? err.message : "network fetch error",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Smart bulk ZIP download with the same fault classification.
 */
export async function smartDownloadBulkZIP(params: {
  photoIds: string[];
  fallbackFilename: string;
  timeoutMs?: number;
}): Promise<DownloadDiagnosticResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      code: "OFFLINE",
      userTitle: "อุปกรณ์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
      userDescription: "กรุณาตรวจสอบสัญญาณอินเทอร์เน็ตแล้วลองดาวน์โหลด ZIP อีกครั้ง",
      reportableToAdmin: false,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort("timeout"), params.timeoutMs ?? 120000);

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const csrf = readCSRFCookie();
    if (csrf) headers["X-CSRF-Token"] = csrf;

    const res = await fetch("/api/v1/downloads/zip", {
      method: "POST",
      headers,
      credentials: "include",
      signal: controller.signal,
      body: JSON.stringify({ photo_ids: params.photoIds }),
    });

    if (!res.ok) {
      let msg = "";
      try {
        const data = await res.json();
        if (data?.error?.message) msg = String(data.error.message);
      } catch {
        // ignore
      }
      if (res.status === 429) {
        return {
          ok: false,
          code: "RATE_LIMITED",
          httpStatus: 429,
          userTitle: "ดาวน์โหลด ZIP ถี่เกินไป",
          userDescription: msg || "กรุณารอสักครู่ก่อนสร้างไฟล์ ZIP ชุดถัดไป",
          reportableToAdmin: false,
        };
      }
      if (res.status === 400) {
        return {
          ok: false,
          code: "RATE_LIMITED",
          httpStatus: 400,
          userTitle: "ไม่สามารถสร้างไฟล์ ZIP ได้",
          userDescription: msg || "จำนวนรูปที่เลือกไม่ถูกต้อง",
          reportableToAdmin: false,
        };
      }
      return {
        ok: false,
        code: "ZIP_SERVER_ERROR",
        httpStatus: res.status,
        userTitle: "สร้างไฟล์ ZIP ไม่สำเร็จฝั่งเซิร์ฟเวอร์",
        userDescription: msg || `เกิดข้อผิดพลาด HTTP ${res.status} สามารถกดแจ้งแอดมินให้ตรวจสอบได้ทันที`,
        reportableToAdmin: true,
        technicalDetail: `HTTP ${res.status} count=${params.photoIds.length} ${msg}`.trim(),
      };
    }

    const blob = await res.blob();
    if (blob.size === 0) {
      return {
        ok: false,
        code: "DOWNLOAD_CORRUPT",
        httpStatus: res.status,
        userTitle: "ไฟล์ ZIP ที่ได้รับมีขนาด 0 byte",
        userDescription: "ไฟล์อาจไม่สมบูรณ์ กรุณากดแจ้งแอดมินตรวจสอบ",
        reportableToAdmin: true,
        technicalDetail: `empty zip for ${params.photoIds.length} photos`,
      };
    }

    const filename =
      parseFilenameFromHeader(res.headers.get("Content-Disposition")) ||
      params.fallbackFilename;
    triggerBrowserSave(blob, filename);
    notifyPhotosAutoLiked(params.photoIds);
    return { ok: true, filename };
  } catch (err) {
    if (controller.signal.aborted && controller.signal.reason === "timeout") {
      return {
        ok: false,
        code: "ZIP_TIMEOUT",
        userTitle: "หมดเวลาขณะสร้างไฟล์ ZIP",
        userDescription: "เซิร์ฟเวอร์ใช้เวลานานเกินไป สามารถลองลดจำนวนรูปหรือกดแจ้งแอดมินตรวจสอบได้",
        reportableToAdmin: true,
        technicalDetail: `zip timeout for ${params.photoIds.length} photos`,
      };
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return {
        ok: false,
        code: "OFFLINE",
        userTitle: "อินเทอร์เน็ตขาดหายระหว่างโหลด ZIP",
        userDescription: "กรุณาตรวจสอบสัญญาณแล้วลองใหม่",
        reportableToAdmin: false,
      };
    }
    return {
      ok: false,
      code: "ZIP_SERVER_ERROR",
      userTitle: "การเชื่อมต่อสะดุดระหว่างโหลด ZIP",
      userDescription: "ไม่สามารถรับไฟล์ ZIP จากเซิร์ฟเวอร์ได้ กรุณาลองใหม่หรือแจ้งแอดมิน",
      reportableToAdmin: true,
      technicalDetail: err instanceof Error ? err.message : "zip fetch error",
    };
  } finally {
    window.clearTimeout(timer);
  }
}
