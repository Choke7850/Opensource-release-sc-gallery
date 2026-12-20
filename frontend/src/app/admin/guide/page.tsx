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
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Flag,
  HardDrive,
  Images,
  Link2,
  Monitor,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trophy,
  UploadCloud,
  Users,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

type RoleFilter = "all" | "photographer" | "admin" | "super_admin";

interface WorkflowCardDef {
  title: string;
  href: string;
  minRole: "photographer" | "admin" | "super_admin";
  icon: typeof UploadCloud;
  accent: string;
  summary: string;
  bullets: string[];
}

const WORKFLOW_CARDS: WorkflowCardDef[] = [
  {
    title: "อัปโหลดภาพ & Single-Copy Dedup",
    href: "/admin/upload",
    minRole: "photographer",
    icon: UploadCloud,
    accent: "from-purple-500/20 to-indigo-500/10 border-purple-500/35",
    summary: "อัปโหลดชุดภาพความเร็วสูงด้วย GPU CUDA/nvJPEG + เก็บไฟล์ต้นฉบับชุดเดียวแต่แสดงได้หลายอัลบั้ม",
    bullets: [
      "เช็คภาพซ้ำเฉพาะในอัลบั้มเดียวกัน ไม่บล็อกเมื่อต้องการนำภาพไปแสดงในงาน/อัลบั้มอื่น",
      "รองรับอัปโหลดไฟล์ .ZIP ไม่จำกัดขนาด (แบ่งส่ง 32 MB + ต่อจากจุดเดิมสำหรับ Super Admin)",
      "ย่อภาพ WebP ผ่าน GPU NVIDIA CUDA GPU โดยไม่ดึง CPU หลักของเซิร์ฟเวอร์",
    ],
  },
  {
    title: "ลิงก์รับรูปภายนอก & ตรวจรับ",
    href: "/admin/submissions",
    minRole: "admin",
    icon: Link2,
    accent: "from-sky-500/20 to-cyan-500/10 border-sky-500/35",
    summary: "สร้างลิงก์ให้ตากล้องภายนอกหรือชมรมส่งภาพเข้ามาให้สภาตรวจรับและเผยแพร่",
    bullets: [
      "มีจุดแดงแจ้งเตือนบนแถบเมนูซ้ายทันทีเมื่อมีภาพรอตรวจสอบ",
      "อนุมัติแล้วภาพจะเข้าคิว GPU และติดเครดิตผู้ส่งให้อัตโนมัติ",
    ],
  },
  {
    title: "AI บริบท 300+ หมวด & โหมดผู้พัฒนาใบหน้า",
    href: "/admin/ai",
    minRole: "admin",
    icon: Sparkles,
    accent: "from-fuchsia-500/20 to-purple-500/10 border-fuchsia-500/35",
    summary: "จัดหมวดหมู่ละเอียดกว่า 300 หมวดหมู่พร้อม AI สร้างหมวดใหม่อัตโนมัติ และควบคุมโหมดค้นหาใบหน้า",
    bullets: [
      "สั่ง 'จัดหมวดหมู่ใหม่ทั้งคลัง' ด้วย GPU FP16 Batch ได้ในคลิกเดียว",
      "สวิตช์ 'โหมดผู้พัฒนา AI ใบหน้า (30 หน้า/เดือน)' ปรับได้เฉพาะ 2 อีเมลระดับสูงเท่านั้น (council@ และ superadmin@)",
      "ดูคำค้นหายอดนิยม 20 อันดับ + ขยายดูทั้งหมดได้ที่หน้าแยก 'สถิติ & คำค้นหา AI'",
    ],
  },
  {
    title: "สุขภาพระบบ, GPU NVIDIA CUDA GPU & โหมดมอนิเตอร์",
    href: "/admin/health",
    minRole: "super_admin",
    icon: Activity,
    accent: "from-emerald-500/20 to-teal-500/10 border-emerald-500/35",
    summary: "เฝ้าระวัง Container CPU/RAM จริง, การ์ดจอ NVML, ทราฟฟิก RX/TX และเปิด-ปิดโหมดมอนิเตอร์ 0 DB",
    bullets: [
      "ค่าเริ่มต้นแสดงกราฟ 1 ชั่วโมง แยกชัดเจนทั้งฝั่งรับเข้า (RX) และส่งออก (TX)",
      "สวิตช์โหมดมอนิเตอร์ (ด้านบน/แถบข้าง) สำหรับบัญชีสภา เปิด-ปิดได้ตลอดเวลา (เมื่อเปิดจะใช้ 0 DB Query)",
      "ติดตาม SSD Hot Cache (30/90 วัน) และคิวฐานข้อมูล Connection Pool 300 ช่อง",
    ],
  },
  {
    title: "รางวัลนักเรียน & อันดับช่างภาพอัปโหลด",
    href: "/admin/rewards",
    minRole: "admin",
    icon: Trophy,
    accent: "from-amber-500/20 to-orange-500/10 border-amber-500/35",
    summary: "ดูสถิติการปลดล็อกรางวัลทั้ง 24 เหรียญ, ความหายาก % และตารางรางวัลช่างภาพมากที่สุด → น้อยที่สุด",
    bullets: [
      "ช่างภาพและแอดมินทุกคนสามารถเข้าไปกดแชร์การ์ดรางวัลของตนลง IG Story ได้ที่ /rewards",
      "เก็บสถิติผู้พิชิตรางวัล Top 30 และเปอร์เซ็นต์ผู้ได้รับแต่ละเหรียญแบบเรียลไทม์",
    ],
  },
  {
    title: "คำร้องขอลบรูป (PDPA) & จัดการรูปภาพ",
    href: "/admin/takedowns",
    minRole: "admin",
    icon: Flag,
    accent: "from-rose-500/20 to-pink-500/10 border-rose-500/35",
    summary: "ตรวจสอบคำร้องขอลบภาพจากนักเรียน ซ่อนภาพทันที หรือกู้คืนภาพจากคลังอย่างปลอดภัย",
    bullets: [
      "ระบบ Single-Copy Reference Counting รับประกันว่าจะลบไฟล์จริงบนดิสก์ก็ต่อเมื่อไม่มีอัลบั้มอื่นใช้งานแล้ว",
      "ทุกการอนุมัติ/ปฏิเสธจะบันทึกใน Audit Logs พร้อมส่งแจ้งเตือนกลับหานักเรียน",
    ],
  },
];

const PERMISSION_MATRIX: {
  feature: string;
  superAdmin: string;
  admin: string;
  photographer: string;
  student: string;
}[] = [
  {
    feature: "เข้าชม / ค้นหา AI / โหลดรูป & .ZIP / สะสมรางวัล",
    superAdmin: "ได้",
    admin: "ได้",
    photographer: "ได้",
    student: "ได้ (รวมผู้เยี่ยมชม 15 วัน)",
  },
  {
    feature: "สร้าง / แก้ไขอีเวนต์และอัลบั้มกิจกรรม",
    superAdmin: "ได้ทั้งหมด",
    admin: "ได้ทั้งหมด",
    photographer: "สร้าง/แก้ไขได้",
    student: "ไม่ได้",
  },
  {
    feature: "อัปโหลดรูปภาพชุดกิจกรรม + ใส่เครดิตช่างภาพ",
    superAdmin: "ไม่จำกัด + ZIP ใหญ่",
    admin: "สูงสุด 25 รูป / 30 วิ",
    photographer: "สูงสุด 25 รูป / 30 วิ",
    student: "ไม่ได้",
  },
  {
    feature: "ซ่อน / กู้คืน / ลบรูปถาวร",
    superAdmin: "ได้ทุกรูป",
    admin: "เฉพาะรูปของตน",
    photographer: "เฉพาะรูปของตน",
    student: "ไม่ได้",
  },
  {
    feature: "จัดการ AI บริบท 300+ หมวด & ดูสถิติ AI / รางวัล",
    superAdmin: "ได้ทั้งหมด",
    admin: "ได้ทั้งหมด",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "เปิด-ปิด โหมดผู้พัฒนา AI ใบหน้า (30 หน้า/เดือน)",
    superAdmin: "เฉพาะ 2 อีเมลหลัก",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "สลับโหมดมอนิเตอร์ประหยัดฐานข้อมูล (0 DB)",
    superAdmin: "บัญชีสภา/ระดับสูง",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "พิจารณาคำร้องขอลบรูป (PDPA) & ตรวจรับรูปภายนอก",
    superAdmin: "ได้ทั้งหมด",
    admin: "ได้ทั้งหมด",
    photographer: "ไม่ได้",
    student: "ส่งคำร้องได้",
  },
  {
    feature: "ดูสุขภาพระบบ GPU/RAM/RX-TX, คิว Worker & Audit Logs",
    superAdmin: "ได้ทั้งหมด",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
];

function renderCell(val: string) {
  if (val === "ไม่ได้") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2 py-0.5 text-[11px] font-medium text-rose-400">
        <XCircle className="h-3 w-3" />
        ไม่ได้
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
      <CheckCircle2 className="h-3 w-3" />
      {val}
    </span>
  );
}

export default function AdminGuidePage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const visibleCards = WORKFLOW_CARDS.filter((c) => {
    if (roleFilter === "all") return true;
    if (roleFilter === "photographer") return c.minRole === "photographer";
    if (roleFilter === "admin") return c.minRole === "photographer" || c.minRole === "admin";
    return true;
  });

  return (
    <div className="space-y-6 pb-10">
      {/* Modern Hero Header */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--accent-purple)]/35 bg-gradient-to-br from-[var(--surface)] via-[var(--surface)] to-purple-500/10 p-6">
        <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-purple-500/18 blur-3xl" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-bold text-[var(--accent-purple-text)]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>ADMIN OPERATIONS PLAYBOOK</span>
            </span>
            <h1 className="mt-2.5 text-2xl font-black tracking-tight text-[var(--text-primary)]">
              คู่มือการทำงานระบบหลังบ้าน & ตารางสิทธิ์ทีมงานสภา
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
              สรุปขั้นตอนการใช้งานทุกโมดูลในระบบหลังบ้าน ทั้งการอัปโหลดภาพผ่าน GPU, ระบบ AI 300+ หมวดหมู่, โหมดมอนิเตอร์ 0 DB, การตรวจรับรูปภายนอก และตารางเปรียบเทียบสิทธิ์แต่ละตำแหน่ง
            </p>
          </div>

          {/* Interactive Role Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-1.5">
            {(
              [
                { id: "all", label: "ทั้งหมด" },
                { id: "photographer", label: "ช่างภาพ" },
                { id: "admin", label: "แอดมินสภา" },
                { id: "super_admin", label: "ระดับสูง" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoleFilter(r.id)}
                className={cn(
                  "h-8 rounded-xl px-3 text-xs font-bold transition-all",
                  roleFilter === r.id
                    ? "bg-[var(--accent-purple)] text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Quick Highlights */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            icon: Cpu,
            title: "GPU CUDA Pipeline",
            desc: "ย่อภาพ & วิเคราะห์ AI รันบน NVIDIA NVIDIA CUDA GPU โดยตรง ไม่ดึง CPU หลัก",
            color: "text-emerald-400",
          },
          {
            icon: HardDrive,
            title: "Single-Copy + SSD Hot Cache",
            desc: "เก็บไฟล์ต้นฉบับ 1 ชุดลดพื้นที่ พร้อมดึงภาพยอดนิยม 30/90 วันขึ้น SSD อัตโนมัติ",
            color: "text-sky-400",
          },
          {
            icon: Monitor,
            title: "Monitor Mode (0 DB)",
            desc: "บัญชีสภาเปิด-ปิดโหมดมอนิเตอร์ได้ตลอดเวลา เพื่อเปิดหน้าจอทิ้งไว้ทั้งวันโดยไม่เปลือง DB",
            color: "text-amber-400",
          },
        ].map((item) => (
          <div
            key={item.title}
            className="flex items-start gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
          >
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)]">
              <item.icon className={cn("h-4 w-4", item.color)} />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">{item.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Workflow Cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {visibleCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className={cn(
                "flex flex-col justify-between rounded-3xl border bg-gradient-to-br p-5 transition-all hover:shadow-md",
                card.accent
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--text-primary)] shadow-sm">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                        {card.title}
                      </h2>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        ขั้นต่ำ: {card.minRole === "super_admin" ? "แอดมินระดับสูง" : card.minRole === "admin" ? "แอดมินสภา" : "ช่างภาพขึ้นไป"}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {card.summary}
                </p>

                <ul className="mt-3 space-y-1.5 text-xs text-[var(--text-primary)]">
                  {card.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--hairline)]/60">
                <Link
                  href={card.href}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-purple-text)] hover:underline"
                >
                  <span>เปิดใช้งานเมนูนี้</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </section>

      {/* Security & Safety Notice */}
      <section className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
        <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
          <p className="font-bold text-amber-300">ข้อควรระวังด้านความปลอดภัยและ PDPA</p>
          <p className="mt-0.5">
            ห้ามแชร์บัญชีระดับสูงให้ผู้อื่นใช้งาน การเปลี่ยนสิทธิ์ผู้ใช้ การอนุมัติลบรูป และการเปิดโหมดผู้พัฒนา AI ใบหน้าทุกครั้งจะถูกบันทึกพร้อม IP และเวลาใน{" "}
            <Link href="/admin/audit" className="font-semibold text-[var(--accent-purple-text)] underline">
              Audit Logs
            </Link>{" "}
            และสำรองลง SSD อัตโนมัติย้อนหลัง 90 วัน
          </p>
        </div>
      </section>

      {/* Permission Matrix */}
      <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--accent-purple)]" />
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              ตารางเปรียบเทียบสิทธิ์แต่ละตำแหน่ง (RBAC Permission Matrix)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              สิทธิ์ทั้งหมดถูกตรวจสอบซ้ำที่ Backend API ทุกคำขอ ไม่สามารถแก้ผ่านหน้าเว็บได้
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--hairline)] text-[var(--text-muted)]">
                <th className="py-2.5 pr-4 font-semibold">ฟีเจอร์ / การดำเนินการ</th>
                <th className="py-2.5 pr-3 font-semibold">แอดมินระดับสูง</th>
                <th className="py-2.5 pr-3 font-semibold">แอดมินสภา</th>
                <th className="py-2.5 pr-3 font-semibold">ช่างภาพ</th>
                <th className="py-2.5 font-semibold">นักเรียน / ทั่วไป</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.feature} className="hover:bg-[var(--surface-subtle)]/40">
                  <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                    {row.feature}
                  </td>
                  <td className="py-3 pr-3">{renderCell(row.superAdmin)}</td>
                  <td className="py-3 pr-3">{renderCell(row.admin)}</td>
                  <td className="py-3 pr-3">{renderCell(row.photographer)}</td>
                  <td className="py-3">{renderCell(row.student)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
