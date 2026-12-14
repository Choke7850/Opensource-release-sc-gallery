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

export type InAppBrowserId =
  | "line"
  | "instagram"
  | "facebook"
  | "messenger"
  | "tiktok"
  | "threads"
  | "twitter"
  | "wechat"
  | "snapchat"
  | "zalo"
  | "telegram"
  | "kakaotalk"
  | "discord"
  | "webview";

export type DevicePlatform = "android" | "ios" | "desktop";

export interface InAppBrowserInfo {
  isInApp: boolean;
  appId: InAppBrowserId | null;
  appName: string;
  platform: DevicePlatform;
  supportsLineExternalParam: boolean;
}

const SEARCH_BOT_RE = /Googlebot|Bingbot|DuckDuckBot|Applebot|Slurp|YandexBot|Baiduspider/i;

const STANDALONE_IOS_BROWSER_RE = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave|Focus|OPT\//i;
const STANDALONE_ANDROID_BROWSER_RE = /SamsungBrowser|OPR\/|EdgA\/|Firefox\/|YaBrowser|Brave|DuckDuckGo/i;

export function detectInAppBrowser(rawUA?: string): InAppBrowserInfo {
  const ua =
    rawUA ??
    (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");

  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const platform: DevicePlatform = isAndroid ? "android" : isIOS ? "ios" : "desktop";

  const none: InAppBrowserInfo = {
    isInApp: false,
    appId: null,
    appName: "",
    platform,
    supportsLineExternalParam: false,
  };

  if (!ua || SEARCH_BOT_RE.test(ua)) {
    return none;
  }

  // Known major In-App Browsers (order matters: Messenger before Facebook)
  if (/\bLine\//i.test(ua)) {
    return {
      isInApp: true,
      appId: "line",
      appName: "LINE",
      platform,
      supportsLineExternalParam: true,
    };
  }
  if (/Instagram/i.test(ua)) {
    return {
      isInApp: true,
      appId: "instagram",
      appName: "Instagram",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/FBAN\/Messenger|MessengerForiOS|Orca-Android|MessengerLite/i.test(ua)) {
    return {
      isInApp: true,
      appId: "messenger",
      appName: "Messenger",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|FBDV/i.test(ua)) {
    return {
      isInApp: true,
      appId: "facebook",
      appName: "Facebook",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) {
    return {
      isInApp: true,
      appId: "tiktok",
      appName: "TikTok",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Barcelona/i.test(ua)) {
    return {
      isInApp: true,
      appId: "threads",
      appName: "Threads",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Twitter/i.test(ua)) {
    return {
      isInApp: true,
      appId: "twitter",
      appName: "X (Twitter)",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/MicroMessenger/i.test(ua)) {
    return {
      isInApp: true,
      appId: "wechat",
      appName: "WeChat",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Snapchat/i.test(ua)) {
    return {
      isInApp: true,
      appId: "snapchat",
      appName: "Snapchat",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Zalo/i.test(ua)) {
    return {
      isInApp: true,
      appId: "zalo",
      appName: "Zalo",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Telegram/i.test(ua)) {
    return {
      isInApp: true,
      appId: "telegram",
      appName: "Telegram",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/KAKAOTALK/i.test(ua)) {
    return {
      isInApp: true,
      appId: "kakaotalk",
      appName: "KakaoTalk",
      platform,
      supportsLineExternalParam: false,
    };
  }
  if (/Discord/i.test(ua)) {
    return {
      isInApp: true,
      appId: "discord",
      appName: "Discord",
      platform,
      supportsLineExternalParam: false,
    };
  }

  // Generic Android WebView (`; wv)` or `Version/X.X ... Chrome/` when not a standalone browser)
  if (
    isAndroid &&
    !STANDALONE_ANDROID_BROWSER_RE.test(ua) &&
    (/;\s*wv\)/i.test(ua) || (/\bVersion\/\d+\.\d+/i.test(ua) && /Chrome\//i.test(ua)))
  ) {
    return {
      isInApp: true,
      appId: "webview",
      appName: "เบราว์เซอร์ในแอป",
      platform,
      supportsLineExternalParam: false,
    };
  }

  // Generic iOS WKWebView: iOS AppleWebKit WITHOUT Safari/ and WITHOUT standalone iOS browser tokens
  const isStandalonePWA =
    typeof window !== "undefined" &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  if (
    isIOS &&
    !isStandalonePWA &&
    /AppleWebKit/i.test(ua) &&
    !/Safari\//i.test(ua) &&
    !STANDALONE_IOS_BROWSER_RE.test(ua)
  ) {
    return {
      isInApp: true,
      appId: "webview",
      appName: "เบราว์เซอร์ในแอป",
      platform,
      supportsLineExternalParam: false,
    };
  }

  return none;
}

function parseSafeExternalTarget(rawUrl: string): URL | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") {
      return null;
    }
    if (typeof window !== "undefined" && window.location.host && u.host !== window.location.host) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

export function getCleanCurrentUrl(): string {
  if (typeof window === "undefined") return "https://gallery.example.org";
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("openExternalBrowser");
    // Strip hash fragment so untrusted fragments cannot inject Android Intent directives
    u.hash = "";
    return u.toString();
  } catch {
    return window.location.origin;
  }
}

export function buildLineExternalUrl(rawUrl: string): string {
  const u = parseSafeExternalTarget(rawUrl);
  if (!u) return getCleanCurrentUrl();
  u.searchParams.set("openExternalBrowser", "1");
  u.hash = "";
  return u.toString();
}

export function buildAndroidChromeIntentUrl(rawUrl: string): string {
  const u = parseSafeExternalTarget(rawUrl);
  if (!u) return getCleanCurrentUrl();
  // Never include u.hash before #Intent; so untrusted fragments cannot override Intent parameters
  u.hash = "";
  const safeFallback = u.toString();
  const scheme = u.protocol === "http:" ? "http" : "https";
  const target = `${u.host}${u.pathname}${u.search}`;
  return `intent://${target}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(safeFallback)};end`;
}

export function buildIOSChromeUrl(rawUrl: string): string {
  const u = parseSafeExternalTarget(rawUrl);
  if (!u) return getCleanCurrentUrl();
  u.hash = "";
  const safe = u.toString();
  return safe.replace(/^https:\/\//i, "googlechromes://").replace(/^http:\/\//i, "googlechrome://");
}

export function buildIOSSafariUrl(rawUrl: string): string {
  const u = parseSafeExternalTarget(rawUrl);
  if (!u) return getCleanCurrentUrl();
  u.hash = "";
  const safe = u.toString();
  return safe.replace(/^https:\/\//i, "x-safari-https://").replace(/^http:\/\//i, "x-safari-http://");
}

export interface BrowserMenuGuide {
  title: string;
  steps: string[];
}

export function getAppOpenSteps(info: InAppBrowserInfo): BrowserMenuGuide {
  switch (info.appId) {
    case "line":
      return {
        title: "วิธีเปิดจากแอป LINE",
        steps: [
          "กดปุ่ม \"เปิดในเบราว์เซอร์หลักทันที\" ด้านบน",
          "หรือแตะไอคอนจุด 3 จุด / ปุ่มแชร์ ที่มุมขวาล่างของหน้าจอ LINE",
          "เลือก \"เปิดด้วยเบราว์เซอร์เริ่มต้น\" (Open in default browser)",
        ],
      };
    case "instagram":
      return {
        title: "วิธีเปิดจากแอป Instagram",
        steps: [
          "แตะไอคอนจุด 3 จุด (...) ที่มุมขวาบนของหน้าจอ",
          "เลือก \"เปิดในเบราว์เซอร์ภายนอก\" (Open in external browser)",
          "หรือกดปุ่ม \"คัดลอกลิงก์\" ด้านบนแล้วนำไปวางใน Chrome หรือ Safari",
        ],
      };
    case "facebook":
    case "messenger":
      return {
        title: `วิธีเปิดจากแอป ${info.appName}`,
        steps: [
          "แตะไอคอนจุด 3 จุด (...) ที่มุมขวาบนหรือมุมขวาล่าง",
          "เลือก \"เปิดในเบราว์เซอร์ภายนอก\" (Open in Chrome / Safari)",
          "หรือกดปุ่ม \"คัดลอกลิงก์\" ด้านบนแล้วนำไปวางในเบราว์เซอร์หลัก",
        ],
      };
    case "tiktok":
      return {
        title: "วิธีเปิดจากแอป TikTok",
        steps: [
          "แตะไอคอนจุด 3 จุด (...) ที่มุมขวาบนของหน้าจอ",
          "เลือก \"เปิดในเบราว์เซอร์\" (Open in browser)",
          "หรือกดปุ่ม \"คัดลอกลิงก์\" ด้านบนแล้วนำไปวางใน Chrome หรือ Safari",
        ],
      };
    default:
      return {
        title: "วิธีเปิดในเบราว์เซอร์หลัก",
        steps: [
          "แตะปุ่มเมนู (จุด 3 จุด หรือปุ่มแชร์) ที่มุมจอของแอปนี้",
          "เลือก \"เปิดในเบราว์เซอร์\" (Open in Chrome / Safari)",
          "หรือกดปุ่ม \"คัดลอกลิงก์\" ด้านบนแล้วนำไปวางในเบราว์เซอร์ที่แนะนำ",
        ],
      };
  }
}
