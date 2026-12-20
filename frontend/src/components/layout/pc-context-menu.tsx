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
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Award,
  BookOpen,
  Bookmark,
  Bug,
  Calendar,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Home,
  Moon,
  ScanFace,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { openAiFaceModal, openUiSettingsModal } from "@/lib/ui-preferences";
import { notifyPhotosAutoLiked } from "@/lib/smart-download";
import { useToast } from "@/components/ui/toast-provider";

interface PhotoTarget {
  id: string;
  shortCode: string;
  downloadUrl: string;
}

interface MenuState {
  x: number;
  y: number;
  photo: PhotoTarget | null;
}

function detectPhotoTarget(target: EventTarget | null): PhotoTarget | null {
  if (!(target instanceof HTMLElement)) return null;
  const el = target.closest<HTMLElement>("[data-photo-id]");
  if (el) {
    const id = el.dataset.photoId || "";
    const shortCode = el.dataset.photoCode || "";
    const downloadUrl = el.dataset.photoDownload || (id ? `/api/v1/photos/${id}/download` : "");
    if (id || shortCode) {
      return { id, shortCode, downloadUrl };
    }
  }
  const link = target.closest<HTMLAnchorElement>('a[href^="/p/"]');
  if (link) {
    const match = link.getAttribute("href")?.match(/^\/p\/([^/?#]+)/);
    if (match?.[1]) {
      return {
        id: "",
        shortCode: match[1],
        downloadUrl: `/api/v1/photos/${match[1]}/download`,
      };
    }
  }
  return null;
}

export function PcContextMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const [menu, setMenu] = useState<MenuState | null>(null);

  useEffect(() => {
    if (pathname?.startsWith("/admin")) return;

    const onContextMenu = (e: MouseEvent) => {
      // Only intercept on desktop pointer devices (skip touch / narrow mobile)
      if (window.innerWidth < 768) return;
      // Preserve native browser menu on text inputs / textareas / contenteditable
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      e.preventDefault();
      const photo = detectPhotoTarget(e.target);
      const menuW = 248;
      const menuH = photo ? 420 : 310;
      const x = Math.min(e.clientX, window.innerWidth - menuW - 12);
      const y = Math.min(e.clientY, window.innerHeight - menuH - 12);
      setMenu({ x: Math.max(8, x), y: Math.max(8, y), photo });
    };

    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };

    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [pathname]);

  if (!menu || pathname?.startsWith("/admin")) return null;

  const isDark = resolvedTheme === "dark";

  const handleCopyPhotoLink = async () => {
    if (!menu.photo?.shortCode) return;
    const url = `${window.location.origin}/p/${menu.photo.shortCode}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast({ title: "คัดลอกลิงก์ภาพแล้ว", description: url, tone: "success" });
    } catch {
      pushToast({ title: "ไม่สามารถคัดลอกลิงก์ได้", tone: "error" });
    }
    setMenu(null);
  };

  return (
    <div
      style={{ left: menu.x, top: menu.y }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[120] w-[244px] overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/95 p-1.5 text-xs shadow-2xl backdrop-blur-xl"
    >
      {menu.photo && (
        <>
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            ภาพที่เลือก {menu.photo.shortCode ? `(#${menu.photo.shortCode})` : ""}
          </div>
          {menu.photo.downloadUrl && (
            <a
              href={menu.photo.downloadUrl}
              onClick={() => {
                if (menu.photo?.id) {
                  notifyPhotosAutoLiked([menu.photo.id]);
                }
                setMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--accent-purple-soft)] hover:text-[var(--accent-purple)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>ดาวน์โหลดภาพต้นฉบับ</span>
            </a>
          )}
          {menu.photo.shortCode && (
            <>
              <button
                type="button"
                onClick={() => {
                  const code = menu.photo?.shortCode;
                  setMenu(null);
                  if (code) router.push(`/p/${code}`);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>เปิดดูหน้าภาพเต็ม</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPhotoLink()}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
              >
                <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>คัดลอกลิงก์ภาพ</span>
              </button>
            </>
          )}
          <div className="my-1.5 h-px bg-[var(--hairline)]" />
        </>
      )}

      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        เมนูด่วน
      </div>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          openAiFaceModal();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple-soft)]"
      >
        <ScanFace className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
        <span>ค้นหารูปตัวเองด้วย AI</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Home className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        <span>หน้าแรกแกลเลอรี่</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/?sort=random");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Shuffle className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        <span>สุ่มย้อนความทรงจำ</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/favorites");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Bookmark className="h-3.5 w-3.5 text-amber-500" />
        <span>รายการโปรด & โปรไฟล์</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/wrapped");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Award className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
        <span>SC Wrapped</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/events");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        <span>รวมกิจกรรม & แจ้งเตือน</span>
      </button>

      <div className="my-1.5 h-px bg-[var(--hairline)]" />

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          openUiSettingsModal();
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        <span>การตั้งค่า</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setTheme(isDark ? "light" : "dark");
          setMenu(null);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        {isDark ? (
          <Sun className="h-3.5 w-3.5 text-amber-400" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
        )}
        <span>{isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/report");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
      >
        <Bug className="h-3.5 w-3.5" />
        <span>รายงานปัญหาระบบ / แจ้งด่วน</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/guide");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <BookOpen className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
        <span>คู่มือการใช้งาน & คีย์ลัด</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/privacy");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
        <span>นโยบายความเป็นส่วนตัว (PDPA)</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setMenu(null);
          router.push("/license");
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
      >
        <Code2 className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
        <span>Open-Source & ไลเซนส์ (GitHub)</span>
      </button>
    </div>
  );
}
