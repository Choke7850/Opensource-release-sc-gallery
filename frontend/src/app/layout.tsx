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

import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai, Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/hooks/use-auth";
import { ToastProvider } from "@/components/ui/toast-provider";
import { MotionProvider } from "@/components/ui/motion-provider";
import { DitherBackdrop } from "@/components/layout/dither-backdrop";
import { ViewportEdgeBlur } from "@/components/layout/viewport-edge-blur";
import { InAppBrowserGuard } from "@/components/layout/in-app-browser-guard";
import { ClientActivityTracker } from "@/components/layout/client-activity-tracker";
import { AiFaceDock } from "@/components/face/ai-face-dock";
import { PcContextMenu } from "@/components/layout/pc-context-menu";
import { AutoErrorReporter } from "@/components/layout/auto-error-reporter";
import "@/styles/globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-inter",
});

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-ibm-plex-thai",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://gallery.example.org"),
  title: {
    default: "คลังภาพกิจกรรม โรงเรียนของคุณ (Your School) (รร. / ORG) | SC Photo Gallery",
    template: "%s | คลังภาพกิจกรรม โรงเรียนของคุณ (Your School) (School SC)",
  },
  description:
    "ศูนย์รวมรูปถ่ายและคลังภาพกิจกรรม โรงเรียนของคุณ (Your School) (โรงเรียน / โรงเรียน / รร. / ORG) โดยคณะกรรมการสภานักเรียน ค้นหารูปตัวเองด้วย AI ค้นหาตามงานกีฬาสี วัน เวลา ช่างภาพ และดาวน์โหลดภาพความละเอียดต้นฉบับฟรี",
  keywords: [
    "โรงเรียนของคุณ (Your School)",
    "โรงเรียนของคุณ",
    "โรงเรียน",
    "โรงเรียน",
    "รร.",
    "ORG",
    "School",
    "Your School",
    "Your School",
    "schoolgallery",
    "org_sc",
    "gallery schoolgallery",
    "สภานักเรียนโรงเรียนของคุณ (Your School)",
    "สภานักเรียน โรงเรียน",
    "สภานักเรียน ORG",
    "คลังภาพกิจกรรม",
    "คลังภาพโรงเรียนของคุณ",
    "คลังภาพ รร.",
    "คลังรูปโรงเรียนของคุณ (Your School)",
    "รูปกิจกรรม โรงเรียนของคุณ",
    "รูปถ่ายโรงเรียนของคุณ (Your School)",
    "ภาพถ่ายกิจกรรม โรงเรียนของคุณ",
    "แกลเลอรี่ โรงเรียนของคุณ",
    "แกลเลอรีโรงเรียนของคุณ (Your School)",
    "ดาวน์โหลดรูปกิจกรรม รร.",
    "รวมรูปกีฬาสี โรงเรียนของคุณ",
    "รูปกีฬาสี โรงเรียน",
    "รูปกีฬาสี ORG",
    "รูปงานโรงเรียน โรงเรียนของคุณ",
    "ช่างภาพสภานักเรียน โรงเรียนของคุณ",
    "ค้นหารูปตัวเองด้วย AI โรงเรียนของคุณ",
    "SC Photo Gallery",
    "Year-End Wrapped",
    "School Photo Gallery",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "คลังภาพกิจกรรม โรงเรียนของคุณ (Your School) (รร. / ORG) | SC Photo Gallery",
    description:
      "ศูนย์รวมรูปถ่ายและคลังภาพกิจกรรม โรงเรียนของคุณ (Your School) (โรงเรียน / รร. / ORG) โดยคณะกรรมการสภานักเรียน ค้นหารูปตัวเองด้วย AI ค้นหาตามกิจกรรม ช่างภาพ และดาวน์โหลดความละเอียดต้นฉบับฟรี",
    url: "https://gallery.example.org",
    siteName: "SC Photo Gallery — คลังภาพโรงเรียนของคุณ (Your School)",
    locale: "th_TH",
    type: "website",
    images: [
      {
        url: "/logo.svg",
        width: 512,
        height: 512,
        alt: "ตราสภานักเรียนโรงเรียนของคุณ (Your School)",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "คลังภาพกิจกรรม โรงเรียนของคุณ (Your School) | SC Photo Gallery",
    description:
      "รวมรูปถ่ายกิจกรรมโรงเรียนของคุณ (Your School) (โรงเรียน / รร. / ORG) ค้นหารูปตัวเองด้วย AI และดาวน์โหลดภาพต้นฉบับฟรี",
    images: ["/logo.svg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  other: {
    "tdm-reservation": "1",
    robots: "noai, noimageai",
  },
  icons: {
    icon: "/logo.svg",
    apple: "/logo.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0c" },
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const imgHost = process.env.NEXT_PUBLIC_IMG_HOST || "img.example.org";
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={`${inter.variable} ${ibmPlexSansThai.variable}`}
    >
      <head>
        <link rel="preconnect" href={`https://${imgHost}`} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={`https://${imgHost}`} />
      </head>
      <body className="relative isolate min-h-dvh antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  name: "คลังภาพกิจกรรม โรงเรียนของคุณ (Your School)",
                  alternateName: [
                    "SC Photo Gallery",
                    "คลังภาพโรงเรียน",
                    "คลังภาพ รร.",
                    "School Photo Gallery",
                  ],
                  url: "https://gallery.example.org",
                  inLanguage: "th-TH",
                  potentialAction: {
                    "@type": "SearchAction",
                    target: "https://gallery.example.org/?q={search_term_string}",
                    "query-input": "required name=search_term_string",
                  },
                },
                {
                  "@type": "Organization",
                  name: "คณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School)",
                  alternateName: ["สภานักเรียน โรงเรียน", "Student Council", "Student Council"],
                  url: "https://gallery.example.org",
                  logo: "https://gallery.example.org/logo.svg",
                  sameAs: [
                    "https://www.instagram.com/your_organization_ig",
                    "https://www.instagram.com/your_it_support_ig",
                  ],
                },
              ],
            }),
          }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          storageKey="scphoto_theme"
        >
          <MotionProvider>
            <DitherBackdrop />
            <ViewportEdgeBlur />
            <InAppBrowserGuard />
            <ClientActivityTracker />
            <noscript>
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 250,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "16px",
                  background: "#0a0a0c",
                  color: "#f5f5f7",
                  textAlign: "center",
                  fontFamily: "sans-serif",
                }}
              >
                <div style={{ maxWidth: "420px", lineHeight: 1.6 }}>
                  <h2 style={{ fontSize: "18px", fontWeight: 700, marginBottom: "8px" }}>
                    กรุณาเปิดใช้งาน JavaScript หรือเปลี่ยนเบราว์เซอร์
                  </h2>
                  <p style={{ fontSize: "13px", color: "#a1a1aa" }}>
                    ระบบคลังภาพจำเป็นต้องใช้ JavaScript เพื่อแสดงภาพและดาวน์โหลด กรุณาเปิดลิงก์นี้ใน Google Chrome, Safari, Microsoft Edge หรือ Firefox
                  </p>
                </div>
              </div>
            </noscript>
            {/* Top Solid School Identity Strip (3px Solid Purple — zero gradient) */}
            <div
              className="fixed inset-x-0 top-0 z-[100] h-[3px] bg-[var(--accent-purple)]"
              aria-hidden="true"
            />
            <AuthProvider>
              <ToastProvider>
                <AutoErrorReporter />
                {children}
                <AiFaceDock />
                <PcContextMenu />
              </ToastProvider>
            </AuthProvider>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
