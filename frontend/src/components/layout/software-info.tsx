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
import { Mail, Info, ExternalLink, History, ShieldCheck, Code2, Scale, BookOpen, Bug } from "lucide-react";
import { APP_META, type ReleaseNote } from "@/lib/app-meta";
import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { GitHubIcon } from "@/components/layout/opensource-showcase";

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function SoftwareInfoSheet({
  open,
  onClose,
  mode = "public",
}: {
  open: boolean;
  onClose: () => void;
  mode?: "public" | "admin";
}) {
  const isAdminView = mode === "admin";
  const [releases, setReleases] = useState<ReleaseNote[]>([]);

  useEffect(() => {
    if (!open || !isAdminView || releases.length > 0) return;
    let cancelled = false;
    void import("@/lib/admin-changelog").then((mod) => {
      if (!cancelled) setReleases(mod.ADMIN_RELEASE_NOTES);
    });
    return () => {
      cancelled = true;
    };
  }, [open, isAdminView, releases.length]);
  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isAdminView ? "ข้อมูลซอฟต์แวร์และประวัติการอัปเดต" : "เกี่ยวกับระบบคลังภาพกิจกรรม"}
      subtitle={`${APP_META.name} ${APP_META.version}`}
      widthClass="md:w-[440px] xl:w-[500px]"
    >
      <div className="space-y-5 text-xs">
        {/* Software Identity */}
        <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <img
            src="/logo-96.webp"
            alt={APP_META.organization}
            width={48}
            height={48}
            decoding="async"
            className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[var(--hairline)]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {APP_META.name}
              </h3>
              <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                {APP_META.version}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              พัฒนาและดูแลระบบโดย <strong className="text-[var(--text-primary)]">{APP_META.developer}</strong>
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">{APP_META.organization}</p>
          </div>
        </div>

        {/* Contact Official Council & IT Support */}
        <div className="space-y-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <h4 className="font-semibold text-[var(--text-primary)]">
            ช่องทางติดต่อสภานักเรียนและสภาฝ่าย IT
          </h4>
          <div className="grid grid-cols-1 gap-2">
            <a
              href={APP_META.officialInstagramUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <span className="flex items-center gap-2 font-medium">
                <InstagramIcon className="h-4 w-4 text-[var(--accent-rose)]" />
                <span>IG ทางการสภานักเรียน ({APP_META.officialInstagramHandle})</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </a>

            <a
              href={APP_META.contactInstagramUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <span className="flex items-center gap-2 font-medium">
                <InstagramIcon className="h-4 w-4 text-[var(--accent-purple)]" />
                <span>IG สภาฝ่าย IT แจ้งปัญหา ({APP_META.contactInstagramHandle})</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </a>

            <a
              href={`mailto:${APP_META.contactEmail}`}
              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <Mail className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
                <span className="truncate">{APP_META.contactEmail}</span>
              </span>
            </a>
          </div>
        </div>

        {/* Open-Source & License Showcase */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Code2 className="h-4 w-4 text-[var(--accent-purple)]" />
              <span>Open-Source & สัญญาอนุญาต</span>
            </h4>
            <span className="rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
              {APP_META.opensource.releaseTag}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            เปิดเผยซอร์สโค้ดชุดสาธารณะสำหรับโรงเรียนและองค์กรไม่แสวงหากำไรภายใต้{" "}
            <strong className="text-[var(--text-primary)]">{APP_META.opensource.licenseShort}</strong>{" "}
            (ห้ามใช้เชิงพาณิชย์โดยไม่ได้รับอนุญาต)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={APP_META.opensource.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-purple)] px-3 text-[11px] font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span>GitHub</span>
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
            <Link
              href={isAdminView ? "/admin/opensource" : "/license"}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Scale className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>รายละเอียดไลเซนส์</span>
            </Link>
          </div>
        </div>

        {/* Public Privacy Policy Link (clean, zero technical changelog on public site) */}
        {!isAdminView && (
          <Link
            href="/privacy"
            onClick={onClose}
            className="flex items-center justify-between rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-purple)]" />
              <span>นโยบายความเป็นส่วนตัวและการคุ้มครองข้อมูล (PDPA)</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </Link>
        )}

        {/* Release Notes / Changelog — shown ONLY inside Admin Portal */}
        {isAdminView && (
          <div className="space-y-3">
            <h4 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <History className="h-4 w-4 text-[var(--accent-purple)]" />
              ประวัติการอัปเดต (Changelog)
            </h4>
            {releases.map((rel) => (
              <div
                key={rel.version}
                className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple)]">
                    {rel.version}
                  </span>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">{rel.date}</span>
                </div>
                <p className="mt-2 font-semibold text-[var(--text-primary)]">{rel.title}</p>
                <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {rel.changes.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-purple)]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdaptiveSheet>
  );
}

/**
 * Floating Apple Liquid Glass Footer Pill Bar (matches PublicHeader aesthetic):
 * - Desktop (md+): Pinned cleanly at the bottom (z-40), floating above the z-30 ProgressiveBlur so text stays razor sharp.
 * - Mobile (<md): Crisp floating Liquid Glass card positioned cleanly above the mobile pill bar.
 */
export function PublicFooter({ hiddenOnDesktop = false }: { hiddenOnDesktop?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Mobile floating card cleanly above mobile bottom pill bar */}
      <footer className="relative z-[35] mx-3 mt-4 mb-24 md:hidden">
        <div className="liquid-glass rounded-3xl p-4 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            <img
              src="/logo-96.webp"
              alt={APP_META.organization}
              width={36}
              height={36}
              decoding="async"
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[var(--hairline)]"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--text-primary)]">
                {APP_META.thaiName}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                พัฒนาโดย {APP_META.developer} •{" "}
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {APP_META.version}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={APP_META.officialInstagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <InstagramIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-rose)]" />
              <span className="truncate">{APP_META.officialInstagramHandle}</span>
            </a>

            <Link
              href="/guide"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">คู่มือการใช้งาน</span>
            </Link>

            <Link
              href="/report"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 text-[11px] font-semibold text-[var(--accent-rose)]"
            >
              <Bug className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">รายงานปัญหา / ด่วน</span>
            </Link>

            <Link
              href="/privacy"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">ความเป็นส่วนตัว</span>
            </Link>

            <a
              href={`mailto:${APP_META.contactEmail}`}
              className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">{APP_META.contactEmail}</span>
            </a>

            <Link
              href="/license"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <Scale className="h-3.5 w-3.5 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">Open-Source & ไลเซนส์</span>
            </Link>

            <a
              href={APP_META.opensource.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)]"
            >
              <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">GitHub</span>
            </a>

            <button
              type="button"
              onClick={() => setOpen(true)}
              className="tabular-nums col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 text-[11px] font-semibold text-[var(--accent-purple-text)]"
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>ข้อมูลซอฟต์แวร์ {APP_META.version}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Desktop Pinned Floating Liquid Glass Pill Footer (mirrors top header bar, razor crisp above ProgressiveBlur) */}
      {!hiddenOnDesktop && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-40 hidden px-6 md:block">
          <div className="mx-auto max-w-[1800px]">
            <div className="liquid-glass pointer-events-auto flex h-12 items-center justify-between gap-3 rounded-full px-3.5 text-xs text-[var(--text-secondary)]">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/logo-96.webp"
                  alt={APP_META.organization}
                  width={28}
                  height={28}
                  decoding="async"
                  className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-[var(--hairline)]"
                />
                <p className="truncate font-medium text-[var(--text-primary)]">
                  {APP_META.thaiName}
                </p>
                <span className="hidden text-[var(--text-muted)] xl:inline">•</span>
                <span className="hidden shrink-0 text-[11px] text-[var(--text-muted)] xl:inline">
                  พัฒนาโดย {APP_META.developer}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <a
                  href={APP_META.officialInstagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <InstagramIcon className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
                  <span>{APP_META.officialInstagramHandle}</span>
                </a>

                <a
                  href={`mailto:${APP_META.contactEmail}`}
                  className="hidden h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] lg:inline-flex"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>{APP_META.contactEmail}</span>
                </a>

                <Link
                  href="/report"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 text-[11px] font-semibold text-[var(--accent-rose)] transition-opacity hover:opacity-85"
                >
                  <Bug className="h-3.5 w-3.5" />
                  <span>รายงานปัญหา</span>
                </Link>

                <Link
                  href="/guide"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>คู่มือใช้งาน</span>
                </Link>

                <Link
                  href="/privacy"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>นโยบายความเป็นส่วนตัว</span>
                </Link>

                <Link
                  href="/license"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <Code2 className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>Open-Source</span>
                </Link>

                <a
                  href={APP_META.opensource.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                  title="เปิดซอร์สโค้ดบน GitHub"
                  aria-label="เปิดซอร์สโค้ดบน GitHub"
                >
                  <GitHubIcon className="h-3.5 w-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="tabular-nums inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 text-[11px] font-semibold text-[var(--accent-purple-text)] transition-opacity hover:opacity-85"
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>{APP_META.version}</span>
                </button>
              </div>
            </div>
          </div>
        </footer>
      )}

      <SoftwareInfoSheet open={open} onClose={() => setOpen(false)} mode="public" />
    </>
  );
}

/**
 * Software Version, Developer & Changelog Card for the Admin Dashboard.
 */
export function AdminSoftwareCard() {
  const [open, setOpen] = useState(false);
  const [latest, setLatest] = useState<ReleaseNote | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@/lib/admin-changelog").then((mod) => {
      if (!cancelled && mod.ADMIN_RELEASE_NOTES.length > 0) {
        setLatest(mod.ADMIN_RELEASE_NOTES[0]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                ข้อมูลซอฟต์แวร์และผู้พัฒนา
              </h2>
              <span className="tabular-nums rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                {APP_META.version}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              พัฒนาและดูแลโดย <strong className="text-[var(--text-primary)]">{APP_META.developer}</strong> ({APP_META.organization}) • อัปเดตล่าสุด {APP_META.buildDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={APP_META.contactInstagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <InstagramIcon className="h-3.5 w-3.5 text-[var(--accent-rose)]" />
              <span>{APP_META.contactInstagramHandle}</span>
            </a>
            <a
              href={`mailto:${APP_META.contactEmail}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Mail className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
              <span>{APP_META.contactEmail}</span>
            </a>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <History className="h-3.5 w-3.5" />
              <span>ดูประวัติอัปเดตทั้งหมด</span>
            </button>
          </div>
        </div>

        {latest && (
          <div className="mt-4 rounded-xl bg-[var(--surface-subtle)]/70 p-3.5">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              มีอะไรใหม่ใน {latest.version} — {latest.title}
            </p>
            <ul className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
              {latest.changes.map((c, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-purple)]" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <SoftwareInfoSheet open={open} onClose={() => setOpen(false)} mode="admin" />
    </>
  );
}
