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

/**
 * Smart English-Only Slug Generator for Events & Albums
 * - Strictly outputs lowercase ASCII English letters, digits, and single hyphens: ^[a-z0-9]+(?:-[a-z0-9]+)*$
 * - Understands Thai dates/months/Buddhist years, 90+ school/event Thai terms, RTGS phonetic fallback,
 *   and merges semantic concepts from local Multilingual SigLIP AI.
 */

export const ENGLISH_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const THAI_MONTHS: { pattern: RegExp; short: string }[] = [
  { pattern: /มกราคม|ม\.?\s*ค\.?/gi, short: "jan" },
  { pattern: /กุมภาพันธ์|ก\.?\s*พ\.?/gi, short: "feb" },
  { pattern: /มีนาคม|มี\.?\s*ค\.?/gi, short: "mar" },
  { pattern: /เมษายน|เม\.?\s*ย\.?/gi, short: "apr" },
  { pattern: /พฤษภาคม|พ\.?\s*ค\.?/gi, short: "may" },
  { pattern: /มิถุนายน|มิ\.?\s*ย\.?/gi, short: "jun" },
  { pattern: /กรกฎาคม|ก\.?\s*ค\.?/gi, short: "jul" },
  { pattern: /สิงหาคม|ส\.?\s*ค\.?/gi, short: "aug" },
  { pattern: /กันยายน|ก\.?\s*ย\.?/gi, short: "sep" },
  { pattern: /ตุลาคม|ต\.?\s*ค\.?/gi, short: "oct" },
  { pattern: /พฤศจิกายน|พ\.?\s*ย\.?/gi, short: "nov" },
  { pattern: /ธันวาคม|ธ\.?\s*ค\.?/gi, short: "dec" },
];

const THAI_MONTH_FULL_NAMES = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const ENG_MONTH_SHORT = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

// Ordered longest/most-specific first so compound Thai phrases translate naturally
const THAI_SCHOOL_DICT: [string, string][] = [
  ["กีฬาสีภายใน", "sports-day"],
  ["กีฬาสี", "sports"],
  ["กีฬาพื้นบ้าน", "traditional-games"],
  ["ขบวนพาเหรด", "parade"],
  ["เดินขบวน", "parade"],
  ["เชียร์ลีดเดอร์", "cheerleader"],
  ["สแตนด์เชียร์", "cheering-stand"],
  ["กองเชียร์", "cheering"],
  ["ดรัมเมเยอร์", "drum-major"],
  ["วงโยธวาทิต", "marching-band"],
  ["เทิดพระเกียรติ", "royal-tribute"],
  ["ถวายพระพร", "royal-blessing"],
  ["พิธีเปิด", "opening"],
  ["พิธีปิด", "closing"],
  ["พิธีการ", "ceremony"],
  ["มอบรางวัล", "awards"],
  ["รับรางวัล", "awards"],
  ["เกียรติบัตร", "certificate"],
  ["ไหว้ครู", "wai-kru"],
  ["วันไหว้ครู", "wai-kru"],
  ["ปัจฉิมนิเทศ", "graduation"],
  ["วันปัจฉิม", "graduation"],
  ["ปฐมนิเทศ", "orientation"],
  ["วันแม่แห่งชาติ", "mothers-day"],
  ["วันแม่", "mothers-day"],
  ["วันพ่อแห่งชาติ", "fathers-day"],
  ["วันพ่อ", "fathers-day"],
  ["วันครู", "teachers-day"],
  ["วันวิทยาศาสตร์", "science-day"],
  ["สัปดาห์วิทยาศาสตร์", "science-week"],
  ["วันภาษาไทย", "thai-language-day"],
  ["วันสุนทรภู่", "sunthorn-phu"],
  ["วันคริสต์มาส", "christmas"],
  ["คริสต์มาส", "christmas"],
  ["วันปีใหม่", "new-year"],
  ["ปีใหม่", "new-year"],
  ["วันลอยกระทง", "loy-krathong"],
  ["ลอยกระทง", "loy-krathong"],
  ["วันสงกรานต์", "songkran"],
  ["สงกรานต์", "songkran"],
  ["วันวาเลนไทน์", "valentine"],
  ["วาเลนไทน์", "valentine"],
  ["วันฮาโลวีน", "halloween"],
  ["ฮาโลวีน", "halloween"],
  ["วันเด็ก", "childrens-day"],
  ["เลือกตั้งสภานักเรียน", "sc-election"],
  ["เลือกตั้ง", "election"],
  ["สภานักเรียน", "student-council"],
  ["เปิดบ้านวิชาการ", "open-house"],
  ["เปิดบ้าน", "open-house"],
  ["นิทรรศการ", "exhibition"],
  ["ค่ายคุณธรรม", "ethics-camp"],
  ["ค่ายลูกเสือ", "scout-camp"],
  ["ลูกเสือ", "scout"],
  ["เนตรนารี", "girl-guide"],
  ["เข้าค่าย", "camp"],
  ["ค่าย", "camp"],
  ["ทัศนศึกษา", "field-trip"],
  ["จิตอาสา", "volunteer"],
  ["ทำบุญตักบาตร", "merit-making"],
  ["ทำบุญ", "merit"],
  ["ประชุมผู้ปกครอง", "parents-meeting"],
  ["ประชุม", "meeting"],
  ["อบรม", "training"],
  ["สัมมนา", "seminar"],
  ["ฟุตซอล", "futsal"],
  ["ฟุตบอล", "football"],
  ["บาสเกตบอล", "basketball"],
  ["วอลเลย์บอล", "volleyball"],
  ["แบดมินตัน", "badminton"],
  ["เปตอง", "petanque"],
  ["เทเบิลเทนนิส", "table-tennis"],
  ["ปิงปอง", "pingpong"],
  ["ตะกร้อ", "takraw"],
  ["ชักเย่อ", "tug-of-war"],
  ["วิ่งผลัด", "relay"],
  ["วิ่งแข่ง", "running"],
  ["กรีฑา", "athletics"],
  ["อีสปอร์ต", "esports"],
  ["วงดนตรี", "band"],
  ["คอนเสิร์ต", "concert"],
  ["ดนตรี", "music"],
  ["การแสดงบนเวที", "stage-show"],
  ["การแสดง", "performance"],
  ["ร้องเพลง", "singing"],
  ["รำไทย", "thai-dance"],
  ["นาฏศิลป์", "dance"],
  ["ประกวด", "contest"],
  ["รอบชิงชนะเลิศ", "finals"],
  ["รอบชิง", "finals"],
  ["รอบคัดเลือก", "qualifiers"],
  ["ซุ้มกิจกรรม", "booths"],
  ["ตลาดนัด", "market"],
  ["ไฮไลต์", "highlights"],
  ["เบื้องหลัง", "behind-the-scenes"],
  ["ภาพรวม", "overview"],
  ["บรรยากาศ", "atmosphere"],
  ["ถ่ายรูปหมู่", "group-photo"],
  ["หน้าเสาธง", "assembly"],
  ["หอประชุม", "auditorium"],
  ["สนามกีฬา", "stadium"],
  ["ช่วงเช้า", "morning"],
  ["ช่วงบ่าย", "afternoon"],
  ["ช่วงเย็น", "evening"],
  ["ภาคเช้า", "morning"],
  ["ภาคบ่าย", "afternoon"],
  ["วันแรก", "day-1"],
  ["วันสุดท้าย", "final-day"],
  ["คณะสีแดง", "red-team"],
  ["คณะสีฟ้า", "blue-team"],
  ["คณะสีน้ำเงิน", "blue-team"],
  ["คณะสีเหลือง", "yellow-team"],
  ["คณะสีเขียว", "green-team"],
  ["คณะสีม่วง", "purple-team"],
  ["คณะสีส้ม", "orange-team"],
  ["คณะสีชมพู", "pink-team"],
  ["สีแดง", "red"],
  ["สีฟ้า", "blue"],
  ["สีน้ำเงิน", "blue"],
  ["สีเหลือง", "yellow"],
  ["สีเขียว", "green"],
  ["สีม่วง", "purple"],
  ["สีส้ม", "orange"],
  ["สีชมพู", "pink"],
  ["กิจกรรม", "activity"],
  ["โครงการ", "project"],
  ["งาน", "event"],
];

// Lightweight RTGS Thai phonetic fallback for any custom Thai word not in dictionary
const THAI_CHAR_MAP: Record<string, string> = {
  "ก": "k", "ข": "kh", "ฃ": "kh", "ค": "kh", "ฅ": "kh", "ฆ": "kh", "ง": "ng",
  "จ": "ch", "ฉ": "ch", "ช": "ch", "ซ": "s", "ฌ": "ch", "ญ": "y",
  "ฎ": "d", "ฏ": "t", "ฐ": "th", "ฑ": "th", "ฒ": "th", "ณ": "n",
  "ด": "d", "ต": "t", "ถ": "th", "ท": "th", "ธ": "th", "น": "n",
  "บ": "b", "ป": "p", "ผ": "ph", "ฝ": "f", "พ": "ph", "ฟ": "f", "ภ": "ph", "ม": "m",
  "ย": "y", "ร": "r", "ล": "l", "ว": "w", "ศ": "s", "ษ": "s", "ส": "s", "ห": "h", "ฬ": "l", "อ": "o", "ฮ": "h",
  "ะ": "a", "\u0E31": "a", "า": "a", "ำ": "am", "\u0E34": "i", "\u0E35": "i", "\u0E36": "ue", "\u0E37": "ue", "\u0E38": "u", "\u0E39": "u",
  "เ": "e", "แ": "ae", "โ": "o", "ใ": "ai", "ไ": "ai", "ฤ": "rue",
  "๐": "0", "๑": "1", "๒": "2", "๓": "3", "๔": "4", "๕": "5", "๖": "6", "๗": "7", "๘": "8", "๙": "9",
};

function normalizeThaiDigits(s: string): string {
  return s.replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50));
}

function transliterateThaiFallback(text: string): string {
  let out = "";
  for (const ch of text) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    } else if (ch in THAI_CHAR_MAP) {
      out += THAI_CHAR_MAP[ch];
    } else if (/\s|-|_|\//.test(ch)) {
      out += "-";
    }
  }
  return sanitizeEnglishSlug(out);
}

/**
 * Strictly cleans any user input into lowercase English ASCII slug characters (a-z, 0-9, -).
 * Strips Thai characters, leading/trailing slashes, symbols, and duplicate hyphens.
 */
export function sanitizeEnglishSlug(raw: string): string {
  return normalizeThaiDigits(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[\s_/]+/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
}

/**
 * Permissive live typing sanitizer (keeps trailing single hyphen while user is typing).
 */
export function sanitizeSlugWhileTyping(raw: string): string {
  return normalizeThaiDigits(raw || "")
    .toLowerCase()
    .replace(/^\/+/g, "")
    .replace(/[\s_/]+/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+/g, "")
    .slice(0, 72);
}

export function isValidEnglishSlug(slug: string): boolean {
  const s = (slug || "").trim();
  return s.length > 0 && s.length <= 80 && ENGLISH_SLUG_REGEX.test(s);
}

interface ExtractedDateParts {
  day?: string;
  month?: string;
  yearShort?: string;
  yearFull?: string;
  remainder: string;
}

function extractThaiDateParts(raw: string): ExtractedDateParts {
  let s = normalizeThaiDigits(raw || "").trim();
  let month: string | undefined;
  for (const m of THAI_MONTHS) {
    if (m.pattern.test(s)) {
      month = m.short;
      s = s.replace(m.pattern, " ");
      break;
    }
  }

  let yearFull: string | undefined;
  let yearShort: string | undefined;
  // Match Buddhist year 25xx or CE year 20xx
  const yearMatch = s.match(/\b(25\d{2}|20\d{2})\b/);
  if (yearMatch) {
    yearFull = yearMatch[1];
    yearShort = yearMatch[1].slice(-2);
    s = s.replace(yearMatch[0], " ");
  }

  let day: string | undefined;
  const dayExplicit = s.match(/(?:วันที่|day)\s*(\d{1,2})\b/i);
  if (dayExplicit) {
    day = dayExplicit[1].padStart(2, "0");
    s = s.replace(dayExplicit[0], " ");
  } else if (month) {
    const numNearMonth = s.match(/\b(\d{1,2})\b/);
    if (numNearMonth) {
      const n = Number(numNearMonth[1]);
      if (n >= 1 && n <= 31) {
        day = String(n).padStart(2, "0");
        s = s.replace(numNearMonth[0], " ");
      }
    }
  }

  return { day, month, yearShort, yearFull, remainder: s.replace(/\s+/g, " ").trim() };
}

function deduplicateSlug(base: string, existingSet: Set<string>): string {
  const clean = sanitizeEnglishSlug(base);
  if (!clean) return "";
  if (!existingSet.has(clean)) return clean;
  for (let i = 2; i <= 99; i++) {
    const candidate = `${clean}-${i}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `${clean}-${Date.now().toString().slice(-4)}`;
}

/**
 * Instantly generates 1–4 clean, English-only slug suggestions from a Thai or English title,
 * optionally blending semantic concepts returned by the local Multilingual SigLIP AI.
 */
export function generateSmartEnglishSlugs(
  title: string,
  kind: "event" | "album",
  existingSlugs: string[] = [],
  aiConcepts: string[] = []
): string[] {
  const existingSet = new Set(existingSlugs.map((s) => s.trim().toLowerCase()));
  const raw = normalizeThaiDigits(title || "").trim();
  if (!raw) return [];

  const { day, month, yearShort, yearFull, remainder } = extractThaiDateParts(raw);

  // Extract Thai grade markers like ม.4 -> m4
  let work = remainder.replace(/ม\.?\s*([1-6])/g, " m$1 ");

  // Translate known Thai school/event terms into clean English tokens
  const matchedTokens: string[] = [];
  for (const [th, en] of THAI_SCHOOL_DICT) {
    if (work.includes(th)) {
      if (!matchedTokens.includes(en)) matchedTokens.push(en);
      work = work.split(th).join(" ");
    }
  }

  // Keep any English words / numbers already in the title
  const asciiTokens = work
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((tok) => tok.length > 0) ?? [];
  for (const tok of asciiTokens) {
    if (!matchedTokens.includes(tok)) matchedTokens.push(tok);
  }

  const candidates: string[] = [];
  const pushCandidate = (slug: string) => {
    const dedup = deduplicateSlug(slug, existingSet);
    if (dedup && !candidates.includes(dedup)) {
      candidates.push(dedup);
    }
  };

  // Pattern 1: Date-first album/event slug (e.g. "วันที่ 11 ธันวาคม 2569" -> "day-11-dec-69")
  if (day && month) {
    const suffix = yearShort ? `-${yearShort}` : "";
    if (matchedTokens.length > 0) {
      pushCandidate(`${matchedTokens.slice(0, 2).join("-")}-${day}-${month}${suffix}`);
    }
    pushCandidate(`day-${day}-${month}${suffix}`);
    pushCandidate(`${day}-${month}${yearFull ? `-${yearFull}` : suffix}`);
  } else if (day && !month) {
    const base = matchedTokens.length > 0 ? `${matchedTokens.slice(0, 2).join("-")}-day-${day}` : `day-${day}`;
    pushCandidate(yearShort ? `${base}-${yearShort}` : base);
  }

  // Pattern 2: Semantic dictionary + ASCII tokens (e.g. "กีฬาสี 2569" -> "sports-69", "sports-day-69")
  if (matchedTokens.length > 0) {
    const joined = matchedTokens.slice(0, 3).join("-");
    if (yearShort) {
      pushCandidate(`${joined}-${yearShort}`);
      if (yearFull) pushCandidate(`${joined}-${yearFull}`);
    } else {
      pushCandidate(joined);
    }
  }

  // Pattern 3: AI-suggested Multilingual SigLIP English concepts combined with date/year
  for (const concept of aiConcepts) {
    const cleanConcept = sanitizeEnglishSlug(concept);
    if (!cleanConcept) continue;
    if (day && month) {
      pushCandidate(`${cleanConcept}-${day}-${month}${yearShort ? `-${yearShort}` : ""}`);
    } else if (yearShort) {
      pushCandidate(`${cleanConcept}-${yearShort}`);
    } else {
      pushCandidate(cleanConcept);
    }
  }

  // Pattern 4: Phonetic RTGS fallback if still fewer than 2 suggestions
  if (candidates.length === 0) {
    const phonetic = transliterateThaiFallback(remainder || raw);
    if (phonetic) {
      pushCandidate(yearShort ? `${phonetic}-${yearShort}` : phonetic);
    } else {
      pushCandidate(`${kind}-${yearShort || new Date().getFullYear().toString().slice(-2)}`);
    }
  }

  return candidates.slice(0, 4);
}

/**
 * Generates a 1-click Thai date album title + clean English slug (e.g. Today / Yesterday).
 */
export function makeThaiDateAlbumPreset(offsetDays = 0): { title: string; slug: string } {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const dayNum = d.getDate();
  const monthIdx = d.getMonth();
  const beYear = d.getFullYear() + 543;
  const beShort = String(beYear).slice(-2);
  const title = `วันที่ ${dayNum} ${THAI_MONTH_FULL_NAMES[monthIdx]} ${beYear}`;
  const slug = `day-${String(dayNum).padStart(2, "0")}-${ENG_MONTH_SHORT[monthIdx]}-${beShort}`;
  return { title, slug };
}
