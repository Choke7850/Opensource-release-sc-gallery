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

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function readCSRFCookie(name?: string): string {
  if (typeof document === "undefined") return "";
  const candidates = name ? [name] : ["__Host-scphoto_csrf", "scphoto_csrf"];
  const parts = document.cookie.split(";");
  for (const candidate of candidates) {
    const prefix = `${candidate}=`;
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  }
  return "";
}

export interface ApiEnvelope<T> {
  data: T;
  pagination?: {
    next_cursor?: string;
    has_more: boolean;
    limit: number;
  };
  meta?: { request_id?: string };
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<ApiEnvelope<T>> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrf = readCSRFCookie();
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
    if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  const res = await fetch(path, {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    let code = "HTTP_ERROR";
    let msg = `คำขอล้มเหลว (${res.status})`;
    let details: Record<string, unknown> | undefined;
    try {
      const errBody = await res.json();
      if (errBody?.error) {
        code = errBody.error.code ?? code;
        msg = errBody.error.message ?? msg;
        details = errBody.error.details;
      }
    } catch {
      // ignore non-JSON body
    }
    if (res.status >= 500 && typeof window !== "undefined" && !path.includes("/api/v1/reports")) {
      window.dispatchEvent(
        new CustomEvent("scphoto:api-error", {
          detail: { path, status: res.status, code, message: msg },
        })
      );
    }
    throw new ApiError(res.status, code, msg, details);
  }

  return (await res.json()) as ApiEnvelope<T>;
}
