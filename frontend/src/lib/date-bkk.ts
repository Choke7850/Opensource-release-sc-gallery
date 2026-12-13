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

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const THAI_WEEKDAYS = [
  "วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์",
];

function toBangkokParts(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { y: 2026, m: 1, day: 1, weekday: 0, hour: 0, minute: 0, dateKey: "0000-00-00" };
  }
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const y = Number(get("year"));
  const m = Number(get("month"));
  const day = Number(get("day"));
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = wdMap[get("weekday")] ?? 0;
  const dateKey = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { y, m, day, weekday, hour, minute, dateKey };
}

export function formatThaiDatePill(ymd: string): string {
  const [ys, ms, ds] = ymd.split("-");
  const m = Number(ms);
  const d = Number(ds);
  if (!m || !d) return ymd;
  const beShort = String((Number(ys) + 543) % 100);
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${beShort}`;
}

export function formatThaiDateTime(iso: string): string {
  const p = toBangkokParts(iso);
  const be = p.y + 543;
  return `${p.day} ${THAI_MONTHS_SHORT[p.m - 1]} ${be} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function formatThaiShortDateTime(iso: string): string {
  const p = toBangkokParts(iso);
  return `${p.day} ${THAI_MONTHS_SHORT[p.m - 1]} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function getThaiTimeSlotLabel(iso: string): { key: string; label: string } {
  const p = toBangkokParts(iso);
  const be = p.y + 543;
  let slotKey = "evening";
  let slotLabel = "ช่วงค่ำ (19:00+)";
  if (p.hour < 12) {
    slotKey = "morning";
    slotLabel = "ช่วงเช้า (06:00 – 11:59)";
  } else if (p.hour < 15) {
    slotKey = "midday";
    slotLabel = "ช่วงเที่ยง – บ่ายต้น (12:00 – 14:59)";
  } else if (p.hour < 19) {
    slotKey = "afternoon";
    slotLabel = "ช่วงบ่ายแก่ – เย็น (15:00 – 18:59)";
  }
  return {
    key: `${p.dateKey}:${slotKey}`,
    label: `${THAI_WEEKDAYS[p.weekday]}ที่ ${p.day} ${THAI_MONTHS_SHORT[p.m - 1]} ${be} — ${slotLabel}`,
  };
}
