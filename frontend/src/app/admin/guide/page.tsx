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

import {
  BookOpen,
  ShieldCheck,
  UploadCloud,
  Images,
  Flag,
  Users,
  MousePointerClick,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";

const PERMISSION_MATRIX: {
  feature: string;
  superAdmin: string;
  admin: string;
  photographer: string;
  student: string;
}[] = [
  {
    feature: "เข้าชม / ค้นหา / ดาวน์โหลดรูปและไฟล์ .ZIP",
    superAdmin: "ได้",
    admin: "ได้",
    photographer: "ได้",
    student: "ได้",
  },
  {
    feature: "ส่งคำร้องขอลบรูป (PDPA) และติดตามสถานะ",
    superAdmin: "ได้",
    admin: "ได้",
    photographer: "ได้",
    student: "ได้ (@school.example.edu)",
  },
  {
    feature: "เข้าสู่ระบบพอร์ทัลหลังบ้าน (gallery-admin)",
    superAdmin: "ได้ (เมลส่วนตัว/รร.)",
    admin: "ได้ (เมลส่วนตัว/รร.)",
    photographer: "ได้ (ตามสิทธิ์)",
    student: "ไม่ได้",
  },
  {
    feature: "สร้าง / แก้ไขอีเวนต์และอัลบั้มกิจกรรม",
    superAdmin: "ได้ทั้งหมด",
    admin: "ได้ทั้งหมด",
    photographer: "สร้าง/แก้ไขได้",
    student: "ไม่ได้",
  },
  {
    feature: "อัปโหลดรูปภาพชุดกิจกรรม + เลือกเครดิตช่างภาพ",
    superAdmin: "ได้ไม่จำกัด/ครั้ง",
    admin: "สูงสุด 25 รูป / 30 วินาที",
    photographer: "สูงสุด 25 รูป / 30 วินาที",
    student: "ไม่ได้",
  },
  {
    feature: "อัปโหลดไฟล์ .ZIP ไม่จำกัดขนาด (แบ่งส่งชิ้นละ 32 MB + ต่อจากจุดเดิม + แตกไฟล์อัตโนมัติ)",
    superAdmin: "ได้ทั้งหมด",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "ซ่อน / กู้คืน / ลบรูปถาวร (รูปที่ตนเองอัปโหลด)",
    superAdmin: "ได้",
    admin: "ได้เฉพาะรูปของตน",
    photographer: "ได้เฉพาะรูปของตน",
    student: "ไม่ได้",
  },
  {
    feature: "ซ่อน / กู้คืน / ลบรูปถาวร (รูปของสมาชิกคนอื่น)",
    superAdmin: "ได้ทุกรูป",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "พิจารณาอนุมัติ / ปฏิเสธคำร้องขอลบรูป PDPA",
    superAdmin: "ได้",
    admin: "ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "ออกประกาศข่าวสารหน้าแกลเลอรี่",
    superAdmin: "ได้",
    admin: "ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "เพิ่มช่างภาพ / ผูก @IG / จัดการสิทธิ์ผู้ใช้",
    superAdmin: "ได้ทุกระดับ",
    admin: "ดูและแก้ข้อมูลช่างภาพ",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "สุขภาพระบบ & สถิติ (CPU/RAM/Ping/ความหนาแน่น) + ตั้งค่าแจ้งเตือนสีแดง",
    superAdmin: "ได้ทั้งหมด",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
  {
    feature: "คิว Worker และ Audit Logs (เครื่องมือระดับระบบ)",
    superAdmin: "ได้ทั้งหมด",
    admin: "ไม่ได้",
    photographer: "ไม่ได้",
    student: "ไม่ได้",
  },
];

export default function AdminGuidePage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              คู่มือการใช้งานและตารางสิทธิ์ฝั่งผู้ดูแลระบบ
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              แนวทางปฏิบัติสำหรับคณะกรรมการสภานักเรียน ช่างภาพ และผู้ดูแลระบบระดับสูง
            </p>
          </div>
        </div>
      </div>

      {/* Role Hierarchy Cards */}
      <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <div className="rounded-2xl border border-[var(--accent-purple)]/40 bg-[var(--surface)] p-4">
          <span className="rounded-full bg-[var(--accent-purple)] px-2.5 py-0.5 text-[11px] font-semibold text-white">
            ระดับ 4 • ผู้ดูแลระบบระดับสูง (Super Admin)
          </span>
          <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
            กลุ่มประธาน / รองประธานสภา, หัวหน้า-รองหัวหน้า-เลขานุการฝ่ายเทคโนโลยีและนวัตกรรม และบัญชีกลางสภา
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            มีสิทธิ์ควบคุมครบทุกส่วน รวมถึงการจัดการและลบรูปภาพของสมาชิกทุกคน การตั้งค่าสิทธิ์ระดับสูงสุด การตรวจสอบประวัติการใช้งาน และการแก้ไขคิวประมวลผลภาพ
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <span className="rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple)]">
            ระดับ 3 • แอดมินสภา (Admin)
          </span>
          <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
            หัวหน้าฝ่าย รองหัวหน้า เลขานุการ และสมาชิกสภานักเรียนทุกฝ่าย
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            อัปโหลดภาพ สร้างอีเวนต์/อัลบั้ม ออกประกาศข่าวสาร พิจารณาคำร้อง PDPA และจัดการหรือลบรูปได้เฉพาะรูปที่ตนเองเป็นผู้อัปโหลด (ไม่สามารถลบรูปของสมาชิกท่านอื่นได้)
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
            ระดับ 2 • ช่างภาพ (Photographer)
          </span>
          <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
            ช่างภาพรับเชิญหรือนักเรียนฝ่ายภาพที่ได้รับเชิญเข้าสู่ระบบ
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            อัปโหลดภาพถ่าย เลือกเครดิตช่างภาพ สร้างอัลบั้มงาน และซ่อนหรือลบรูปได้เฉพาะรูปที่ตนเองอัปโหลดเท่านั้น
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
            ระดับ 1 • นักเรียน (Student)
          </span>
          <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
            นักเรียนโรงเรียนของคุณ (Your School)ทุกคน (อีเมล @school.example.edu)
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            เข้าสู่ระบบที่หน้าแกลเลอรี่หลักเพื่อดึงข้อมูลโปรไฟล์อัตโนมัติ ส่งคำร้องขอลบรูป (PDPA) และติดตามสถานะคำร้องของตนเอง ไม่สามารถเข้าสู่ส่วนหลังบ้านได้
          </p>
        </div>
      </section>

      {/* Permission Matrix Table */}
      <section className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]">
        <div className="flex items-center gap-2 border-b border-[var(--hairline)] px-5 py-3.5">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-purple)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            ตารางเปรียบเทียบสิทธิ์การใช้งานแต่ละระดับ
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--hairline)] bg-[var(--surface-subtle)]/50 text-[11px] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">ความสามารถ / เมนู</th>
                <th className="px-4 py-3">ผู้ดูแลระดับสูง</th>
                <th className="px-4 py-3">แอดมินสภา</th>
                <th className="px-4 py-3">ช่างภาพ</th>
                <th className="px-4 py-3">นักเรียน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.feature}>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    {row.feature}
                  </td>
                  {[row.superAdmin, row.admin, row.photographer, row.student].map((val, idx) => {
                    const denied = val === "ไม่ได้";
                    return (
                      <td key={idx} className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            denied
                              ? "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                              : "bg-[var(--status-ok)]/12 text-[var(--status-ok)]"
                          }`}
                        >
                          {denied ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          <span>{val}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Step-by-step Operations Guide */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <UploadCloud className="h-4 w-4 text-[var(--accent-purple)]" />
            ขั้นตอนการอัปโหลดรูปภาพกิจกรรม
          </h3>
          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>ไปที่เมนู <strong>อีเวนต์และอัลบั้ม</strong> เพื่อสร้างชื่อกิจกรรมและอัลบั้มย่อย (หากยังไม่มี)</li>
            <li>เปิดเมนู <strong>อัปโหลดรูป</strong> เลือกอีเวนต์ อัลบั้ม และค้นหา/เลือก <strong>เจ้าของภาพหรือช่างภาพ</strong> ในระบบเพื่อให้แสดงเครดิตและ IG ถูกต้อง</li>
            <li>ลากไฟล์รูปภาพจำนวนมากมาวางพร้อมกันได้เลย ระบบรองรับการอัปโหลดจากหลายคนพร้อมกัน ตัดภาพซ้ำอัตโนมัติ และลบพิกัด GPS เพื่อความปลอดภัย</li>
            <li>สามารถเปลี่ยนไปทำงานหน้าอื่นได้ระหว่างอัปโหลด แถบสถานะมุมซ้ายล่างจะแสดงความคืบหน้าตลอดเวลา</li>
          </ol>
        </article>

        <article className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <MousePointerClick className="h-4 w-4 text-[var(--accent-purple)]" />
            การจัดการรูป ลากคลุม และเมนูด่วน
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li><strong>ลากคลุมหลายรูป:</strong> กดเมาส์ซ้ายค้างแล้วลากกรอบคลุมรูปที่ต้องการเลือกได้ทันที (กด Shift ค้างขณะลากเพื่อเลือกเพิ่ม)</li>
            <li><strong>คลิกขวาที่รูป:</strong> เปิดเมนูด่วนเพื่อดูรายละเอียดเชิงลึก คัดลอกรหัสรูป เปิดหน้าสาธารณะ ซ่อน กู้คืน หรือลบถาวร</li>
            <li><strong>สถานะเผยแพร่/ซ่อน:</strong> ปุ่มสีเขียวคือกำลังเผยแพร่ ปุ่มสีชมพูคือซ่อนอยู่</li>
            <li><strong>สิทธิ์การลบ:</strong> สมาชิกทั่วไปลบได้เฉพาะรูปที่ตนเองอัปโหลด ส่วนผู้ดูแลระดับสูงลบได้ทุกรูป</li>
          </ul>
        </article>

        <article className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Users className="h-4 w-4 text-[var(--accent-purple)]" />
            การเพิ่มช่างภาพและผูก Instagram เครดิต
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>ไปที่เมนู <strong>สิทธิ์ผู้ใช้และช่างภาพ</strong> ค้นหาชื่อสมาชิกหรือเพิ่มช่างภาพใหม่</li>
            <li>กรอกช่อง <strong>IG ช่างภาพ</strong> (เช่น <code className="text-[var(--text-primary)]">@school.photo</code>) แล้วกดปุ่มเครื่องหมายถูกเพื่อบันทึก</li>
            <li>เมื่อเลือกช่างภาพคนนั้นตอนอัปโหลด ป้ายลิงก์ IG จะแสดงอัตโนมัติในหน้าดูภาพเต็มจอของนักเรียนทุกคน</li>
          </ul>
        </article>

        <article className="space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Flag className="h-4 w-4 text-[var(--accent-rose)]" />
            การตรวจสอบคำร้องขอลบรูป (PDPA)
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>ตรวจสอบรายการค้างในเมนู <strong>คำร้องขอลบรูป</strong> เป็นประจำ</li>
            <li>หากคำร้องมีเหตุผลอันสมควร (เจ้าตัวไม่ยินยอมให้เผยแพร่ หรือภาพไม่เหมาะสม) ให้กด <strong>อนุมัติและซ่อนรูปทันที</strong> พร้อมระบุหมายเหตุสั้น ๆ</li>
            <li>หากปฏิเสธคำร้อง ควรระบุเหตุผลที่สุภาพและชัดเจนเพื่อให้ผู้ยื่นคำร้องเห็นในหน้าติดตามสถานะ</li>
          </ul>
        </article>
      </section>

      {/* Important Reminder */}
      <section className="flex items-start gap-3 rounded-2xl border border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)]/50 p-4 text-xs">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
        <div className="space-y-1 text-[var(--text-primary)]">
          <p className="font-semibold">ข้อควรระวังด้านความปลอดภัยและความเป็นส่วนตัว</p>
          <p className="leading-relaxed text-[var(--text-secondary)]">
            ห้ามแชร์บัญชีส่วนตัวหรือส่งออกข้อมูลส่วนตัวของนักเรียนไปภายนอก การกระทำสำคัญทุกอย่างในระบบหลังบ้านจะถูกบันทึกเวลาและผู้ดำเนินการไว้อย่างครบถ้วนเพื่อความโปร่งใสของคณะกรรมการสภานักเรียน
          </p>
        </div>
      </section>
    </div>
  );
}
