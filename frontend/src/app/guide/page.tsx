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

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Download,
  Flag,
  Flame,
  Hand,
  Keyboard,
  Monitor,
  MousePointerClick,
  ScanFace,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { openAiFaceModal, openUiSettingsModal } from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

const PC_SHORTCUTS = [
  { keys: ["←", "→"], desc: "เลื่อนดูรูปก่อนหน้า / รูปถัดไป ขณะเปิดดูภาพเต็มจอ (Lightbox)" },
  { keys: ["+", "-"], desc: "ซูมเข้า / ซูมออก ทีละระดับเมื่อเปิดภาพเต็มจอ" },
  { keys: ["0"], desc: "รีเซ็ตการซูมกลับขนาดพอดีหน้าจอทันที" },
  { keys: ["Space", "S"], desc: "ติ๊กเลือก / ยกเลิกการเลือกรูปปัจจุบันเข้าชุดดาวน์โหลด ZIP" },
  { keys: ["Esc"], desc: "ปิดหน้าต่างดูภาพเต็มจอ, หน้าต่างแชร์ หรือเมนูที่เปิดอยู่" },
  { keys: ["คลิกขวาที่รูป"], desc: "เปิดเมนูด่วนสำหรับภาพนั้น (ดาวน์โหลดต้นฉบับ / เปิดหน้าเต็ม / คัดลอกลิงก์)" },
  { keys: ["คลิกขวาพื้นที่ว่าง"], desc: "เปิดเมนูด่วนทั้งเว็บ (AI หารูปตัวเอง / สุ่มรูป / โปรไฟล์ / ตั้งค่า / สลับธีม)" },
  { keys: ["คลิกลากคลุม"], desc: "เข้าโหมด 'เลือก' แล้วคลิกลากเมาส์คลุมหลายรูปพร้อมกันเพื่อโหลดเป็นไฟล์ .ZIP" },
];

const MOBILE_GESTURES = [
  { title: "ปัดซ้าย / ปัดขวา", desc: "เลื่อนเปลี่ยนรูปภาพต่อเนื่องแบบลื่นไหลเหมือนแอปแกลเลอรี่บนมือถือ" },
  { title: "แตะ 2 ครั้ง (Double-Tap)", desc: "ซูมเข้าตรงจุดที่แตะทันที และแตะอีก 2 ครั้งเพื่อย่อกลับปกติ" },
  { title: "ถ่างสองนิ้ว (Pinch-to-Zoom)", desc: "ซูมดูรายละเอียดภาพได้อิสระโดยไม่ทำให้หน้าเว็บซูมเพี้ยน" },
  { title: "กดค้าง 0.25 วิ แล้วลากนิ้ว", desc: "เลือกหลายรูปต่อเนื่องแบบ Samsung Gallery เพื่อดาวน์โหลดพร้อมกันเป็นชุด .ZIP" },
  { title: "ลากแถบด้านบนของหน้าต่างลง", desc: "ปัดปิดหน้าต่างตั้งค่า ตัวกรอง หรือการ์ดแชร์ได้ด้วยมือเดียว" },
  { title: "กดค้างที่ปุ่มลอย AI แล้วลาก", desc: "ย้ายปุ่ม 'AI หารูปตัวเอง' ไปวางขอบซ้ายหรือขอบขวาตำแหน่งไหนของจอก็ได้" },
];

export default function UserManualPage() {
  const [deviceTab, setDeviceTab] = useState<"mobile" | "pc">("mobile");

  return (
    <div className="min-h-dvh bg-transparent pb-28">
      {/* Top Bar */}
      <header className="sticky top-[3px] z-40 mx-auto max-w-5xl px-3 pt-2.5 md:px-4">
        <div className="liquid-glass flex h-12 items-center justify-between rounded-full px-3.5 md:h-14 md:px-4">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] md:h-9 md:w-9"
              aria-label="กลับหน้าแกลเลอรี่"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
              คู่มือการใช้งาน คีย์ลัด และฟีเจอร์ทั้งหมด
            </span>
          </div>
          <ThemeToggleButton className="h-8 w-8 bg-[var(--surface-subtle)] text-[var(--text-primary)] md:h-9 md:w-9" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-6 md:pt-8">
        {/* Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-6 md:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--accent-purple)] to-indigo-500 text-white shadow-lg shadow-purple-500/20">
                <BookOpen className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] md:text-2xl">
                  คู่มือการใช้งาน SC Photo Gallery ฉบับสมบูรณ์
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
                  รวมวิธีใช้งานทุกฟีเจอร์ ท่าทางนิ้วบนมือถือ คีย์ลัดบนคอมพิวเตอร์ การค้นหารูปด้วย AI และวิธีแต่งการ์ด IG Story แบบละเอียดที่สุด
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openAiFaceModal()}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
            >
              <ScanFace className="h-4 w-4" />
              <span>ลองใช้ AI หารูปตัวเอง</span>
            </button>
            <button
              type="button"
              onClick={() => openUiSettingsModal()}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--accent-purple)]" />
              <span>ตั้งค่าขนาดตัวอักษร & ปุ่มลอย</span>
            </button>
            <Link
              href="/privacy"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>อ่านนโยบาย PDPA</span>
            </Link>
          </div>
        </motion.section>

        {/* Interactive Animated Demos: Mobile vs PC */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)] md:text-base">
                ท่าทางนิ้วบนมือถือ และ คีย์ลัดบนคอมพิวเตอร์ (PC)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                สลับดูวิธีควบคุมและภาพเคลื่อนไหวตัวอย่างตามอุปกรณ์ที่คุณใช้งาน
              </p>
            </div>

            <div className="inline-flex rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setDeviceTab("mobile")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold transition-colors",
                  deviceTab === "mobile"
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>มือถือ (Touch)</span>
              </button>
              <button
                type="button"
                onClick={() => setDeviceTab("pc")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold transition-colors",
                  deviceTab === "pc"
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>คอมพิวเตอร์ (PC)</span>
              </button>
            </div>
          </div>

          {deviceTab === "mobile" ? (
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Animated Mobile Gesture Demo */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-5 lg:col-span-5">
                <div className="relative h-56 w-36 overflow-hidden rounded-[26px] border-2 border-[var(--hairline)] bg-[#0c0c12] p-2.5 shadow-xl">
                  <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />
                  {/* Animated Swiping Photo Card */}
                  <motion.div
                    animate={{ x: [0, -28, 0, 28, 0], scale: [1, 1, 1.18, 1, 1] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                    className="flex h-36 w-full flex-col items-center justify-center rounded-xl bg-gradient-to-br from-purple-600/80 to-indigo-600/80 text-white"
                  >
                    <ZoomIn className="h-6 w-6 opacity-90" />
                    <span className="mt-1 text-[10px] font-semibold">ปัดข้าง / ซูมภาพ</span>
                  </motion.div>
                  {/* Animated Touch Indicator */}
                  <motion.div
                    animate={{ x: [18, -18, 0, 18], opacity: [0.4, 1, 0.9, 0.4] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute right-8 bottom-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-sm"
                  >
                    <Hand className="h-4 w-4" />
                  </motion.div>
                  {/* Animated Floating AI Pill */}
                  <motion.div
                    animate={{ x: [0, -48, 0] }}
                    transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute right-2 bottom-2.5 rounded-full bg-[var(--accent-purple)] px-2 py-0.5 text-[8px] font-bold text-white shadow"
                  >
                    AI ลากได้
                  </motion.div>
                </div>
                <p className="mt-3 text-center text-[11px] text-[var(--text-secondary)]">
                  รองรับการปัดซ้าย-ขวา ซูมสองนิ้ว และลากย้ายปุ่ม AI อิสระ
                </p>
              </div>

              {/* Mobile Gestures List */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7">
                {MOBILE_GESTURES.map((g) => (
                  <div
                    key={g.title}
                    className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/60 p-3.5"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{g.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {g.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Animated PC Keyboard & Right-Click Demo */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-5 lg:col-span-5">
                <div className="w-full max-w-[240px] space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    {["←", "→", "+", "-", "Esc"].map((k, idx) => (
                      <motion.span
                        key={k}
                        animate={{ y: [0, -4, 0], scale: [1, 1.08, 1] }}
                        transition={{
                          duration: 2.2,
                          delay: idx * 0.35,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-[var(--accent-purple)]/40 bg-[var(--surface)] px-2 font-mono text-xs font-bold text-[var(--text-primary)] shadow"
                      >
                        {k}
                      </motion.span>
                    ))}
                  </div>
                  <motion.div
                    animate={{ opacity: [0.65, 1, 0.65], scale: [0.98, 1.02, 0.98] }}
                    transition={{ duration: 2.8, repeat: Infinity }}
                    className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-3 text-[11px] shadow-lg"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--accent-purple-text)]">
                      <MousePointerClick className="h-3.5 w-3.5" />
                      <span>เมนูคลิกขวาบน PC</span>
                    </div>
                    <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                      คลิกขวาได้ทุกจุดเพื่อโหลดรูป คัดลอกลิงก์ เปิด AI หรือสลับโหมดสี
                    </p>
                  </motion.div>
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <Keyboard className="h-3.5 w-3.5 text-[var(--accent-purple)]" />
                  <span>ใช้งานร่วมกับคีย์บอร์ดและเมาส์ได้เต็มรูปแบบ</span>
                </p>
              </div>

              {/* PC Shortcuts Table */}
              <div className="space-y-2 lg:col-span-7">
                {PC_SHORTCUTS.map((s) => (
                  <div
                    key={s.desc}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/60 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-[var(--text-secondary)]">{s.desc}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {s.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Detailed Step-by-Step Guides for ALL Features */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* 1. AI Face Search */}
          <article className="rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <ScanFace className="h-4 w-4 text-[var(--accent-purple)]" />
              <h3>1. ค้นหารูปตัวเองด้วย AI (ระบบ Face-Lock)</h3>
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>แตะปุ่มลอย <strong>AI หารูปตัวเอง</strong> (ลากย้ายมุมจอได้) หรือเปิดจากเมนูโปรไฟล์</li>
              <li>เข้าสู่ระบบด้วยอีเมลโรงเรียน (<code className="text-[var(--text-primary)]">@school.example.edu</code>) และยืนยันเงื่อนไข PDPA ทั้ง 3 ข้อ</li>
              <li>อัปโหลดรูปหน้าตรงของตนเองครั้งแรก ระบบจะล็อกเป็นใบหน้าหลักประจำบัญชี (1 บัญชี = 1 ใบหน้า) และลบรูปเซลฟี่ทิ้งทันที</li>
              <li>ครั้งถัดไปกด <strong>ค้นหารูปของฉันทันที</strong> ได้ไม่จำกัดครั้ง</li>
              <li>
                <strong>กฎความปลอดภัย:</strong> เปลี่ยนรูปใบหน้าได้ไม่เกิน <strong>1 ครั้ง/สัปดาห์</strong> และ <strong>2 ครั้ง/30 วัน</strong> ห้ามนำรูปบุคคลอื่นมาใช้งาน หากตรวจพบไม่ใช่หน้าเจ้าของบัญชีเกิน <strong>4 ครั้ง</strong> ระบบจะระงับสิทธิ์ AI ถาวร
              </li>
            </ol>
          </article>

          {/* 2. IG Story Card Studio */}
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <InstagramIcon className="h-4 w-4 text-[var(--accent-rose)]" />
              <h3>2. แต่งการ์ดแชร์ลง IG Story Studio (9:16)</h3>
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>แตะเปิดภาพที่ต้องการ แล้วกดปุ่ม <strong>IG Story</strong> ด้านล่าง</li>
              <li>เลือก <strong>10 เทมเพลต</strong> (กระจกม่วง, คลีนสว่าง, เต็มจอมืด, โพลารอยด์, ฟิล์ม 35mm, พาสเทลชมพู/ฟ้า, ซันเซ็ต, ไซเบอร์ หรือปรับสีเอง)</li>
              <li>เปิดแท็บ <strong>สติกเกอร์</strong> เพื่อแปะอิโมจิหรือป้ายคำ แล้วลากวาง ย่อ-ขยาย หรือหมุนบนรูปตัวอย่างได้อิสระ</li>
              <li>เปิดแท็บ <strong>ปรับแต่งเอง</strong> เพื่อพิมพ์แคปชัน ปรับสีพื้นหลัง มุมโค้ง และเปิด/ปิด QR Code หรือเครดิตช่างภาพ</li>
              <li>กด <strong>แชร์ลง IG Story</strong> หรือ <strong>บันทึกรูป PNG</strong> ความละเอียดเต็ม 1080×1920</li>
            </ol>
          </article>

          {/* 3. Wrapped, Shuffle & Trending */}
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Award className="h-4 w-4 text-[var(--accent-purple)]" />
              <h3>3. Year-End Wrapped, สุ่มรูป และภาพมาแรง</h3>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong>Year-End Wrapped:</strong> ล็อกอิน <code className="text-[var(--text-primary)]">@school.example.edu</code> → เมนูโปรไฟล์ → <strong>Year-End Wrapped ของฉัน</strong> ดูสรุปสถิติส่วนตัว 5 สไลด์พร้อมการ์ดแชร์
              </li>
              <li>
                <strong>สุ่มรูป (Shuffle):</strong> กดปุ่ม <Shuffle className="inline h-3 w-3" /> <strong>สุ่มรูป</strong> ด้านบนแกลเลอรี่เพื่อไถดูภาพสุ่มจากทุกกิจกรรมในอดีต
              </li>
              <li>
                <strong>มาแรง & ถูกใจสูงสุด:</strong> กดปุ่ม <Flame className="inline h-3 w-3" /> <strong>มาแรง</strong> หรือ <strong>ถูกใจสูงสุด</strong> เพื่อดูภาพยอดนิยม
              </li>
            </ul>
          </article>

          {/* 4. Event Drop Alerts & Downloads */}
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Bell className="h-4 w-4 text-[var(--accent-purple)]" />
              <h3>4. เตือนเมื่อลงรูป, ดาวน์โหลด ZIP และจำตำแหน่ง</h3>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong>เตือนฉันเมื่อลงรูป:</strong> เข้าหน้า <Link href="/events" className="text-[var(--accent-purple)] underline">รวมกิจกรรม</Link> กดปุ่มรอแจ้งเตือนในงานที่ขึ้น Coming Soon ระบบจะส่งกระดิ่งและอีเมลทันทีเมื่อช่างภาพลงรูป
              </li>
              <li>
                <strong>ดาวน์โหลดหลายรูปเป็น .ZIP:</strong> กดปุ่ม <strong>เลือก</strong> → ติ๊กหรือลากคลุมรูปที่ต้องการ → กด <Download className="inline h-3 w-3" /> <strong>ดาวน์โหลด ZIP</strong> ได้ไฟล์ต้นฉบับเต็มความละเอียด
              </li>
              <li>
                <strong>จำตำแหน่งอัตโนมัติ & ดูงานอื่นต่อ:</strong> สลับหน้าไปมาแล้วกดกลับจะคืนจุดเดิมทันที และเลื่อนสุดหน้าสามารถเลือกดึงรูปจากกิจกรรมอื่นมาต่อท้ายได้เลย
              </li>
            </ul>
          </article>

          {/* 5. Display Settings & Personalization */}
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-4 w-4 text-[var(--accent-purple)]" />
              <h3>5. ตั้งค่าการแสดงผล ขนาดตัวอักษร และปุ่มลอย</h3>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              เปิดเมนูโปรไฟล์มุมขวาบน (หรือคลิกขวาบน PC) → เลือก <strong>ตั้งค่าการแสดงผล & ปุ่มลอย</strong> เพื่อเปิด/ซ่อนปุ่มลอย AI, ย้ายตำแหน่งมุมจอ, ปรับขนาดปุ่ม (เล็ก/กลาง/ใหญ่) และปรับขนาดตัวอักษรทั้งเว็บไซต์ให้อ่านสบายตาที่สุด
            </p>
          </article>

          {/* 6. PDPA Takedown */}
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Flag className="h-4 w-4 text-[var(--accent-rose)]" />
              <h3>6. การแจ้งขอลบภาพถ่าย (PDPA Takedown)</h3>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              หากไม่ประสงค์ให้เผยแพร่ภาพที่มีท่านปรากฏอยู่ แตะเปิดภาพนั้น → กดปุ่ม <strong>แจ้งขอลบรูป (PDPA)</strong> → ล็อกอินด้วย <code className="text-[var(--text-primary)]">@school.example.edu</code> → ระบุเหตุผลและส่งคำร้อง พร้อมติดตามสถานะได้ที่หน้า{" "}
              <Link href="/my-reports" className="text-[var(--accent-purple)] underline">
                คำร้องขอลบรูปของฉัน
              </Link>
            </p>
          </article>
        </section>

        {/* Bottom CTA */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Sparkles className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>พร้อมใช้งานแล้ว กลับไปค้นหาและดาวน์โหลดภาพความทรงจำได้เลย</span>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <span>กลับหน้าแกลเลอรี่หลัก</span>
          </Link>
        </section>
      </main>
    </div>
  );
}
