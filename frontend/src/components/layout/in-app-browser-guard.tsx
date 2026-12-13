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

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Code2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Globe,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import {
  buildAndroidChromeIntentUrl,
  buildIOSChromeUrl,
  buildIOSSafariUrl,
  buildLineExternalUrl,
  detectInAppBrowser,
  getAppOpenSteps,
  getCleanCurrentUrl,
  type InAppBrowserInfo,
} from "@/lib/browser-detect";

const LINE_AUTOPEN_FLAG = "scphoto_line_ext_tried";

const RECOMMENDED_BROWSERS = [
  { name: "Google Chrome", note: "แนะนำ (Android / iOS / PC)", recommended: true },
  { name: "Apple Safari", note: "แนะนำ (iPhone / iPad / Mac)", recommended: true },
  { name: "Microsoft Edge", note: "Android / iOS / PC", recommended: false },
  { name: "Samsung Internet", note: "Android", recommended: false },
  { name: "Mozilla Firefox", note: "Android / iOS / PC", recommended: false },
  { name: "Brave / Opera", note: "Android / iOS / PC", recommended: false },
];

async function copyUrlReliably(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restrictive WebViews
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function InAppBrowserGuard() {
  const [info, setInfo] = useState<InAppBrowserInfo | null>(null);
  const [cleanUrl, setCleanUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const detected = detectInAppBrowser();
    if (!detected.isInApp) return;

    const url = getCleanCurrentUrl();
    setInfo(detected);
    setCleanUrl(url);

    // Lock background scroll while full-screen guard is active
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // LINE supports ?openExternalBrowser=1 to jump straight into Chrome/Safari automatically
    if (detected.supportsLineExternalParam) {
      try {
        const alreadyParam = new URL(window.location.href).searchParams.get("openExternalBrowser") === "1";
        const alreadyTried = sessionStorage.getItem(LINE_AUTOPEN_FLAG) === "1";
        if (!alreadyParam && !alreadyTried) {
          sessionStorage.setItem(LINE_AUTOPEN_FLAG, "1");
          window.location.replace(buildLineExternalUrl(url));
        }
      } catch {
        // Ignore storage restrictions inside sandboxed WebView
      }
    }

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleCopy = useCallback(async () => {
    const target = cleanUrl || getCleanCurrentUrl();
    const ok = await copyUrlReliably(target);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  }, [cleanUrl]);

  const handleOpenExternalPrimary = useCallback(() => {
    if (!info) return;
    const target = cleanUrl || getCleanCurrentUrl();
    if (info.supportsLineExternalParam) {
      window.location.href = buildLineExternalUrl(target);
      return;
    }
    if (info.platform === "android") {
      window.location.href = buildAndroidChromeIntentUrl(target);
      return;
    }
    if (info.platform === "ios") {
      window.location.href = buildIOSSafariUrl(target);
      return;
    }
    window.open(target, "_blank", "noopener,noreferrer");
  }, [info, cleanUrl]);

  const handleOpenChromeAndroid = useCallback(() => {
    const target = cleanUrl || getCleanCurrentUrl();
    window.location.href = buildAndroidChromeIntentUrl(target);
  }, [cleanUrl]);

  const handleOpenChromeIOS = useCallback(() => {
    const target = cleanUrl || getCleanCurrentUrl();
    window.location.href = buildIOSChromeUrl(target);
  }, [cleanUrl]);

  if (!info?.isInApp) {
    return null;
  }

  const guide = getAppOpenSteps(info);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="inapp-guard-title"
      aria-describedby="inapp-guard-desc"
      className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-[var(--canvas)]/92 p-4 backdrop-blur-xl"
    >
      <div className="liquid-glass my-auto w-full max-w-md rounded-3xl border border-[var(--hairline)] p-5 shadow-2xl md:p-6">
        {/* Detected App Badge */}
        <div className="flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-rose)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>ตรวจพบการเปิดผ่านเบราว์เซอร์ในแอป {info.appName}</span>
          </span>
        </div>

        {/* Heading */}
        <div className="mt-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
            <Compass className="h-6 w-6" />
          </div>
          <h2
            id="inapp-guard-title"
            className="mt-3 text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            กรุณาเปิดในเบราว์เซอร์หลัก
          </h2>
          <p
            id="inapp-guard-desc"
            className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]"
          >
            ระบบคลังภาพไม่รองรับการใช้งานผ่านเบราว์เซอร์ภายในแอป เพื่อป้องกันปัญหาดาวน์โหลดไม่ได้และการทำงานผิดพลาด
          </p>
        </div>

        {/* Why In-App Browser Is Blocked */}
        <div className="mt-4 space-y-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/80 p-3.5 text-xs">
          <div className="flex items-start gap-2.5">
            <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
            <p className="leading-snug text-[var(--text-primary)]">
              <strong className="font-semibold">ดาวน์โหลดรูปไม่ได้:</strong>{" "}
              <span className="text-[var(--text-secondary)]">
                เบราว์เซอร์ในแอปบล็อกการบันทึกรูปต้นฉบับและชุดไฟล์ ZIP ลงเครื่อง
              </span>
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p className="leading-snug text-[var(--text-primary)]">
              <strong className="font-semibold">JavaScript ทำงานไม่สมบูรณ์:</strong>{" "}
              <span className="text-[var(--text-secondary)]">
                ฟีเจอร์ดูภาพเต็มจอ เลือกหลายรูป และปุ่มควบคุมจะไม่สามารถทำงานได้ตามปกติ
              </span>
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
            <p className="leading-snug text-[var(--text-primary)]">
              <strong className="font-semibold">เข้าสู่ระบบ Google ไม่ได้:</strong>{" "}
              <span className="text-[var(--text-secondary)]">
                Google บล็อกการล็อกอินอีเมลโรงเรียน (@school.example.edu) ภายในเบราว์เซอร์ในแอป
              </span>
            </p>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="mt-4 space-y-2">
          {(info.platform === "android" || info.supportsLineExternalParam) && (
            <button
              type="button"
              onClick={handleOpenExternalPrimary}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>
                {info.supportsLineExternalParam
                  ? "เปิดในเบราว์เซอร์หลักทันที"
                  : "เปิดใน Google Chrome ทันที"}
              </span>
            </button>
          )}

          {info.supportsLineExternalParam && info.platform === "android" && (
            <button
              type="button"
              onClick={handleOpenChromeAndroid}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
            >
              <Globe className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
              <span>เปิดใน Google Chrome</span>
            </button>
          )}

          {info.platform === "ios" && !info.supportsLineExternalParam && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleOpenExternalPrimary}
                className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent-purple)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] active:scale-[0.98]"
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>เปิดใน Safari</span>
              </button>
              <button
                type="button"
                onClick={handleOpenChromeIOS}
                className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
              >
                <Globe className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                <span>เปิดใน Chrome</span>
              </button>
            </div>
          )}

          {/* Copy Link Button + URL Box */}
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="text-emerald-500">คัดลอกลิงก์แล้ว — นำไปวางใน Chrome หรือ Safari ได้เลย</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                <span>คัดลอกลิงก์หน้านี้</span>
              </>
            )}
          </button>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/80 px-3 py-2">
            <input
              type="text"
              readOnly
              value={cleanUrl}
              aria-label="ลิงก์หน้าเว็บไซต์ปัจจุบัน"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full bg-transparent text-[11px] text-[var(--text-secondary)] outline-none select-all"
            />
          </div>
        </div>

        {/* App-Specific Instructions */}
        <div className="mt-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Smartphone className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
            <span>{guide.title}</span>
          </div>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {guide.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        {/* Recommended Supported Browsers */}
        <div className="mt-4">
          <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
            เบราว์เซอร์ที่แนะนำและรองรับเต็มรูปแบบ
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {RECOMMENDED_BROWSERS.map((b) => (
              <div
                key={b.name}
                className="flex items-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)]/75 px-2.5 py-2"
              >
                <Globe
                  className={
                    b.recommended
                      ? "h-3.5 w-3.5 shrink-0 text-[var(--accent-purple)]"
                      : "h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  }
                />
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                    {b.name}
                  </p>
                  <p className="truncate text-[9.5px] text-[var(--text-muted)]">{b.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
