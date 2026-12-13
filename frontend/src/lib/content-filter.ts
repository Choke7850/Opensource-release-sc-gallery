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

export const PROFANITY_LIST = [
  // Thai Sexual / Anatomical
  "หี", "แตด", "ควย", "เย็ด", "เยด", "เเย็ด", "เงี่ยน", "จิ๋ม", "จ๋ิม", "หำ", "หํา", "กะหรี่", "กะหรี",
  "อมควย", "เลียหี", "เย็ดแม่", "เย็ดแม่ง", "เย็ดหมา", "เย็ดตูด", "เย็ดตรูด", "ตูด", "แคม", "บิ๋ม", "หีเหม็น", "ควยเล็ก",
  // Thai Insults & Swears
  "เหี้ย", "เหีย", "เห้", "สัส", "สัด", "สัสๆ", "เชี่ย", "เชีย", "กู", "มึง", "ส้นตีน", "ชั่ว", "ดอกทอง", "อีดอก",
  "อีสัตว์", "อีเหี้ย", "อีควาย", "อีเปรต", "อีห่า", "อีหน้าหมา", "อีชั่ว", "ห่า", "เฆี่ยน",
  // Disguised / Leetspeak / Spaced Thai
  "คvย", "ค.ว.ย", "ค ว ย", "ค*ย", "ห.ี", "ห ี", "ห*ี", "แ.ต.ด", "แ ต ด", "เ.ย็.ด", "เย็d", "เp็ด", "กxุ", "mึง",
  // English Profanity & Leetspeak
  "fuck", "shit", "bitch", "asshole", "dick", "pussy", "cunt", "bastard", "slut", "whore", "nigger", "faggot",
  "f*ck", "b!tch", "s*it", "a$$hole", "f.u.c.k", "d!ck", "p*ssy",
];

/**
 * Regex patterns for spaced, punctuated, or obfuscated profane words
 */
export const PROFANITY_REGEXES = [
  /ห[.\s\*_~-]*ี/i,                              // หี, ห ี, ห.ี, ห*ี, ห-ี
  /แ[.\s\*_~-]*ต[.\s\*_~-]*ด/i,                  // แตด, แ ต ด, แ.ต.ด
  /ค[.\s\*_~-]*[วv][.\s\*_~-]*ย/i,               // ควย, คvย, ค ว ย, ค.ว.ย
  /เ[.\s\*_~-]*ย[.\s\*_~-]*[็d][.\s\*_~-]*ด/i,    // เย็ด, เย็d, เ ย็ ด
  /จ[.\s\*_~-]*ิ[.\s\*_~-]*๋[.\s\*_~-]*ม/i,        // จิ๋ม, จ๋ิม
  /เงี[.\s\*_~-]*่[.\s\*_~-]*ย[.\s\*_~-]*น/i,     // เงี่ยน
  /ก[.\s\*_~-]*ะ[.\s\*_~-]*ห[.\s\*_~-]*ร[.\s\*_~-]*ี่/i, // กะหรี่
  /f[.\s\*_~-]*u[.\s\*_~-]*c[.\s\*_~-]*k/i,      // fuck, f*ck, f u c k
  /s[.\s\*_~-]*h[.\s\*_~-]*i[.\s\*_~-]*t/i,      // shit, s*it
  /b[.\s\*_~-]*i[.\s\*_~-]*t[.\s\*_~-]*c[.\s\*_~-]*h/i, // bitch
  /p[.\s\*_~-]*u[.\s\*_~-]*s[.\s\*_~-]*s[.\s\*_~-]*y/i, // pussy
  /c[.\s\*_~-]*u[.\s\*_~-]*n[.\s\*_~-]*t/i,      // cunt
  /d[.\s\*_~-]*i[.\s\*_~-]*c[.\s\*_~-]*k/i,      // dick
];

const CODE_PATTERNS = [
  /<[a-zA-Z\/][^>]*>/i,                                  // HTML tags (<script>, <div>, <iframe>, etc.)
  /<\?php/i,                                              // PHP start tag
  /%\>/,                                                  // ASP/JSP end tag
  /\b(function|const|let|var|console\.log|eval|exec)\b/i,// JS/TS keywords
  /=>\s*\{/,                                             // Arrow function
  /\bdocument\.(getElementById|querySelector|cookie|write)\b/i,
  /\bwindow\.(location|alert|eval)\b/i,
  /\bimport\s+.*from\b/i,                                // JS/Python import
  /\bexport\s+(default|const|function|class)\b/i,
  /\bdef\s+[a-zA-Z_]\w*\s*\(/i,                          // Python function
  /\bclass\s+[a-zA-Z_]\w*[\s*:{]/i,                      // Class definition
  /#include\s*<[^>]+>/i,                                 // C/C++ include
  /\busing\s+System\b/i,                                 // C# using
  /\bpublic\s+static\s+void\s+main\b/i,                  // Java/C# main
  /\bSystem\.out\.print/i,                               // Java print
  /\bstd::(cout|cin|string)\b/i,                         // C++ std
  /\b(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\s+(FROM|INTO|TABLE|DATABASE|SET)\b/i, // SQL
  /\{\s*(color|background|margin|padding|display)\s*:/i,  // CSS
  /\b(sudo|chmod|chown|rm\s+-rf|echo|bash|sh)\b/i,       // Shell commands
];

/**
 * Fast synchronous pre-validation for reason / report text (Layer 1 Frontend).
 * Blocks pure numbers, repeated symbols, code snippets, keyboard mashing, and profanity instantly.
 */
export function validateReasonFast(
  reason: string,
  minLen = 10
): { valid: boolean; error?: string } {
  if (!reason || typeof reason !== "string") {
    return {
      valid: false,
      error:
        minLen === 10
          ? "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร"
          : `กรุณาระบุข้อความอย่างน้อย ${minLen} ตัวอักษร`,
    };
  }

  const trimmed = reason.trim();
  if (trimmed.length < minLen) {
    return {
      valid: false,
      error:
        minLen === 10
          ? "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร"
          : `กรุณาระบุข้อความอย่างน้อย ${minLen} ตัวอักษร`,
    };
  }

  // 1. Block pure numbers or numeric-dominated input
  if (/^\d+$/.test(trimmed)) {
    return { valid: false, error: "เหตุผลต้องไม่เป็นตัวเลขอย่างเดียว" };
  }
  const digitCount = (trimmed.match(/\d/g) || []).length;
  if (digitCount / trimmed.length > 0.5) {
    return { valid: false, error: "เหตุผลมีตัวเลขมากเกินไป กรุณาระบุเป็นข้อความบรรยาย" };
  }

  // 2. Block repeated symbols/punctuation
  if (/^[\/*\-+=._!@#$%^&(),?:;'"<>{}\[\]\\~`|]+$/.test(trimmed)) {
    return { valid: false, error: "เหตุผลต้องไม่เป็นสัญลักษณ์หรือเครื่องหมายซ้ำๆ" };
  }
  if (/[\/*\-+=._!@#$%^&(),?:;'"<>{}\[\]\\~`|]{4,}/.test(trimmed)) {
    return { valid: false, error: "ห้ามใส่สัญลักษณ์หรือเครื่องหมายซ้ำติดกันเกินไป" };
  }

  // 3. Block consecutive repeated character spam
  if (/(.)\1{4,}/i.test(trimmed)) {
    return { valid: false, error: "ห้ามพิมพ์ตัวอักษรซ้ำติดต่อกัน" };
  }

  // 4. Block Code & Script syntax in all programming languages
  for (const pattern of CODE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { valid: false, error: "ระบบตรวจพบโค้ดหรือสคริปต์ ห้ามใส่ซอร์สโค้ดในช่องข้อความ" };
    }
  }

  // 5. Block English keyboard mashing / gibberish
  const englishLetters = trimmed.replace(/[^a-zA-Z]/g, "");
  if (englishLetters.length >= 8) {
    const vowels = (englishLetters.match(/[aeiouyAEIOUY]/g) || []).length;
    if (vowels === 0 || vowels / englishLetters.length < 0.12) {
      return { valid: false, error: "ข้อความภาษาอังกฤษไม่มีความหมาย หรือเป็นการกดคีย์บอร์ดสุ่ม" };
    }
  }

  // 6. Block Thai keyboard mashing / gibberish
  const thaiLetters = trimmed.replace(/[^ก-ฮ]/g, "");
  if (thaiLetters.length >= 10) {
    const thaiVowels = (trimmed.match(/[ะ-ูเ-์]/g) || []).length;
    if (thaiVowels === 0) {
      return { valid: false, error: "ข้อความภาษาไทยไม่มีความหมาย หรือเป็นการสุ่มตัวอักษร" };
    }
  }

  // 7. Check profanity from word list and regex patterns
  const lower = trimmed.toLowerCase();
  for (const bad of PROFANITY_LIST) {
    if (lower.includes(bad)) {
      return { valid: false, error: "ห้ามใช้คำไม่สุภาพ คำหยาบ หรือคำลามก" };
    }
  }

  for (const regex of PROFANITY_REGEXES) {
    if (regex.test(trimmed)) {
      return {
        valid: false,
        error: "ห้ามใช้คำไม่สุภาพ คำหยาบ หรือคำลามก (รวมถึงการเว้นวรรคหรือใส่อักขระแทรก)",
      };
    }
  }

  return { valid: true };
}
