"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Globe,
  Mail,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { APP_META } from "@/lib/app-meta";

export function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

const POLYFORM_TEXT = `PolyForm Noncommercial License 1.0.0
https://polyformproject.org/licenses/noncommercial/1.0.0

Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
All Rights Reserved.

Acceptance:
In order to get any license under these terms, you must agree to them as both strict obligations and conditions to all your licenses.

Copyright & Distribution License:
The licensor grants you a copyright license for the software to do everything you might do with the software that would otherwise infringe the licensor's copyright in it for any permitted purpose (Noncommercial Purposes, Personal Uses, Educational / Noncommercial Organizations).

Notices:
Required Notice: Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter

Noncommercial Purposes:
Any noncommercial purpose is a permitted purpose, including personal study, research, schools, student councils, clubs, educational institutions, and non-profit organizations. Commercial use of any kind requires a separate written commercial license from the copyright holder.`;

export function OpenSourceLicenseContent({ isAdmin = false }: { isAdmin?: boolean }) {
  const [showFullLicense, setShowFullLicense] = useState(false);
  const oss = APP_META.opensource;

  return (
    <div className="space-y-5">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--accent-purple)] to-indigo-500 text-white shadow-lg shadow-purple-500/20">
              <Code2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] md:text-xl">
                  SC Gallery — ชุดเผยแพร่ซอร์สโค้ด (Source-Available Edition)
                </h1>
                <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                  <Sparkles className="h-3 w-3" />
                  {oss.releaseTag}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
                  <FlaskConical className="h-3 w-3" />
                  BETA
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
                ซอร์สโค้ดระบบคลังภาพกิจกรรมชุดเผยแพร่สาธารณะ (สถานะ <strong className="text-amber-400">Beta</strong>) เปิดเผยเพื่อการศึกษาและให้โรงเรียน สภานักเรียน ชมรมถ่ายภาพ และองค์กรไม่แสวงหากำไรนำไปใช้งานต่อยอดได้ฟรี ภายใต้สัญญาอนุญาต{" "}
                <strong className="text-[var(--text-primary)]">{oss.licenseName}</strong> (รูปแบบ{" "}
                <strong className="text-[var(--text-primary)]">Source-Available</strong> — ไม่ใช่ Open-Source แบบ OSI ที่เปิดให้ใช้เชิงพาณิชย์ได้เสรี)
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            href={oss.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--accent-purple-hover)]"
          >
            <GitHubIcon className="h-4 w-4" />
            <span>เปิดดูซอร์สโค้ดบน GitHub</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>
          <a
            href={`${oss.repoUrl}/blob/main/ARCHITECTURE.md`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <BookOpen className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>อ่านคู่มือสถาปัตยกรรม (ARCHITECTURE.md)</span>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </a>
          <a
            href={`${oss.repoUrl}/releases`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <FileCode2 className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>ดู Release & Changelog</span>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </a>
          <a
            href={oss.licenseUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <Scale className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>ดูไฟล์ LICENSE บน GitHub</span>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </a>
        </div>
      </section>

      {/* Beta Version & Cross-Environment Warning Banner */}
      <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 md:p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-amber-300">
                คำเตือนสถานะเวอร์ชันเบต้า ({oss.releaseTag} — Beta Notice)
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-primary)]">
              ชุดซอร์สโค้ดสาธารณะเวอร์ชันนี้ยังอยู่ในช่วง <strong>ทดสอบเบต้า (Beta)</strong> อาจยังพบข้อผิดพลาด (Bugs) พฤติกรรมที่ไม่คาดคิด หรือความขัดข้องระหว่างการติดตั้งและการทำงานจริงในสภาพแวดล้อมที่แตกต่างกันออกไป เช่น:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong>ความแตกต่างของระบบปฏิบัติการและฮาร์ดแวร์:</strong> เวอร์ชันของ Linux/Windows/macOS, Docker Engine/Compose, สิทธิ์ไฟล์ (UID/GID <code className="text-[var(--text-primary)]">10101</code>), ไดรเวอร์ NVIDIA CUDA / Container Toolkit (หรือโหมด CPU Fallback) รวมถึงโครงสร้างดิสก์ SSD/HDD ที่แต่ละเครื่องตั้งค่าไม่เหมือนกัน
              </li>
              <li>
                <strong>เครือข่ายและ Reverse Proxy:</strong> การตั้งค่า Cloudflare Tunnel, SSL/TLS, Nginx Upstream, โดเมนย่อย (Public / Admin / Image CDN) และ Google OAuth Redirect URI ต้องปรับให้ตรงกับสภาพแวดล้อมปลายทางทั้งหมด
              </li>
              <li>
                <strong>คำแนะนำก่อนใช้งานจริง:</strong> ควรทดสอบติดตั้งในสภาพแวดล้อมทดลอง (Staging) และสำรองฐานข้อมูล/ไฟล์ภาพอย่างสม่ำเสมอ ซอฟต์แวร์นี้เผยแพร่ตามสภาพจริง (<strong>&quot;AS IS&quot;</strong>) โดยไม่มีการรับประกันความเสียหายหรือความต่อเนื่องในการให้บริการ หากพบปัญหาสามารถแจ้งผ่าน GitHub Issues ได้ทันที
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Explicit Legal Clarification: Source-Available vs OSI Open Source */}
      <section className="rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-5 md:p-6">
        <div className="flex items-start gap-3">
          <Scale className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              คำชี้แจงสำคัญทางกฎหมาย: ซอฟต์แวร์นี้เป็น &quot;Source-Available&quot; ไม่ใช่ Open-Source เต็มรูปแบบตามนิยาม OSI
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              แม้จะเปิดเผยซอร์สโค้ดให้เข้าถึงและนำไปติดตั้งใช้งานได้สาธารณะบน GitHub แต่สัญญาอนุญาต{" "}
              <strong className="text-[var(--text-primary)]">{oss.licenseName}</strong> มีข้อกำหนด{" "}
              <strong className="text-[var(--accent-rose)]">จำกัดไม่ให้ใช้งานในเชิงพาณิชย์ (Non-Commercial Restriction)</strong>{" "}
              ดังนั้นในทางกฎหมายและมาตรฐานสากลจึงจัดเป็นซอฟต์แวร์ประเภท{" "}
              <strong className="text-[var(--text-primary)]">Source-Available (เปิดเผยโค้ดภายใต้เงื่อนไขจำกัด)</strong>{" "}
              <em>ไม่ใช่</em> Open-Source ตามนิยามของ Open Source Initiative (OSI Definition ข้อ 6: ห้ามเลือกปฏิบัติต่อวัตถุประสงค์การใช้งานเชิงพาณิชย์) เช่นเดียวกับ MIT, Apache 2.0 หรือ GPL
            </p>
            <div className="grid grid-cols-1 gap-3 pt-1 text-xs leading-relaxed text-[var(--text-secondary)] md:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                <p className="font-semibold text-emerald-400">1. ทำอะไรได้บ้าง (Non-Commercial)</p>
                <p className="mt-1">
                  อ่านโค้ด ศึกษา วิจัย ดัดแปลง ส่ง Pull Request และติดตั้งใช้งานจริงฟรีสำหรับบุคคลทั่วไป โรงเรียน สภานักเรียน มหาวิทยาลัย ชมรม มูลนิธิ และองค์กรไม่แสวงหากำไร
                </p>
              </div>
              <div className="rounded-xl border border-[var(--accent-rose)]/25 bg-[var(--accent-rose)]/5 p-3.5">
                <p className="font-semibold text-[var(--accent-rose)]">2. สิ่งที่เข้าข่ายเชิงพาณิชย์ (ห้ามโดยไม่มีไลเซนส์)</p>
                <p className="mt-1">
                  ห้ามนำไปเปิดให้บริการเช่า/SaaS เก็บเงิน, ขายต่อซอร์สโค้ดหรือแพ็กเกจติดตั้ง, ใช้ในธุรกิจรับถ่ายภาพ/สตูดิโอ/เอเจนซีเพื่อส่งงานลูกค้าที่มีค่าตอบแทน หรือใช้ในบริษัทเอกชนเพื่อผลประโยชน์ทางธุรกิจ
                </p>
              </div>
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3.5">
                <p className="font-semibold text-[var(--text-primary)]">3. ข้อผูกพันเมื่อนำไปใช้งาน</p>
                <p className="mt-1">
                  ต้องคงไฟล์ <code className="text-[var(--text-primary)]">LICENSE</code> และข้อความลิขสิทธิ์ (Copyright Header) เดิมไว้ทุกไฟล์ ห้ามแอบอ้างเป็นเจ้าของผลงาน และหากละเมิดเงื่อนไขสิทธิ์การใช้งานจะสิ้นสุดลงทันที
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Permitted vs Prohibited 2-Column Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className="rounded-2xl border border-emerald-500/25 bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <h2>สิ่งที่อนุญาตให้ใช้งานได้ฟรี (Permitted)</h2>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>ศึกษาโครงสร้างซอร์สโค้ด อ่านเอกสารประกอบ และนำไปใช้เป็นกรณีศึกษาด้านวิศวกรรมซอฟต์แวร์</li>
            <li>นำไปติดตั้ง ปรับแต่ง และเปิดใช้งานจริงสำหรับ <strong>โรงเรียน สภานักเรียน มหาวิทยาลัย ชมรมถ่ายภาพ และองค์กรไม่แสวงหากำไร</strong> โดยไม่มีค่าใช้จ่าย</li>
            <li>แจกจ่ายหรือพัฒนาต่อยอดเพื่อวัตถุประสงค์ที่ไม่ใช่เชิงพาณิชย์ โดยต้องคงข้อความลิขสิทธิ์และเครดิตเจ้าของผลงานไว้ครบถ้วน</li>
          </ul>
        </article>

        <article className="rounded-2xl border border-[var(--accent-rose)]/30 bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ShieldAlert className="h-4 w-4 text-[var(--accent-rose)]" />
            <h2>ข้อจำกัดและสิ่งที่ห้าม (Non-Commercial Only)</h2>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong>ลิขสิทธิ์เป็นของเจ้าของผลงานแต่เพียงผู้เดียว:</strong>{" "}
              {oss.authorName} ({oss.authorBrand}) ถือครองลิขสิทธิ์ซอร์สโค้ดทั้งหมดแต่เพียงผู้เดียว
            </li>
            <li>
              <strong>ห้ามใช้ในเชิงพาณิชย์เด็ดขาด:</strong> ห้ามนำไปขายต่อ ให้เช่า เปิดบริการเก็บเงิน หรือนำไปใช้ในบริษัท/ธุรกิจเพื่อแสวงหากำไรโดยไม่ได้รับใบอนุญาตเชิงพาณิชย์เป็นลายลักษณ์อักษร
            </li>
            <li>ห้ามลบหรือดัดแปลงข้อความลิขสิทธิ์ (Copyright Header) และไฟล์ <code className="text-[var(--text-primary)]">LICENSE</code> ออกจากซอร์สโค้ด</li>
          </ul>
        </article>
      </section>

      {/* What's Inside the Open-Source Release & Security Note */}
      <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-purple)]" />
          <h2>ความโปร่งใสและความปลอดภัยของชุดเผยแพร่สาธารณะ</h2>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 text-xs leading-relaxed text-[var(--text-secondary)] sm:grid-cols-2">
          <div className="rounded-xl bg-[var(--surface-subtle)] p-3.5">
            <p className="font-semibold text-[var(--text-primary)]">ครบทุกความสามารถหลักของแพลตฟอร์ม</p>
            <p className="mt-1">
              รวมระบบแกลเลอรี่ความเร็วสูง, AI ค้นหาใบหน้าแบบ PDPA Opt-in, การ์ด IG Story พร้อม QR Code, Year-End Wrapped, สุ่มความทรงจำ, แจ้งเตือนเมื่อลงรูป, อัปโหลดไฟล์ .ZIP แบบแบ่งชิ้น และศูนย์สุขภาพระบบพร้อมคลัง Log 90 วัน
            </p>
          </div>
          <div className="rounded-xl bg-[var(--surface-subtle)] p-3.5">
            <p className="font-semibold text-[var(--text-primary)]">แยกคลังโค้ดและคัดกรองข้อมูลจริงออก 100%</p>
            <p className="mt-1">
              ชุดเผยแพร่บน GitHub แยกออกจากระบบใช้งานจริงโดยสมบูรณ์ ไม่มีรหัสผ่าน ข้อมูลนักเรียน ภาพถ่ายจริง หรือค่าตั้งค่าเซิร์ฟเวอร์จริงติดออกไป พร้อมไฟล์ <code className="text-[var(--text-primary)]">README.md</code> อธิบายทุกโฟลเดอร์อย่างละเอียด
            </p>
          </div>
        </div>
        {isAdmin && (
          <p className="mt-3 text-[11px] text-[var(--text-muted)]">
            หมายเหตุสำหรับทีมแอดมิน: หน้านี้เชื่อมโยงไปยังคลังเผยแพร่สาธารณะ (<code className="text-[var(--text-primary)]">Choke7850/Opensource-release-sc-gallery</code>) ซึ่งแยกต่างหากจากเซิร์ฟเวอร์และฐานข้อมูลใช้งานจริงของโรงเรียน
          </p>
        )}
      </section>

      {/* Expandable License Text */}
      <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Scale className="h-4 w-4 text-[var(--accent-purple)]" />
            <h2>สาระสำคัญสัญญาอนุญาต ({oss.licenseName})</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowFullLicense((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span>{showFullLicense ? "ซ่อนข้อความสัญญาอนุญาต" : "อ่านข้อความสัญญาอนุญาต"}</span>
            {showFullLicense ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
        {showFullLicense && (
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {POLYFORM_TEXT}
          </pre>
        )}
      </section>

      {/* Author & Commercial Licensing Contact */}
      <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <UserCheck className="h-4 w-4 text-[var(--accent-purple)]" />
          <h2>เจ้าของลิขสิทธิ์และช่องทางติดต่องาน / ขอใบอนุญาตเชิงพาณิชย์</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          พัฒนาและถือครองลิขสิทธิ์โดย <strong className="text-[var(--text-primary)]">{oss.authorName}</strong> —{" "}
          <strong className="text-[var(--text-primary)]">{oss.authorBrand}</strong> หากองค์กรหรือบริษัทต้องการขอใบอนุญาตใช้งานเชิงพาณิชย์ (Commercial License) จ้างพัฒนา หรือสอบถามทางเทคนิค สามารถติดต่อได้โดยตรงทุกช่องทางด้านล่าง:
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <a
            href={`mailto:${oss.authorEmail}`}
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--accent-purple-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-purple-text)] transition-opacity hover:opacity-90"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">{oss.authorEmail}</span>
            </span>
          </a>

          <a
            href={`mailto:${oss.authorOrgEmail}`}
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">{oss.authorOrgEmail}</span>
            </span>
          </a>

          <a
            href={oss.authorGithubUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <GitHubIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">GitHub ({oss.authorGithubHandle})</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>

          <a
            href={oss.authorWebsitePrimary}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">www.toolscenter.co</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>

          <a
            href={oss.authorWebsiteSecondary}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
              <span className="truncate">www.toolscenter.site</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>

          <a
            href={oss.authorFastworkUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Briefcase className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate">Fastwork (ติดต่องาน)</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>

          <a
            href={oss.authorInstagramUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="font-semibold text-[var(--accent-rose)]">IG</span>
              <span className="truncate">ส่วนตัวติดต่องาน ({oss.authorInstagramHandle})</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>

          <a
            href={oss.authorOrgInstagramUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="font-semibold text-[var(--accent-purple)]">IG</span>
              <span className="truncate">ToolsCenter ({oss.authorOrgInstagramHandle})</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </a>
        </div>
      </section>
    </div>
  );
}

/**
 * Dedicated Open-Source Showcase Card for the Admin Overview Dashboard (/admin).
 */
export function AdminOpenSourceBox() {
  const oss = APP_META.opensource;

  return (
    <section className="rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                ชุดเผยแพร่ซอร์สโค้ด (Source-Available) & สัญญาอนุญาต
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                {oss.releaseTag} • BETA
              </span>
              <span className="rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                {oss.licenseShort}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              ชุดซอร์สโค้ดสาธารณะสถานะ <strong className="text-amber-400">Beta</strong> (คัดกรองข้อมูลโรงเรียนออก 100%) เผยแพร่แบบ <strong>Source-Available</strong> (ไม่ใช่ OSI Open-Source — ห้ามใช้ในเชิงพาณิชย์โดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษร) เปิดให้สถาบันการศึกษาและองค์กรไม่แสวงหากำไรนำไปศึกษาและใช้งานฟรี • เจ้าของลิขสิทธิ์: <strong className="text-[var(--text-primary)]">{oss.authorName}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={oss.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            <span>เปิด GitHub</span>
            <ExternalLink className="h-3 w-3 opacity-80" />
          </a>
          <Link
            href="/admin/opensource"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            <Scale className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
            <span>อ่านรายละเอียดไลเซนส์</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
