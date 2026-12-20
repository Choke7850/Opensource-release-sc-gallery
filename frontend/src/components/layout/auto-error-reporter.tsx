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

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast-provider";
import { readCSRFCookie } from "@/lib/api-client";

const REDACT_QUERY_KEYS = new Set([
  "code",
  "state",
  "nonce",
  "token",
  "access_token",
  "id_token",
  "refresh_token",
  "tracking_token",
  "secret",
  "csrf",
  "key",
  "apikey",
  "api_key",
  "session",
  "session_id",
  "sid",
]);

function sanitizeUrlForTelemetry(raw: string): string {
  try {
    const u = new URL(raw, typeof window !== "undefined" ? window.location.origin : "https://gallery.example.org");
    u.hash = "";
    for (const k of Array.from(u.searchParams.keys())) {
      const lk = k.toLowerCase();
      if (
        REDACT_QUERY_KEYS.has(lk) ||
        lk.includes("token") ||
        lk.includes("secret") ||
        lk.includes("password") ||
        lk.includes("session") ||
        lk.includes("auth")
      ) {
        u.searchParams.set(k, "[REDACTED]");
      }
    }
    return u.toString().slice(0, 500);
  } catch {
    return typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  }
}

function redactSensitiveText(text: string): string {
  return text
    // Email addresses
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL]")
    // JWT tokens (header.payload.signature)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[JWT_REDACTED]")
    // Authorization / Bearer / Cookie / CSRF / Internal token headers
    .replace(/\b(Authorization|Cookie|Set-Cookie|X-CSRF-Token|X-Internal-AI-Token)\s*:\s*[^\r\n]+/gi, "$1: [REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    // Session cookies and secret query params
    .replace(/\b(scphoto_session|scphoto_csrf|session_id|jsessionid|phpsessid|sid|csrf_token)\s*=\s*[^;\s&#"']+/gi, "$1=[REDACTED]")
    .replace(/([?&](?:code|state|nonce|token|access_token|id_token|refresh_token|tracking_token|secret|csrf|key|apikey|api_key|session|session_id|password)=)[^&#\s]+/gi, "$1[REDACTED]")
    // Internal Docker / service hostnames & private IPv4 ranges
    .replace(/\bscphoto_[a-z0-9_-]+(?::\d+)?\b/gi, "[INTERNAL_HOST]")
    .replace(/\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|127\.0\.0\.1)(?::\d+)?\b/g, "[PRIVATE_IP]");
}

const SESSION_REPORTED_KEY = "scphoto_auto_reported_fps_v1";
const SESSION_SUMMARY_SENT_KEY = "scphoto_auto_summary_sent_v1";
const CHUNK_RELOAD_KEY = "scphoto_chunk_reload_at_v1";
const MAX_AUTO_REPORTS_PER_SESSION = 4;
const RETRY_DELAYS_MS = [1500, 3500];

function isChunkLoadError(message: string): boolean {
  const m = (message || "").toLowerCase();
  return (
    m.includes("chunkloaderror") ||
    m.includes("loading chunk") ||
    m.includes("loading css chunk") ||
    m.includes("failed to fetch dynamically imported module")
  );
}

function tryRecoverChunkError(): void {
  try {
    const now = Date.now();
    const prev = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
    if (!Number.isFinite(prev) || now - prev > 60_000) {
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      window.location.reload();
    }
  } catch {
    // ignore storage/reload restrictions
  }
}

interface ApiErrorEventDetail {
  path: string;
  status: number;
  code: string;
  message: string;
}

function isIgnorableNoise(message: string, source?: string): boolean {
  const m = (message || "").toLowerCase();
  const s = (source || "").toLowerCase();
  if (!m) return true;
  if (
    m.includes("resizeobserver loop") ||
    m.includes("script error") ||
    m.includes("aborterror") ||
    m.includes("cancelled") ||
    m.includes("canceled") ||
    m.includes("load failed") ||
    m.includes("networkerror when attempting to fetch") ||
    m.includes("failed to fetch")
  ) {
    return true;
  }
  if (
    s.startsWith("chrome-extension://") ||
    s.startsWith("moz-extension://") ||
    s.startsWith("safari-extension://")
  ) {
    return true;
  }
  return false;
}

function loadReportedSet(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(SESSION_REPORTED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === "string"));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveReportedSet(set: Set<string>) {
  try {
    window.sessionStorage.setItem(SESSION_REPORTED_KEY, JSON.stringify(Array.from(set).slice(-20)));
  } catch {
    // ignore storage errors
  }
}

function computeFingerprint(category: string, title: string, path: string): string {
  const norm = `${category}|${title.slice(0, 120)}|${path.split("?")[0]}`;
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${category}_${(h >>> 0).toString(16)}`;
}

/**
 * Global continuous error monitor:
 * Watches uncaught JS runtime errors, unhandled promise rejections, and backend 5xx API failures.
 * Automatically deduplicates, reports them to POST /api/v1/reports/auto, and notifies the user with a non-intrusive toast.
 */
export function AutoErrorReporter() {
  const { pushToast } = useToast();
  const inFlightRef = useRef<Set<string>>(new Set());
  const suppressedErrorsRef = useRef<string[]>([]);

  useEffect(() => {
    const postReportWithRetry = async (bodyObj: Record<string, string>): Promise<Response | null> => {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const csrf = readCSRFCookie();
      if (csrf) headers["X-CSRF-Token"] = csrf;
      const serialized = JSON.stringify(bodyObj);

      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          return null;
        }
        try {
          const res = await fetch("/api/v1/reports/auto", {
            method: "POST",
            credentials: "include",
            headers,
            body: serialized,
          });
          if (res.ok) return res;
          // Do not retry non-429 client errors (400/403/etc.)
          if (res.status >= 400 && res.status < 500 && res.status !== 429) {
            return res;
          }
        } catch {
          // Transient network failure — retry with bounded backoff
        }
        if (attempt < RETRY_DELAYS_MS.length) {
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        }
      }
      return null;
    };

    const sendAutoReport = async (payload: {
      category: "auto_runtime" | "auto_api";
      title: string;
      description: string;
      stack?: string;
    }) => {
      if (typeof window === "undefined") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const pageUrl = sanitizeUrlForTelemetry(window.location.href);
      const fp = computeFingerprint(payload.category, payload.title, window.location.pathname);
      const reported = loadReportedSet();
      if (reported.has(fp) || inFlightRef.current.has(fp)) return;

      // Once session cap is reached, aggregate additional distinct errors into a single summary digest
      // instead of silently dropping critical failures.
      if (reported.size >= MAX_AUTO_REPORTS_PER_SESSION) {
        const cleanSummaryLine = `[${payload.category}] ${redactSensitiveText(payload.title).slice(0, 120)}`;
        if (!suppressedErrorsRef.current.includes(cleanSummaryLine)) {
          suppressedErrorsRef.current.push(cleanSummaryLine);
        }
        try {
          const summarySent = window.sessionStorage.getItem(SESSION_SUMMARY_SENT_KEY) === "1";
          if (!summarySent && suppressedErrorsRef.current.length >= 2 && !inFlightRef.current.has("__summary__")) {
            inFlightRef.current.add("__summary__");
            const digest = suppressedErrorsRef.current.slice(0, 10).join("\n");
            const summaryRes = await postReportWithRetry({
              category: "auto_runtime",
              title: `สรุปข้อผิดพลาดเพิ่มเติมในเซสชัน (${suppressedErrorsRef.current.length}+ รายการ)`,
              description: `เกิดข้อผิดพลาดเพิ่มเติมหลังจากครบเพดานรายงานต่อเซสชัน (${MAX_AUTO_REPORTS_PER_SESSION} รายการ):\n${digest}`,
              page_url: pageUrl,
              error_fingerprint: `summary_${window.location.pathname}`,
              error_stack: "",
            });
            if (summaryRes && summaryRes.ok) {
              window.sessionStorage.setItem(SESSION_SUMMARY_SENT_KEY, "1");
            }
            inFlightRef.current.delete("__summary__");
          }
        } catch {
          inFlightRef.current.delete("__summary__");
        }
        return;
      }

      inFlightRef.current.add(fp);

      try {
        const res = await postReportWithRetry({
          category: payload.category,
          title: redactSensitiveText(payload.title).slice(0, 180),
          description: redactSensitiveText(payload.description).slice(0, 2800),
          page_url: pageUrl,
          error_fingerprint: fp,
          error_stack: redactSensitiveText(payload.stack || "").slice(0, 3800),
        });
        // Persist fingerprint in sessionStorage ONLY after the server confirms receipt (res.ok)
        if (res && res.ok) {
          const latestReported = loadReportedSet();
          latestReported.add(fp);
          saveReportedSet(latestReported);

          let ticket = "";
          try {
            const json = await res.json();
            ticket = json?.data?.ticket_code ? ` (${json.data.ticket_code})` : "";
          } catch {
            // ignore
          }
          pushToast({
            title: `ระบบตรวจพบข้อผิดพลาดอัตโนมัติ${ticket}`,
            description: "ระบบได้ส่งรายงานข้อผิดพลาดให้ทีมผู้ดูแลผู้ดูแลระบบ ตรวจสอบเรียบร้อยแล้ว",
            tone: "info",
          });
        }
      } catch {
        // Never recursively error if auto-report itself fails
      } finally {
        inFlightRef.current.delete(fp);
      }
    };

    const onWindowError = (event: ErrorEvent) => {
      const msg = event.message || event.error?.message || "";
      if (isChunkLoadError(msg)) {
        tryRecoverChunkError();
        return;
      }
      if (isIgnorableNoise(msg, event.filename)) return;
      const stack =
        event.error?.stack ||
        `${event.filename || "unknown"}:${event.lineno || 0}:${event.colno || 0}`;
      void sendAutoReport({
        category: "auto_runtime",
        title: `ข้อผิดพลาดหน้าเว็บ: ${msg.slice(0, 140)}`,
        description: `ตรวจพบข้อผิดพลาด JavaScript ขณะใช้งานหน้า ${window.location.pathname}\nข้อความ: ${msg}`,
        stack,
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        typeof reason === "string"
          ? reason
          : reason?.message || String(reason || "");
      if (isChunkLoadError(msg)) {
        tryRecoverChunkError();
        return;
      }
      if (isIgnorableNoise(msg)) return;
      // Skip expected 4xx ApiError rejections (e.g., validation / auth errors)
      if (reason && typeof reason === "object" && "status" in reason) {
        const status = Number((reason as { status?: number }).status);
        if (status >= 400 && status < 500) return;
      }
      void sendAutoReport({
        category: "auto_runtime",
        title: `Unhandled Promise: ${msg.slice(0, 140)}`,
        description: `ตรวจพบการทำงานผิดพลาดแบบอะซิงโครนัสที่หน้า ${window.location.pathname}\nข้อความ: ${msg}`,
        stack: reason?.stack || "",
      });
    };

    const onApiError = (ev: Event) => {
      const detail = (ev as CustomEvent<ApiErrorEventDetail>).detail;
      if (!detail || detail.status < 500) return;
      if (detail.path.includes("/api/v1/reports")) return;
      void sendAutoReport({
        category: "auto_api",
        title: `API Error ${detail.status} (${detail.path.split("?")[0]})`,
        description: `ระบบเซิร์ฟเวอร์ตอบกลับสถานะ ${detail.status} (${detail.code}) ที่ปลายทาง ${detail.path}\nรายละเอียด: ${detail.message}`,
      });
    };

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("scphoto:api-error", onApiError as EventListener);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("scphoto:api-error", onApiError as EventListener);
    };
  }, [pushToast]);

  return null;
}
