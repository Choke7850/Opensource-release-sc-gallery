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

import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  Camera,
  Lock,
  Flag,
  Mail,
  ExternalLink,
  ScanFace,
  Clock,
  Cookie,
  UserCheck,
  FileText,
} from "lucide-react";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { APP_META } from "@/lib/app-meta";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-transparent pb-24">
      <header className="sticky top-[3px] z-40 mx-auto max-w-4xl px-3 pt-2.5 md:px-4">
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
              นโยบายความเป็นส่วนตัวและการคุ้มครองข้อมูลส่วนบุคคล (PDPA)
            </span>
          </div>
          <ThemeToggleButton className="h-8 w-8 bg-[var(--surface-subtle)] text-[var(--text-primary)] md:h-9 md:w-9" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-6 md:pt-8">
        {/* Hero */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-6 md:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] md:text-xl">
                นโยบายความเป็นส่วนตัวและการคุ้มครองข้อมูลส่วนบุคคล (PDPA)
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                {APP_META.thaiName} • ฉบับปรับปรุง {APP_META.version} ({APP_META.buildDate})
              </p>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
            คณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School) (&ldquo;ผู้ดูแลระบบ&rdquo;) ให้ความสำคัญสูงสุดต่อสิทธิความเป็นส่วนตัวและความปลอดภัยของข้อมูลส่วนบุคคลของนักเรียน ครู บุคลากร ผู้ปกครอง และผู้เข้าร่วมกิจกรรมทุกคน นโยบายฉบับนี้จัดทำขึ้นเพื่อให้เป็นไปตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) โดยอธิบายอย่างโปร่งใสว่าเว็บไซต์จัดเก็บ ใช้ ประมวลผล และคุ้มครองข้อมูลของท่านอย่างไรในทุกฟีเจอร์ของระบบ
          </p>
        </section>

        {/* 1. วัตถุประสงค์และขอบเขตภาพกิจกรรม */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Camera className="h-4 w-4 text-[var(--accent-purple)]" />
            <h2>1. วัตถุประสงค์ในการเก็บรวบรวมและเผยแพร่ภาพกิจกรรม</h2>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>บันทึกความทรงจำ ประชาสัมพันธ์ และจัดเก็บประวัติกิจกรรมของโรงเรียนของคุณ (Your School)เพื่อประโยชน์ทางการศึกษาและกิจกรรมนักเรียน</li>
            <li>เปิดโอกาสให้นักเรียน ครู บุคลากร และผู้ปกครองสามารถค้นหาและดาวน์โหลดภาพถ่ายกิจกรรมความละเอียดต้นฉบับได้ฟรีโดยไม่มีค่าใช้จ่าย</li>
            <li>
              <strong>การคุ้มครองข้อมูลแฝงในไฟล์ภาพ:</strong> ภาพที่เผยแพร่บนหน้าแกลเลอรี่ทุกภาพจะถูกล้างข้อมูลพิกัดตำแหน่ง (GPS) และข้อมูลระบุอุปกรณ์ที่อาจกระทบต่อความเป็นส่วนตัวออกโดยอัตโนมัติ
            </li>
            <li>
              <strong>ข้อห้ามการใช้งาน:</strong> ห้ามนำภาพถ่ายจากระบบไปใช้ในเชิงพาณิชย์ ตัดต่อบิดเบือน กลั่นแกล้ง ละเมิดสิทธิ หรือก่อให้เกิดความเสียหายต่อชื่อเสียงของบุคคลในภาพและโรงเรียนโดยเด็ดขาด
            </li>
          </ul>
        </section>

        {/* 2. ข้อมูลส่วนบุคคลที่ระบบจัดเก็บ */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Lock className="h-4 w-4 text-[var(--accent-purple)]" />
            <h2>2. ประเภทของข้อมูลส่วนบุคคลที่ระบบจัดเก็บและประมวลผล</h2>
          </div>
          <div className="mt-3 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">2.1 ผู้เข้าชมทั่วไป (Guest)</h3>
              <p className="mt-1">
                สามารถรับชม ค้นหา กดถูกใจ และดาวน์โหลดภาพกิจกรรมได้โดยไม่ต้องเข้าสู่ระบบ ระบบไม่เก็บข้อมูลระบุตัวตนเชิงพาณิชย์ และไม่จำหน่ายหรือส่งต่อข้อมูลแก่บุคคลภายนอก
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">2.2 ผู้ใช้งานที่เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.example.edu)</h3>
              <p className="mt-1">
                เมื่อท่านเข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน (<code className="text-[var(--text-primary)]">@school.example.edu</code>) ระบบจะจัดเก็บเฉพาะข้อมูลที่จำเป็น ได้แก่ ชื่อ-นามสกุล อีเมลโรงเรียน รูปโปรไฟล์บัญชี และสถานะบทบาทในระบบ เพื่อใช้สำหรับ:
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>บันทึกรายการโปรด (Favorites), ประวัติการกดถูกใจ, ประวัติการดาวน์โหลด และสรุปความทรงจำส่วนตัว (Year-End Wrapped)</li>
                <li>การตั้งค่าแจ้งเตือนเมื่อมีภาพใหม่เข้ากิจกรรม (Event Drop Alert) ผ่านระบบกระดิ่งและอีเมล</li>
                <li>การยื่นและติดตามคำร้องขอระงับการเผยแพร่หรือลบภาพ (PDPA Takedown)</li>
                <li>การใช้งานระบบค้นหารูปตัวเองด้วย AI (เฉพาะเมื่อท่านกดให้ความยินยอมโดยชัดแจ้งแล้วเท่านั้น)</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">2.3 บันทึกการทำงานและความปลอดภัยของระบบ (System & Security Logs)</h3>
              <p className="mt-1">
                เพื่อป้องกันการโจมตีทางไซเบอร์ ตรวจสอบการใช้งานที่ผิดปกติ และดูแลเสถียรภาพของระบบ ระบบจะบันทึกข้อมูลทางเทคนิค เช่น หมายเลข IP, ชนิดเบราว์เซอร์/อุปกรณ์, หน้าและคำขอที่เรียกใช้งาน, เวลาที่เข้าถึง และประวัติการดำเนินการของผู้ดูแลระบบ โดยจัดเก็บไว้เป็นระยะเวลา <strong>90 วัน</strong> และมีระบบสำรองข้อมูลภายในที่จำกัดสิทธิ์เข้าถึงเฉพาะผู้ดูแลระบบระดับสูงเท่านั้น
              </p>
            </div>
          </div>
        </section>

        {/* 3. AI Face Search & Biometric Data (มาตรา 26 & มาตรา 20 PDPA) */}
        <section className="rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--surface)] p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ScanFace className="h-4 w-4 text-[var(--accent-purple)]" />
            <h2>3. ระบบค้นหารูปตัวเองด้วย AI และข้อมูลชีวภาพ (มาตรา 26 และมาตรา 20 PDPA)</h2>
          </div>
          <div className="mt-3 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              ฟีเจอร์ <strong>&ldquo;ค้นหารูปตัวเองด้วย AI&rdquo;</strong> เป็นฟีเจอร์ทางเลือก (Opt-in) ที่จัดทำขึ้นเพื่ออำนวยความสะดวกให้นักเรียนและบุคลากรค้นหาภาพถ่ายของตนเองในคลังภาพโรงเรียนได้รวดเร็วขึ้น เนื่องจากข้อมูลลักษณะใบหน้าถือเป็น <strong>ข้อมูลส่วนบุคคลอ่อนไหว (ข้อมูลชีวภาพ)</strong> ตามมาตรา 26 แห่ง พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล ระบบจึงกำหนดมาตรการคุ้มครองอย่างเคร่งครัดดังนี้:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>จำกัดสิทธิ์เฉพาะคนในโรงเรียน (@school.example.edu):</strong> ไม่อนุญาตให้บุคคลภายนอกที่ไม่ได้เข้าสู่ระบบด้วยอีเมลโรงเรียนใช้งานระบบค้นหาด้วยใบหน้า
              </li>
              <li>
                <strong>การยืนยันอายุและการคุ้มครองผู้เยาว์ (มาตรา 20 PDPA):</strong> ผู้ใช้งานต้องยืนยันว่ามีอายุตั้งแต่ <strong>13 ปีบริบูรณ์ขึ้นไป</strong> และในกรณีที่อายุต่ำกว่า 20 ปีบริบูรณ์ ต้องแจ้งและได้รับอนุญาตจากผู้ปกครองก่อนกดให้ความยินยอม
              </li>
              <li>
                <strong>ระบบล็อกใบหน้าเจ้าของบัญชี (Face-Lock — 1 บัญชีต่อ 1 ใบหน้าเท่านั้น):</strong> เพื่อป้องกันการนำภาพใบหน้าของบุคคลอื่นมาแอบค้นหา (Anti-Stalking) ระบบจะจดจำเวกเตอร์ใบหน้าแรกที่ลงทะเบียนเป็นใบหน้าหลักของบัญชี (Anchor Face) และอนุญาตให้ค้นหาได้เฉพาะภาพของเจ้าของบัญชีเท่านั้น
              </li>
              <li>
                <strong>โควตาการเปลี่ยนรูปใบหน้าและระบบระงับสิทธิ์อัตโนมัติ:</strong> ผู้ใช้สามารถอัปเดตรูปใบหน้าของตนเองได้ไม่เกิน <strong>1 ครั้งต่อ 7 วัน (สัปดาห์ละ 1 ครั้ง)</strong> และไม่เกิน <strong>2 ครั้งต่อ 30 วัน</strong> โดยระบบจะตรวจสอบความสอดคล้องกับใบหน้าหลักทุกครั้ง หากตรวจพบว่ามีการนำภาพใบหน้าบุคคลอื่นมาใช้งานเกิน <strong>4 ครั้ง</strong> ระบบจะระงับสิทธิ์การใช้งาน AI ค้นหาใบหน้าของบัญชีนั้นเป็นการถาวรโดยอัตโนมัติ
              </li>
              <li>
                <strong>ไม่เก็บรูปเซลฟี่ต้นฉบับ:</strong> รูปภาพใบหน้าที่ท่านอัปโหลดหรือถ่ายเพื่อยืนยันตัวตนจะถูกประมวลผลในหน่วยความจำชั่วคราว (RAM) เพื่อแปลงเป็นรหัสตัวเลขทางคณิตศาสตร์ (Face Embedding ซึ่งไม่สามารถแปลงย้อนกลับเป็นรูปถ่ายได้) แล้ว <strong>ลบรูปต้นฉบับทิ้งทันที</strong> ไม่มีการบันทึกรูปเซลฟี่ลงดิสก์
              </li>
              <li>
                <strong>ประมวลผลภายในโรงเรียน 100%:</strong> การวิเคราะห์ใบหน้าทั้งหมดทำงานบนเครื่องเซิร์ฟเวอร์ของโรงเรียนโดยตรง ไม่มีการส่งภาพหรือข้อมูลชีวภาพออกไปยังบริการภายนอกหรือบุคคลที่สามใด ๆ
              </li>
              <li>
                <strong>สิทธิในการลบข้อมูลชีวภาพและถอนความยินยอมทันที:</strong> ท่านสามารถกดปุ่ม <strong>&ldquo;ลบข้อมูลใบหน้าและถอนความยินยอมทันที&rdquo;</strong> ได้ตลอดเวลา ระบบจะลบค่าเวกเตอร์ชีวภาพออกจากฐานข้อมูลทันที 100% (ทั้งนี้เพื่อป้องกันการหลบเลี่ยงโควตาหรือการแบน ระบบจะยังคงเก็บบันทึกเวลาโควตาและสถานะความปลอดภัยที่ไม่ใช่ข้อมูลชีวภาพไว้ตามความจำเป็นด้านความมั่นคงปลอดภัย)
              </li>
            </ul>
          </div>
        </section>

        {/* 4. คุกกี้และพื้นที่จัดเก็บในเบราว์เซอร์ + 5. ระยะเวลาการจัดเก็บ */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Cookie className="h-4 w-4 text-[var(--accent-purple)]" />
              <h2>4. คุกกี้และข้อมูลในเบราว์เซอร์</h2>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong>คุกกี้ที่จำเป็น (Strictly Necessary):</strong> ใช้สำหรับคงสถานะการเข้าสู่ระบบและป้องกันการปลอมแปลงคำขอ (CSRF)
              </li>
              <li>
                <strong>Local / Session Storage:</strong> ใช้จดจำโหมดสี (สว่าง/มืด), ตำแหน่งการเลื่อนหน้าแกลเลอรี่เพื่อให้ย้อนกลับมาดูต่อจุดเดิมได้ และสถานะการอ่านประกาศ โดยไม่มีคุกกี้ติดตามโฆษณาจากบุคคลที่สาม
              </li>
            </ul>
          </article>

          <article className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Clock className="h-4 w-4 text-[var(--accent-purple)]" />
              <h2>5. ระยะเวลาการจัดเก็บข้อมูล</h2>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong>ภาพถ่ายกิจกรรม:</strong> จัดเก็บเป็นคลังประวัติศาสตร์กิจกรรมของโรงเรียน เว้นแต่มีการยื่นคำร้องขอลบภาพที่ได้รับการอนุมัติ
              </li>
              <li>
                <strong>โปรไฟล์ใบหน้า AI:</strong> จัดเก็บเฉพาะกรณีที่ท่านเลือกบันทึก และจะถูกลบทันทีเมื่อท่านกดลบหรือถอนความยินยอม
              </li>
              <li>
                <strong>บันทึกความปลอดภัยและกิจกรรมระบบ (Logs):</strong> จัดเก็บเป็นระยะเวลา <strong>90 วัน</strong> จากนั้นจะถูกลบออกจากระบบอัตโนมัติ
              </li>
            </ul>
          </article>
        </section>

        {/* 6. สิทธิของเจ้าของข้อมูลส่วนบุคคล & PDPA Takedown */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Flag className="h-4 w-4 text-[var(--accent-rose)]" />
            <h2>6. สิทธิของเจ้าของข้อมูลส่วนบุคคลและการแจ้งขอลบภาพ (PDPA Takedown)</h2>
          </div>
          <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              ภายใต้ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 ท่านมีสิทธิในการขอเข้าถึง ขอรับสำเนา ขอแก้ไขข้อมูลให้ถูกต้อง ขอถอนความยินยอม และขอระงับการเผยแพร่หรือลบภาพถ่ายที่มีท่านปรากฏอยู่ได้ตลอดเวลา ผ่าน 2 ช่องทาง:
            </p>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>
                เปิดภาพที่ต้องการในหน้าแกลเลอรี่ กดปุ่ม <strong>แจ้งขอลบรูปภาพนี้ (PDPA)</strong> แล้วยืนยันตัวตนด้วยอีเมลโรงเรียน (<code className="text-[var(--text-primary)]">@school.example.edu</code>) จากนั้นระบุเหตุผลและส่งคำร้อง พร้อมติดตามสถานะได้ตลอดเวลาที่หน้า{" "}
                <Link href="/my-reports" className="font-medium text-[var(--accent-purple)] underline">
                  คำร้องขอลบรูปของฉัน
                </Link>
              </li>
              <li>
                คัดลอกรหัสรูปภาพ (เช่น <code className="text-[var(--text-primary)]">#IMG-XXXXXX</code>) แล้วแจ้งโดยตรงมายังคณะกรรมการสภานักเรียนหรือสภาฝ่าย IT ตามช่องทางด้านล่าง
              </li>
            </ol>
            <p>
              เมื่อผู้ดูแลระบบตรวจสอบคำร้องและอนุมัติแล้ว ภาพดังกล่าวจะถูกนำออกจากการเผยแพร่ ปิดกั้นการเข้าถึง และลบข้อมูลใบหน้าที่เกี่ยวข้องกับภาพนั้นออกทันที
            </p>
          </div>
        </section>

        {/* 7. การปรับปรุงนโยบาย + ช่องทางติดต่อ */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <UserCheck className="h-4 w-4 text-[var(--accent-purple)]" />
            <h2>7. ช่องทางติดต่อผู้ควบคุมข้อมูลส่วนบุคคลและสภานักเรียน</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            หากท่านมีข้อสงสัยเกี่ยวกับนโยบายความเป็นส่วนตัวฉบับนี้ ต้องการใช้สิทธิตาม PDPA หรือต้องการแจ้งเรื่องเร่งด่วน สามารถติดต่อคณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School) ได้โดยตรงผ่านช่องทางต่อไปนี้:
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={APP_META.officialInstagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <span>IG ทางการสภา ({APP_META.officialInstagramHandle})</span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </a>
            <a
              href={APP_META.contactInstagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <span>IG สภาฝ่าย IT ({APP_META.contactInstagramHandle})</span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </a>
            <a
              href={`mailto:${APP_META.contactEmail}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-4 text-xs font-medium text-[var(--accent-purple)]"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{APP_META.contactEmail}</span>
            </a>
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-[var(--hairline)] pt-3 text-[11px] text-[var(--text-muted)]">
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>
              นโยบายฉบับนี้อาจมีการปรับปรุงให้สอดคล้องกับการพัฒนาฟีเจอร์ใหม่หรือข้อกฎหมาย โดยจะแจ้งวันที่ปรับปรุงล่าสุดไว้ด้านบนของหน้านี้เสมอ
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
