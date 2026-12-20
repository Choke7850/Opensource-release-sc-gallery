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
export interface SearchPrivacyWarning {
  matched: boolean;
  reason: "classroom" | "student_id" | "personal_info" | null;
  title: string;
  description: string;
}

const CLASSROOM_PATTERNS: RegExp[] = [
  // ม.1/1, ม. 4 / 12, ม6/2, ป.6/1
  /(?:^|[\s,])(?:ม\.?|ป\.?)\s*[1-6]\s*(?:\/\s*\d{1,2})?(?=$|[\s,])/i,
  // ห้อง 4/2, ห้อง 12, ห้องเรียน 5/1, ห้องเรียน
  /(?:ห้องเรียน|ห้อง\s*\d+|ห้อง\s*[1-6]\s*\/\s*\d{1,2}|ทับ\s*\d{1,2})/i,
  // Standalone grade/room like "4/1", "6/15", "1/12" (avoiding dates like 18/12/69)
  /(?:^|\s)[1-6]\s*\/\s*(?:[1-9]|1[0-9]|20)(?=$|\s)/,
];

const STUDENT_ID_PATTERNS: RegExp[] = [
  /(?:เลขที่|รหัสนักเรียน|รหัสประจำตัว|เลขประจำตัว|รหัส\s*นร\.?)/i,
  // 5-digit Thai school student ID (exclude photo codes #IMG-... and years 20xx/25xx)
  /(?:^|\s)(?!20\d{2}\b)(?!25\d{2}\b)\d{5}(?=$|\s)/,
];

const PERSONAL_INFO_PATTERNS: RegExp[] = [
  /(?:เบอร์โทร|เบอร์มือถือ|ไอดีไลน์|id\s*line|บัตรประชาชน|เลข\s*13\s*หลัก|ชื่อจริง|นามสกุล|ที่อยู่บ้าน)/i,
  // Thai mobile number pattern 06x / 08x / 09x
  /(?:^|\s)0[689]\d[\s-]?\d{3}[\s-]?\d{4}(?=$|\s)/,
];

/**
 * Detects when a user searches for classroom numbers (e.g. ม.4/2, ห้อง 12),
 * student IDs, roll numbers, or personal data — so the UI immediately clarifies
 * that the gallery does NOT store classroom or personal student data on photos (PDPA).
 */
export function detectPersonalClassroomQuery(rawQuery: string): SearchPrivacyWarning {
  const q = rawQuery.trim();
  if (!q) {
    return { matched: false, reason: null, title: "", description: "" };
  }
  // Never trigger on official photo short codes like #IMG-XXXX
  if (/^#?img[-_]/i.test(q)) {
    return { matched: false, reason: null, title: "", description: "" };
  }

  for (const re of CLASSROOM_PATTERNS) {
    if (re.test(q)) {
      return {
        matched: true,
        reason: "classroom",
        title: "ระบบไม่มีการเก็บข้อมูลห้องเรียน หรือข้อมูลส่วนตัวลงในรูปภาพ",
        description:
          "เพื่อคุ้มครองความเป็นส่วนตัวของนักเรียน (PDPA) คลังภาพไม่ได้ระบุเลขห้อง (เช่น ม.4/2) เลขที่ หรือชื่อนักเรียนไว้ในภาพ แนะนำให้ค้นหาด้วยบริบทภาพ (เช่น วิ่งแข่ง, ชุดไทย, เวที, สีแดง), เลือกวัน-เวลาที่ถ่าย หรือใช้ AI ค้นหาจากใบหน้าตัวเองแทนครับ",
      };
    }
  }

  for (const re of STUDENT_ID_PATTERNS) {
    if (re.test(q)) {
      return {
        matched: true,
        reason: "student_id",
        title: "ระบบไม่เก็บเลขที่หรือรหัสนักเรียนในข้อมูลรูปภาพ",
        description:
          "คลังภาพสภานักเรียนไม่ผูกข้อมูลรหัสนักเรียน เลขที่ หรือข้อมูลส่วนบุคคลเข้ากับภาพถ่าย หากต้องการหารูปของตัวเอง แนะนำให้ใช้ฟีเจอร์ AI ค้นหาใบหน้าตัวเอง หรือกรองตามช่วงเวลาและกิจกรรมครับ",
      };
    }
  }

  for (const re of PERSONAL_INFO_PATTERNS) {
    if (re.test(q)) {
      return {
        matched: true,
        reason: "personal_info",
        title: "ระบบไม่มีการจัดเก็บข้อมูลส่วนตัว (PDPA) ในคลังรูปภาพ",
        description:
          "เพื่อความปลอดภัยและความเป็นส่วนตัว ระบบไม่เก็บชื่อจริง นามสกุล เบอร์โทร หรือข้อมูลติดต่อไว้ในภาพถ่าย กรุณาค้นหาด้วยคำอธิบายฉาก/กิจกรรม, ชื่ออัลบั้ม หรือรหัสรูป (#IMG-...) ครับ",
      };
    }
  }

  return { matched: false, reason: null, title: "", description: "" };
}
