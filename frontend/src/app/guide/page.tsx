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
  BookOpen,
  Command,
  ExternalLink,
  Keyboard,
  Laptop,
  Monitor,
  ScanFace,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trophy,
  Volume2,
} from "lucide-react";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import {
  Device3DShowcase,
  type GuidePlatformId,
  type GuideStepVisual,
} from "@/components/guide/device-3d-showcase";
import { openAiFaceModal, openUiSettingsModal } from "@/lib/ui-preferences";
import { playTapSound } from "@/lib/sound-engine";
import { cn } from "@/lib/utils";

interface PlatformStep {
  title: string;
  desc: string;
  tip: string;
  visual: GuideStepVisual;
  badge: string;
}

interface PlatformGuideDef {
  id: GuidePlatformId;
  label: string;
  subtitle: string;
  icon: typeof Smartphone;
  steps: PlatformStep[];
}

const PLATFORMS: PlatformGuideDef[] = [
  {
    id: "iphone",
    label: "iPhone (iOS)",
    subtitle: "ประสบการณ์ลื่นไหลแบบ iOS + Safari",
    icon: Smartphone,
    steps: [
      {
        title: "เปิดดูภาพ & ปัดนิ้วเต็มจอเหมือนแอป Photos",
        desc: "แตะภาพเพื่อเปิดเต็มจอ ปัดซ้าย-ขวาเลื่อนภาพต่อเนื่อง ถ่าง 2 นิ้วซูมได้ถึง 5x หรือแตะ 2 ครั้งซูมเข้า-ออก และปัดลงเพื่อปิดหน้าต่างได้ด้วยมือเดียว",
        tip: "แนะนำเปิดบน Safari และกดปุ่มแชร์ → 'เพิ่มไปยังหน้าจอโฮม' เพื่อใช้งานเต็มจอไร้แถบ URL",
        visual: "browse",
        badge: "iOS Gestures",
      },
      {
        title: "กรองตามอัลบั้มย่อย + พิมพ์ค้นหา + ฟีด 'สำหรับคุณ'",
        desc: "กดปุ่ม 'ตัวกรอง' ด้านล่างเพื่อเลือกเฉพาะอัลบั้มย่อยของงานที่ต้องการ หรือเลือกโหมด '✨ สำหรับคุณ' ให้ระบบจัดภาพที่ตรงสไตล์การดูของคุณมาให้เรื่อยๆ",
        tip: "พิมพ์ค้นหาได้ทั้งหมวด AI 300+ หมวด เช่น 'วงโย', 'ขบวนพาเหรด', 'ถือป้าย', 'เวที'",
        visual: "filter-album",
        badge: "Smart Filter",
      },
      {
        title: "AI หาหน้าตัวเองแบบ 3 มุม (หน้าตรง + ซ้าย + ขวา)",
        desc: "กดปุ่ม AI หาใบหน้า อัปโหลดได้สูงสุด 3 มุม (หน้าตรง หันซ้าย หันขวา) ระบบจะแสดงวงกลมล้อมใบหน้าคุณพร้อม % ความแม่นยำในหน้าหลักทันที",
        tip: "ภาพเซลฟี่ไม่ถูกเก็บเป็นไฟล์บนเซิร์ฟเวอร์ แปลงเป็นเวกเตอร์คณิตศาสตร์แล้วลบทิ้งทันที (PDPA)",
        visual: "ai-face",
        badge: "3-Angle AI",
      },
      {
        title: "กดหัวใจ & บันทึกสไตล์ TikTok + โหลดแล้วกดใจอัตโนมัติ",
        desc: "กดปุ่มหัวใจหรือปุ่มบันทึกเพื่อชมแอนิเมชันพร้อมเสียงเอฟเฟกต์ (เปิด-ปิดเสียงได้ในตั้งค่า) และเมื่อกดดาวน์โหลด ระบบจะบันทึกภาพเข้าแอป Photos พร้อมกดถูกใจให้อัตโนมัติ",
        tip: "บน iOS ถ้ากดโหลดแล้วขึ้นหน้าต่างแชร์ ให้เลือก 'บันทึกรูปภาพ (Save Image)'",
        visual: "heart-save",
        badge: "TikTok FX",
      },
      {
        title: "เลือกหลายรูปโหลด .ZIP + สะสมรางวัลแชร์ IG Story",
        desc: "กดค้าง 0.25 วิแล้วลากนิ้วคลุมหลายรูปพร้อมกันเพื่อโหลดเป็น .ZIP และเข้าไปที่หน้า 'รางวัลของฉัน' เพื่อปลดล็อกป้ายความสำเร็จ 24 เหรียญและแชร์การ์ด 9:16 ลง IG Story",
        tip: "หากยังไม่ได้ล็อกอิน ระบบเก็บประวัติรางวัลในคุกกี้ให้ 15 วัน — ล็อกอิน @school.edu เพื่อเก็บถาวร!",
        visual: "rewards-story",
        badge: "Rewards 9:16",
      },
    ],
  },
  {
    id: "android",
    label: "Android (One UI)",
    subtitle: "ปัดเลือกต่อเนื่อง & โหลดเข้าคลังทันที",
    icon: Smartphone,
    steps: [
      {
        title: "ควบคุมด้วยมือเดียว (Thumb-Zone Pill Bar)",
        desc: "แถบเครื่องมือ 'ค้นหา / ตัวกรอง / เลือก / จำนวนคอลัมน์' วางอยู่ในระยะนิ้วโป้งด้านล่างสไตล์ Samsung One UI ใช้งานง่ายแม้จอใหญ่",
        tip: "แตะปุ่มตัวเลข 1 / 2 / 3 มุมขวาล่างเพื่อสลับความหนาแน่นของคอลัมน์รูปภาพได้ทันที",
        visual: "browse",
        badge: "One UI Reach",
      },
      {
        title: "กดค้างแล้วลากนิ้ว (Slide-to-Select) โหลด ZIP",
        desc: "กดค้างที่รูปแรกประมาณ 0.25 วินาทีแล้วลากนิ้วผ่านรูปอื่นๆ เพื่อเลือกพร้อมกันหลายสิบรูปเหมือน Samsung Gallery แล้วกดดาวน์โหลดเป็นไฟล์ .ZIP ได้เลย",
        tip: "เลือกได้สูงสุด 30 รูปต่อ 1 ไฟล์ .ZIP และแตกไฟล์ในแอป My Files ได้ทันที",
        visual: "select-zip",
        badge: "Slide Select",
      },
      {
        title: "AI 3 มุม + ตัวกรองอัลบั้มย่อย",
        desc: "อัปโหลดใบหน้าได้สูงสุด 3 มุมเพื่อความแม่นยำสูงสุดแม้ตอนหันข้างบนเวทีหรือสนามกีฬา พร้อมวงกลมชี้ตำแหน่งใบหน้าและป้าย % ความเหมือน",
        tip: "เปิด-ปิดวงกลมไฮไลต์ใบหน้าได้ทุกเมื่อจากแถบสีเขียวด้านบน",
        visual: "ai-face",
        badge: "3-Angle AI",
      },
      {
        title: "ปุ่มหัวใจ & บันทึกมีเสียง + คลังรางวัล IG Story",
        desc: "แตะหัวใจหรือบันทึกเพื่อสัมผัสแอนิเมชันเด้งและเสียงป๊อกแป๊ก พร้อมสะสมยอดดู-โหลดเพื่อปลดล็อกป้ายรางวัลและส่งตรงเข้า Instagram Story",
        tip: "ปรับความดังหรือปิดเสียงเอฟเฟกต์ได้ที่เมนูโปรไฟล์ → การตั้งค่า",
        visual: "rewards-story",
        badge: "Audio & Story",
      },
    ],
  },
  {
    id: "ipad",
    label: "iPad (iPadOS)",
    subtitle: "จอใหญ่เต็มตา + คีย์บอร์ด & Apple Pencil",
    icon: Tablet,
    steps: [
      {
        title: "ชมภาพแบบ Justified Grid ระดับสตูดิโอ",
        desc: "แสดงผลภาพแนวนอนและแนวตั้งตามสัดส่วนจริงเต็มจอ iPad สามารถปรับขนาดภาพ 75%–150% ได้จากปุ่มตารางด้านบน",
        tip: "รองรับการแบ่งหน้าจอ Split View และ Slide Over โดย UI ปรับสัดส่วนอัตโนมัติ",
        visual: "browse",
        badge: "Studio Grid",
      },
      {
        title: "กรองอัลบั้ม + ค้นหาข้อความ + โหมดสำหรับคุณ",
        desc: "เปิดแผงตัวกรองด้านข้างเพื่อเลือกหลายอัลบั้ม ช่วงเวลา ช่างภาพ และหมวดหมู่ AI กว่า 300 หมวดพร้อมกันโดยไม่บังภาพ",
        tip: "กดปุ่ม ⌘+K บนคีย์บอร์ด iPad เพื่อกระโดดเข้าช่องค้นหาทันที",
        visual: "filter-album",
        badge: "Pro Filters",
      },
      {
        title: "รองรับ Magic Keyboard ครบทุกคีย์ลัด",
        desc: "ใช้ลูกศร ← → เลื่อนรูป, กด L ถูกใจ, B บันทึก, ⌘+S ดาวน์โหลด, + / - ซูมภาพ และ Spacebar เลือกรูปเข้าชุด ZIP",
        tip: "ใช้ Apple Pencil แตะเลือกรูปหรือปัดดูภาพได้แม่นยำเหมือนนิ้วมือ",
        visual: "shortcuts",
        badge: "Magic Keyboard",
      },
      {
        title: "AI 3 มุม & การ์ดรางวัล IG Story ความละเอียดสูง",
        desc: "ค้นหารูปตัวเองจากกล้องหน้า iPad ได้ 3 มุม และบันทึกการ์ดรางวัลความละเอียด 1080×1920 PNG เก็บไว้โพสต์ได้ทันที",
        tip: "ดาวน์โหลดไฟล์ต้นฉบับเต็มความละเอียด (Original JPEG) ไม่บีบอัดคุณภาพ",
        visual: "rewards-story",
        badge: "4K Ready",
      },
    ],
  },
  {
    id: "tablet",
    label: "Android Tablet",
    subtitle: "Galaxy Tab / แท็บเล็ตจอใหญ่ + S-Pen",
    icon: Tablet,
    steps: [
      {
        title: "จัดวางตารางภาพคมชัด ปรับสเกลได้อิสระ",
        desc: "แสดงผลเต็มหน้าจอแนวนอน รองรับทั้งโหมดมืดและสว่าง พร้อมฟีด '✨ สำหรับคุณ' ที่เรียนรู้สไตล์การเลื่อนดูภาพของคุณ",
        tip: "หมุนจอแนวตั้งหรือแนวนอนได้ลื่นไหลโดยไม่หลุดตำแหน่งรูปที่ดูค้างไว้",
        visual: "browse",
        badge: "Adaptive Grid",
      },
      {
        title: "ลากคลุมหลายรูปด้วยนิ้วหรือ S-Pen โหลด ZIP",
        desc: "เข้าโหมด 'เลือกโหลด ZIP' แล้วลากปากกา S-Pen หรือนิ้วคลุมภาพหลายสิบรูปได้ในครั้งเดียว",
        tip: "ดาวน์โหลดไฟล์ .ZIP ลงโฟลเดอร์ Downloads พร้อมชื่อไฟล์ตามรหัสภาพและกิจกรรม",
        visual: "select-zip",
        badge: "S-Pen Batch",
      },
      {
        title: "AI หาใบหน้า 3 มุม & กรองอัลบั้มย่อย",
        desc: "ค้นหาใบหน้าตัวเองทั้งหน้าตรง ซ้าย ขวา แล้วกรองซ้อนด้วยอัลบั้มงานย่อยเพื่อหาภาพที่ต้องการภายในไม่กี่วินาที",
        tip: "สามารถปิด-เปิดวงกลมใบหน้าได้ตลอดเวลาขณะเปิดดูภาพ",
        visual: "ai-face",
        badge: "AI Precision",
      },
    ],
  },
  {
    id: "windows",
    label: "Windows (PC)",
    subtitle: "คีย์ลัดครบมือ + ลากเมาส์คลุม + คลิกขวา",
    icon: Monitor,
    steps: [
      {
        title: "คีย์ลัดมาตรฐาน Windows ใช้งานได้ทันทีไม่ต้องสอน",
        desc: "กด Ctrl+K หรือ / เพื่อค้นหา, กด F เปิดตัวกรอง, กด S เข้าโหมดเลือก ZIP, กด Ctrl+A เลือกภาพชุดแรก, และในโหมดเต็มจอกด L ถูกใจ / B บันทึก / Ctrl+S โหลดทันที",
        tip: "กด + / - เพื่อซูมเข้า-ออก และกด 0 รีเซ็ตการซูม หรือหมุนลูกกลิ้งเมาส์ซูมตรงจุดที่ชี้ได้เลย",
        visual: "shortcuts",
        badge: "Ctrl Shortcuts",
      },
      {
        title: "คลิกลากเมาส์คลุม (Marquee Select) & คลิกขวา",
        desc: "กดปุ่ม 'เลือกโหลด ZIP' แล้วคลิกซ้ายลากเมาส์คลุมกรอบสี่เหลี่ยมเพื่อเลือกหลายรูป หรือกด Shift+คลิก เพื่อเลือกเป็นช่วง และคลิกขวาบนภาพใดก็ได้เพื่อเปิดเมนูด่วน",
        tip: "ดาวน์โหลด .ZIP ได้สูงสุด 30 รูปต่อครั้ง ความเร็วเต็มสปีดจาก SSD Cache",
        visual: "select-zip",
        badge: "Mouse Power",
      },
      {
        title: "ตัวกรองละเอียด 300+ หมวด AI & กรองเฉพาะอัลบั้ม",
        desc: "กรองผสมผสานได้ทั้งอัลบั้มย่อย วันที่ ช่วงเวลา 24 ชม. สัดส่วนภาพ ช่างภาพ และหมวดหมู่ AI มากกว่า 300 หมวดพร้อมพิมพ์ข้อความค้นหาบริบท",
        tip: "ระบบจะเตือนทันทีหากพิมพ์ค้นหาห้องเรียนหรือรหัสนักเรียน เนื่องจากเว็บไม่เก็บข้อมูลส่วนบุคคลในภาพ (ให้ใช้ AI หาใบหน้าแทน)",
        visual: "filter-album",
        badge: "Deep Search",
      },
      {
        title: "ปุ่มหัวใจ TikTok + เสียงเอฟเฟกต์ + คลังรางวัล",
        desc: "เพลิดเพลินกับแอนิเมชันและเสียงเอฟเฟกต์ตอนกดหัวใจหรือบันทึก พร้อมสะสมรางวัล 24 เหรียญและดาวน์โหลดการ์ด PNG ความละเอียดสูง",
        tip: "เข้าหน้า 'รางวัลของฉัน' ได้จากปุ่มถ้วยรางวัลบนแถบหัวเว็บด้านขวา",
        visual: "rewards-story",
        badge: "Vault & Sound",
      },
    ],
  },
  {
    id: "macos",
    label: "macOS (Mac)",
    subtitle: "ปุ่ม ⌘ Command เหมือน Windows ทุกประการ",
    icon: Command,
    steps: [
      {
        title: "คีย์ลัด macOS (⌘ Command) เทียบเท่า Windows 100%",
        desc: "ทุกคีย์ลัดรองรับปุ่ม ⌘ Command บน Mac โดยอัตโนมัติ: ⌘+K ค้นหา, ⌘+S ดาวน์โหลดภาพ, ⌘+A เลือกรูปในโหมด ZIP, L ถูกใจ, B บันทึก, F ตัวกรอง, S โหมดเลือก",
        tip: "ใช้ Trackpad ถ่างสองนิ้ว (Pinch-to-Zoom) และปัดสองนิ้วเลื่อนดูภาพได้เนียนเหมือนแอป macOS แท้",
        visual: "shortcuts",
        badge: "⌘ Parity",
      },
      {
        title: "เลือกหลายรูปด้วย Trackpad & AirDrop ลง iPhone",
        desc: "กด Shift+คลิก หรือลากคลุมหลายรูปเพื่อโหลด .ZIP ลงเครื่อง Mac แล้วส่งต่อผ่าน AirDrop เข้า iPhone ได้ทันทีโดยไม่ลดความคมชัด",
        tip: "รองรับทั้ง Safari, Chrome และ Arc บน macOS ครบทุกฟีเจอร์",
        visual: "select-zip",
        badge: "Mac Workflow",
      },
      {
        title: "AI ใบหน้า 3 มุม + วงกลมไฮไลต์ + กรองอัลบั้ม",
        desc: "ลากไฟล์รูปใบหน้าตัวเอง 1–3 มุมวางลงหน้าต่าง AI ได้ทันที แล้วกรองต่อตามอัลบั้มงานย่อยบนแถบด้านบน",
        tip: "กดปุ่ม ESC ได้ทุกเมื่อเพื่อปิด Lightbox, ตัวกรอง หรือยกเลิกโหมดเลือกรูป",
        visual: "ai-face",
        badge: "Drag & Drop AI",
      },
      {
        title: "เอฟเฟกต์เสียง Web Audio + คลังรางวัล 24 เหรียญ",
        desc: "ระบบเสียงสังเคราะห์ทำงานทันทีไม่มีดีเลย์บนลำโพง MacBook และบันทึกการ์ดรางวัล 9:16 PNG เตรียมลงสตอรี่ได้ง่ายๆ",
        tip: "กดปุ่ม 'ตั้งค่า' เพื่อปรับระดับความดังเสียงป๊อกแป๊กและเพลงรางวัล",
        visual: "rewards-story",
        badge: "Audio & Vault",
      },
    ],
  },
  {
    id: "inapp",
    label: "LINE / IG / FB",
    subtitle: "เปิดลิงก์จากในแชทหรือสตอรี่",
    icon: ExternalLink,
    steps: [
      {
        title: "ขั้นตอนสำคัญ: กดปุ่ม ⋯ แล้วเลือก 'เปิดใน Safari / Chrome'",
        desc: "เบราว์เซอร์ภายในแอป LINE, Instagram และ Facebook มักบล็อกการเข้าสู่ระบบด้วย Google และจำกัดการบันทึกไฟล์ภาพ — แนะนำให้กดปุ่มจุดสามจุด (⋯) แล้วเลือก 'เปิดในเบราว์เซอร์เริ่มต้น'",
        tip: "เมื่อเปิดใน Safari หรือ Chrome แล้ว จะสามารถล็อกอิน @school.edu, ใช้ AI หาใบหน้า และโหลด .ZIP ได้เต็ม 100%",
        visual: "open-external",
        badge: "สำคัญมาก",
      },
      {
        title: "ยังคงเลื่อนดูและสะสมแต้มรางวัลได้ทันที",
        desc: "แม้เปิดผ่านแอปแชทโดยยังไม่ล็อกอิน ระบบยังคงช่วยเก็บประวัติการดูภาพและรางวัลไว้ในคุกกี้ให้ 15 วัน และเมื่อย้ายไปล็อกอินใน Safari/Chrome ประวัติจะรวมเข้าบัญชีให้อัตโนมัติ",
        tip: "กดปุ่ม 'รางวัลของฉัน' ด้านบนเพื่อตรวจสอบจำนวนวันที่เหลือของคุกกี้ผู้เยี่ยมชม",
        visual: "rewards-story",
        badge: "15-Day Cookie",
      },
    ],
  },
];

const SHORTCUT_PARITY = [
  { action: "โฟกัสช่องค้นหาด่วน", win: "Ctrl + K หรือ /", mac: "⌘ + K หรือ /" },
  { action: "เปิด / ปิด แผงตัวกรองละเอียด", win: "F", mac: "F" },
  { action: "เปิด / ปิด โหมดเลือกรูปโหลด ZIP", win: "S", mac: "S" },
  { action: "เลือกรูปทั้งหมดในชุด (ขณะเปิดโหมดเลือก)", win: "Ctrl + A", mac: "⌘ + A" },
  { action: "เลื่อนภาพก่อนหน้า / ถัดไป (เต็มจอ)", win: "← / →", mac: "← / →" },
  { action: "กดถูกใจรูปที่กำลังดู (เต็มจอ)", win: "L", mac: "L" },
  { action: "บันทึกรูปลงรายการโปรด (เต็มจอ)", win: "B", mac: "B" },
  { action: "ดาวน์โหลดไฟล์ต้นฉบับ (เต็มจอ)", win: "D หรือ Ctrl + S", mac: "D หรือ ⌘ + S" },
  { action: "ซูมเข้า / ซูมออก / รีเซ็ตซูม (เต็มจอ)", win: "+ / - / 0", mac: "+ / - / 0" },
  { action: "ดูข้อมูลกล้อง EXIF / ปิดหน้าต่าง", win: "I / Esc", mac: "I / Esc" },
];

export default function UserManualPage() {
  const [activePlatform, setActivePlatform] = useState<GuidePlatformId>("iphone");
  const current = PLATFORMS.find((p) => p.id === activePlatform) ?? PLATFORMS[0];

  return (
    <div className="min-h-dvh bg-transparent pb-28">
      {/* Top Bar */}
      <header className="sticky top-[3px] z-40 mx-auto max-w-6xl px-3 pt-2.5 md:px-4">
        <div className="liquid-glass flex h-13 items-center justify-between rounded-full px-3.5 md:h-14 md:px-5">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              aria-label="กลับหน้าแกลเลอรี่"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent-purple)]" />
              <span className="text-xs font-bold text-[var(--text-primary)] md:text-sm">
                คู่มือการใช้งาน 3D ครบทั้ง 7 แพลตฟอร์ม
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/rewards"
              className="hidden h-9 items-center gap-1.5 rounded-full bg-amber-500/15 px-3 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/35 hover:bg-amber-500/25 sm:inline-flex"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>รางวัลของฉัน</span>
            </Link>
            <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)] text-[var(--text-primary)]" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-3 pt-6 md:px-5 md:pt-8">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="liquid-glass relative overflow-hidden rounded-3xl border border-[var(--accent-purple)]/35 p-6 md:p-8"
        >
          <div className="pointer-events-none absolute -top-24 -right-20 h-60 w-60 rounded-full bg-purple-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-bold text-[var(--accent-purple-text)]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>INTERACTIVE 3D USER GUIDE • 7 PLATFORMS</span>
              </span>
              <h1 className="mt-3 text-2xl font-black tracking-tight text-[var(--text-primary)] md:text-3xl">
                คู่มือการใช้งาน SC Gallery แบบละเอียดพร้อมโมเดล 3D ทุกขั้นตอน
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
                เลือกอุปกรณ์ที่คุณใช้อยู่ด้านล่าง (iPhone, Android, iPad, แท็บเล็ต, Windows, macOS หรือเปิดจาก LINE/IG) เพื่อดูภาพจำลอง 3 มิติที่หมุนดูได้จริงในทุกขั้นตอน พร้อมคีย์ลัด Mac & Windows ที่ใช้งานเหมือนกัน 100%
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openAiFaceModal()}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <ScanFace className="h-4 w-4" />
                <span>ลองใช้ AI 3 มุม</span>
              </button>
              <button
                type="button"
                onClick={() => openUiSettingsModal()}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Volume2 className="h-4 w-4 text-fuchsia-400" />
                <span>ตั้งค่าเสียงเอฟเฟกต์</span>
              </button>
            </div>
          </div>
        </motion.section>

        {/* 7-Platform Selector */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)] md:text-base">
              เลือกแพลตฟอร์มของคุณ (ทั้ง 7 แพลตฟอร์ม)
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{current.subtitle}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {PLATFORMS.map((plat) => {
              const Icon = plat.icon;
              const active = plat.id === activePlatform;
              return (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setActivePlatform(plat.id);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition-all",
                    active
                      ? "border-[var(--accent-purple)] bg-[var(--accent-purple)] text-white shadow-lg shadow-purple-500/25"
                      : "border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-xs font-bold leading-tight">{plat.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Interactive 3D Step-by-Step Cards for Selected Platform */}
        <section className="space-y-5">
          {current.steps.map((step, idx) => (
            <motion.div
              key={`${current.id}-${idx}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="liquid-glass grid grid-cols-1 items-center gap-5 rounded-3xl border border-[var(--hairline)] p-4 md:grid-cols-12 md:p-6"
            >
              {/* 3D Interactive Device Model */}
              <div className={cn("md:col-span-5", idx % 2 === 1 && "md:order-2")}>
                <Device3DShowcase
                  platform={current.id}
                  visual={step.visual}
                  stepNumber={idx + 1}
                  accentLabel={step.badge}
                />
              </div>

              {/* Detailed Instructions */}
              <div className={cn("space-y-3 md:col-span-7", idx % 2 === 1 && "md:order-1")}>
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-purple)] text-xs font-black text-white">
                    {idx + 1}
                  </span>
                  <span className="rounded-full bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-purple-text)]">
                    {current.label} • {step.badge}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[var(--text-primary)] md:text-xl">
                  {step.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)] md:text-sm">
                  {step.desc}
                </p>
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/80 p-3 text-xs text-[var(--text-primary)]">
                  <span className="font-bold text-[var(--accent-purple)]">💡 เคล็ดลับ: </span>
                  {step.tip}
                </div>
              </div>
            </motion.div>
          ))}
        </section>

        {/* Mac vs Windows Parity Keyboard Shortcuts Table */}
        <section className="liquid-glass rounded-3xl border border-[var(--hairline)] p-5 md:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                <Keyboard className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)] md:text-lg">
                  ตารางเทียบคีย์ลัด Windows & macOS (ใช้งานเหมือนกัน 100%)
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  ไม่ว่าจะใช้โน้ตบุ๊ก Windows หรือ MacBook สามารถกดปุ่มลัดด้วยความเคยชินเดียวกันได้ทันที
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
              <Laptop className="h-4 w-4" />
              <span>Ctrl = ⌘ Command</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4 font-semibold">คำสั่ง / การทำงาน</th>
                  <th className="py-2.5 pr-4 font-semibold">Windows / Linux</th>
                  <th className="py-2.5 font-semibold">macOS (Mac)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {SHORTCUT_PARITY.map((row) => (
                  <tr key={row.action} className="hover:bg-[var(--surface-subtle)]/40">
                    <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">
                      {row.action}
                    </td>
                    <td className="py-2.5 pr-4">
                      <kbd className="rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[11px] font-bold text-sky-400">
                        {row.win}
                      </kbd>
                    </td>
                    <td className="py-2.5">
                      <kbd className="rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[11px] font-bold text-purple-300">
                        {row.mac}
                      </kbd>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom Quick Links */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-bold text-white hover:bg-[var(--accent-purple-hover)]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>กลับไปลุยหน้าแกลเลอรี่</span>
          </Link>
          <Link
            href="/rewards"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-amber-400/45 bg-amber-500/15 px-6 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
          >
            <Trophy className="h-4 w-4" />
            <span>เปิดคลังรางวัลของฉัน</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
