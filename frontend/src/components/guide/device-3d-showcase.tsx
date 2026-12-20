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
import { motion } from "motion/react";
import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Heart,
  Rotate3d,
  ScanFace,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type GuidePlatformId =
  | "iphone"
  | "android"
  | "ipad"
  | "tablet"
  | "windows"
  | "macos"
  | "inapp";

export type GuideStepVisual =
  | "browse"
  | "ai-face"
  | "filter-album"
  | "heart-save"
  | "select-zip"
  | "shortcuts"
  | "rewards-story"
  | "open-external";

interface Device3DShowcaseProps {
  platform: GuidePlatformId;
  visual: GuideStepVisual;
  stepNumber: number;
  accentLabel?: string;
}

function ScreenContent({
  visual,
  platform,
}: {
  visual: GuideStepVisual;
  platform: GuidePlatformId;
}) {
  const isMac = platform === "macos";
  const modKey = isMac ? "⌘" : "Ctrl";

  if (visual === "open-external") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-slate-900 to-black p-3 text-white">
        <div className="flex items-center justify-between rounded-lg bg-white/10 px-2.5 py-1.5 text-[9px]">
          <span className="truncate opacity-80">gallery.example.org</span>
          <motion.span
            animate={{ scale: [1, 1.25, 1] }}
            transition={{ repeat: Infinity, duration: 1.5 }}
            className="rounded-md bg-amber-400 px-1.5 py-0.5 font-black text-black"
          >
            ⋯
          </motion.span>
        </div>
        <div className="my-auto space-y-2 text-center">
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{ repeat: Infinity, duration: 1.8 }}
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white shadow-lg"
          >
            <ExternalLink className="h-5 w-5" />
          </motion.div>
          <p className="text-[10px] font-bold">เปิดใน Safari / Chrome</p>
          <p className="text-[8px] text-white/65">
            โหลดภาพต้นฉบับ & ล็อกอิน Google ได้ 100%
          </p>
        </div>
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1.5 text-center text-[9px] font-bold text-emerald-300">
          เปิดในเบราว์เซอร์เริ่มต้น ✓
        </div>
      </div>
    );
  }

  if (visual === "ai-face") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#120b24] to-[#080611] p-3 text-white">
        <div className="flex items-center justify-between text-[9px]">
          <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
            <ScanFace className="h-3 w-3" /> AI 3-Angle Scan
          </span>
          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[8px] font-bold text-emerald-300">
            96% ตรงกัน
          </span>
        </div>
        <div className="relative mx-auto my-auto flex h-24 w-24 items-center justify-center">
          <motion.div
            animate={{ scale: [0.95, 1.07, 0.95], opacity: [0.75, 1, 0.75] }}
            transition={{ repeat: Infinity, duration: 2.2 }}
            className="absolute inset-0 rounded-full border-2 border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.45)]"
          />
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-purple-500/40 to-emerald-500/30 text-2xl">
            🙂
          </div>
          <span className="absolute -bottom-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[8px] font-black text-black">
            โอกาส 96%
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[8px]">
          {["หน้าตรง ✓", "หันซ้าย ✓", "หันขวา ✓"].map((a) => (
            <span key={a} className="rounded-md bg-white/10 py-1 font-semibold text-emerald-300">
              {a}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (visual === "filter-album") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#151026] to-[#0a0812] p-3 text-white">
        <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[9px]">
          <Search className="h-3 w-3 text-purple-300" />
          <span className="truncate text-white/85">วงโยธวาทิต / ขบวนพาเหรด</span>
        </div>
        <div className="space-y-1.5">
          <p className="flex items-center gap-1 text-[8px] font-bold text-purple-300">
            <SlidersHorizontal className="h-2.5 w-2.5" /> ตัวกรองอัลบั้ม & AI 300+ หมวด
          </p>
          <div className="flex flex-wrap gap-1">
            {["✨ สำหรับคุณ", "อัลบั้มพิธีเปิด", "#ขบวนสีม่วง", "วิ่งแข่ง"].map((tag, i) => (
              <motion.span
                key={tag}
                animate={i === 0 ? { scale: [1, 1.07, 1] } : undefined}
                transition={{ repeat: Infinity, duration: 2 }}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[8px] font-semibold",
                  i === 0 ? "bg-purple-500 text-white" : "bg-white/10 text-white/80"
                )}
              >
                {tag}
              </motion.span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-10 rounded-lg bg-gradient-to-br from-purple-500/35 to-fuchsia-500/20 ring-1 ring-white/15"
            />
          ))}
        </div>
      </div>
    );
  }

  if (visual === "heart-save") {
    return (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#1a0d1d] to-[#09060e] p-3 text-white">
        <div className="flex items-center justify-between text-[8px] text-white/70">
          <span>#IMG-2048</span>
          <span>🔊 เสียงป๊อกแป๊ก</span>
        </div>
        <div className="relative my-auto flex items-center justify-center gap-4">
          <motion.div
            animate={{ scale: [1, 1.32, 0.92, 1.1, 1] }}
            transition={{ repeat: Infinity, duration: 1.7 }}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-500/45"
          >
            <Heart className="h-6 w-6 fill-current" />
          </motion.div>
          <motion.div
            animate={{ y: [-5, 3, 0] }}
            transition={{ repeat: Infinity, duration: 1.7, delay: 0.35 }}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500 text-white shadow-lg shadow-amber-500/45"
          >
            <Bookmark className="h-6 w-6 fill-current" />
          </motion.div>
        </div>
        <div className="rounded-xl bg-white/10 px-2.5 py-1.5 text-center text-[8px] font-semibold text-rose-200">
          ดาวน์โหลดรูป = กดถูกใจอัตโนมัติ + เก็บแต้มรางวัล!
        </div>
      </div>
    );
  }

  if (visual === "select-zip") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#0e1526] to-[#070a12] p-3 text-white">
        <div className="flex items-center justify-between text-[8px]">
          <span className="font-bold text-sky-300">โหมดเลือกหลายรูป</span>
          <span className="rounded-full bg-purple-500 px-1.5 py-0.5 font-bold">เลือก 6 รูป</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <motion.div
              key={n}
              animate={{ opacity: [0.7, 1, 0.7] }}
              transition={{ repeat: Infinity, duration: 1.8, delay: n * 0.12 }}
              className="relative h-10 rounded-lg border border-purple-400/70 bg-purple-500/25"
            >
              <span className="absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-purple-500 text-[8px]">
                <Check className="h-2.5 w-2.5" />
              </span>
            </motion.div>
          ))}
        </div>
        <div className="flex items-center justify-center gap-1 rounded-full bg-purple-500 py-1.5 text-[9px] font-bold">
          <Download className="h-3 w-3" />
          <span>ดาวน์โหลด .ZIP (6 รูป)</span>
        </div>
      </div>
    );
  }

  if (visual === "shortcuts") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#111827] to-[#070a12] p-3 text-white">
        <div className="flex items-center justify-between text-[8px]">
          <span className="font-bold text-cyan-300">
            {isMac ? "macOS ⌘ Parity" : "Windows Ctrl Parity"}
          </span>
          <span className="text-white/60">คีย์ลัดเหมือนกัน 100%</span>
        </div>
        <div className="my-auto grid grid-cols-2 gap-1.5 text-[8px]">
          {[
            { k: `${modKey}+K`, d: "ค้นหาด่วน" },
            { k: "L / B", d: "ถูกใจ / บันทึก" },
            { k: `${modKey}+S`, d: "ดาวน์โหลด" },
            { k: "← →", d: "เลื่อนรูป" },
          ].map((item) => (
            <div
              key={item.k}
              className="flex flex-col items-center rounded-lg border border-white/15 bg-white/8 py-1.5"
            >
              <kbd className="rounded bg-purple-500/35 px-1.5 py-0.5 font-mono text-[9px] font-bold text-purple-200">
                {item.k}
              </kbd>
              <span className="mt-0.5 text-[7px] text-white/70">{item.d}</span>
            </div>
          ))}
        </div>
        <div className="text-center text-[8px] text-cyan-300/90">
          กด F เปิดตัวกรอง • กด S โหมดเลือก ZIP
        </div>
      </div>
    );
  }

  if (visual === "rewards-story") {
    return (
      <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#230b33] via-[#170924] to-[#0a0411] p-3 text-white">
        <div className="flex items-center justify-between text-[8px]">
          <span className="inline-flex items-center gap-1 font-bold text-amber-300">
            <Trophy className="h-3 w-3" /> รางวัลของฉัน
          </span>
          <span className="rounded-full bg-fuchsia-500/30 px-1.5 py-0.5 font-bold text-fuchsia-200">
            คนที่ #12
          </span>
        </div>
        <div className="my-auto text-center">
          <motion.div
            animate={{ rotate: [-6, 6, -6], scale: [1, 1.08, 1] }}
            transition={{ repeat: Infinity, duration: 2.2 }}
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-fuchsia-500 to-purple-600 text-3xl shadow-lg shadow-fuchsia-500/35"
          >
            👑
          </motion.div>
          <p className="mt-1.5 text-[10px] font-extrabold">ตำนานสายไถ 10K</p>
          <p className="text-[8px] text-amber-300">ความหายาก 1.8%</p>
        </div>
        <div className="rounded-full bg-gradient-to-r from-fuchsia-500 via-rose-500 to-amber-500 py-1 text-center text-[8px] font-bold">
          แชร์ลง IG Story (9:16) ✨
        </div>
      </div>
    );
  }

  // Default: "browse"
  return (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#131024] to-[#090812] p-3 text-white">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/25 px-2 py-0.5 text-[8px] font-bold text-purple-200">
          <Sparkles className="h-2.5 w-2.5" /> สำหรับคุณ
        </span>
        <span className="text-[8px] text-white/60">20,548+ รูป</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ repeat: Infinity, duration: 2.4 }}
          className="h-14 rounded-xl bg-gradient-to-br from-purple-500/45 to-indigo-500/25 ring-1 ring-white/15"
        />
        <motion.div
          animate={{ y: [0, 3, 0] }}
          transition={{ repeat: Infinity, duration: 2.4 }}
          className="h-14 rounded-xl bg-gradient-to-br from-rose-500/40 to-amber-500/25 ring-1 ring-white/15"
        />
      </div>
      <div className="flex items-center justify-around rounded-full bg-white/10 py-1 text-[8px] font-semibold">
        <span>ค้นหา</span>
        <span className="text-purple-300">ตัวกรอง</span>
        <span>เลือก</span>
      </div>
    </div>
  );
}

/**
 * Interactive 3D Hardware Device Showcase for all 7 Platforms.
 * Users can move their pointer across the card to tilt the 3D device smoothly in real-time!
 */
export function Device3DShowcase({
  platform,
  visual,
  stepNumber,
  accentLabel,
}: Device3DShowcaseProps) {
  const [tilt, setTilt] = useState({ rx: 8, ry: -12 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 24, ry: x * 28 });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 8, ry: -12 });
  };

  const isPhone = platform === "iphone" || platform === "android" || platform === "inapp";
  const isTablet = platform === "ipad" || platform === "tablet";
  const isLaptop = platform === "windows" || platform === "macos";

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: "1200px" }}
      className="group relative flex min-h-[260px] w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-[var(--hairline)] bg-gradient-to-br from-purple-600/12 via-[var(--surface-subtle)]/75 to-sky-500/12 p-5 select-none"
    >
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-[var(--surface)]/80 px-2.5 py-1 text-[10px] font-bold text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]">
        <span>3D STEP {stepNumber}</span>
        {accentLabel && <span className="text-[var(--accent-purple)]">• {accentLabel}</span>}
      </div>

      <div className="pointer-events-none absolute right-3 bottom-2.5 inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
        <Rotate3d className="h-3 w-3" />
        <span>เลื่อนเมาส์/แตะเพื่อหมุนโมเดล 3D</span>
      </div>

      {/* 3D Rotatable Chassis */}
      <div
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="relative flex flex-col items-center justify-center"
      >
        {/* 1. iPhone / Android / In-App Phone 3D Model */}
        {isPhone && (
          <div
            className={cn(
              "relative h-[225px] w-[128px] overflow-hidden rounded-[26px] border-[4px] bg-black shadow-[14px_22px_36px_rgba(0,0,0,0.45)]",
              platform === "iphone"
                ? "border-zinc-500 ring-1 ring-white/30"
                : platform === "android"
                  ? "border-indigo-400/70 ring-1 ring-indigo-300/30"
                  : "border-amber-400/70 ring-1 ring-amber-300/30"
            )}
          >
            {/* Dynamic Island (iPhone) or Punch-hole (Android) */}
            {platform === "iphone" ? (
              <div className="absolute top-2 left-1/2 z-20 h-3 w-12 -translate-x-1/2 rounded-full bg-black ring-1 ring-white/15" />
            ) : (
              <div className="absolute top-2 left-1/2 z-20 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-black ring-1 ring-white/25" />
            )}

            <div className="h-full w-full pt-4">
              <ScreenContent visual={visual} platform={platform} />
            </div>

            {/* Bottom Home Bar */}
            <div className="pointer-events-none absolute bottom-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/45" />
          </div>
        )}

        {/* 2. iPad / Android Tablet 3D Model */}
        {isTablet && (
          <div
            className={cn(
              "relative h-[182px] w-[248px] overflow-hidden rounded-[20px] border-[5px] bg-black shadow-[16px_22px_38px_rgba(0,0,0,0.45)]",
              platform === "ipad"
                ? "border-slate-400 ring-1 ring-white/30"
                : "border-cyan-400/70 ring-1 ring-cyan-300/30"
            )}
          >
            <div className="absolute top-1.5 left-1/2 z-20 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white/30" />
            <div className="h-full w-full">
              <ScreenContent visual={visual} platform={platform} />
            </div>
            {platform === "tablet" && (
              <div className="pointer-events-none absolute -right-1 bottom-4 rounded-l-full bg-cyan-400 px-1.5 py-0.5 text-[7px] font-black text-black">
                S-Pen
              </div>
            )}
          </div>
        )}

        {/* 3. Windows Laptop / MacBook 3D Model */}
        {isLaptop && (
          <div className="flex flex-col items-center">
            {/* Screen Lid */}
            <div
              className={cn(
                "relative h-[152px] w-[244px] overflow-hidden rounded-t-[14px] border-[4px] bg-black shadow-2xl",
                platform === "macos"
                  ? "border-zinc-400 ring-1 ring-white/30"
                  : "border-sky-500/70 ring-1 ring-sky-300/25"
              )}
            >
              {platform === "macos" && (
                <div className="absolute top-0 left-1/2 z-20 h-2.5 w-10 -translate-x-1/2 rounded-b-md bg-black" />
              )}
              <div className="h-full w-full">
                <ScreenContent visual={visual} platform={platform} />
              </div>
            </div>
            {/* Tilted 3D Keyboard Base */}
            <div
              style={{ transform: "rotateX(58deg) translateY(-5px)", transformOrigin: "top center" }}
              className={cn(
                "flex h-[44px] w-[278px] flex-col items-center justify-center gap-1 rounded-b-[14px] border px-4 shadow-[0_18px_24px_rgba(0,0,0,0.45)]",
                platform === "macos"
                  ? "border-zinc-400/60 bg-gradient-to-b from-zinc-300 to-zinc-500 text-zinc-900"
                  : "border-slate-500/60 bg-gradient-to-b from-slate-700 to-slate-900 text-slate-200"
              )}
            >
              <div className="flex w-full justify-between gap-1 text-[7px] font-bold">
                <span className="rounded bg-black/25 px-1.5 py-0.5">
                  {platform === "macos" ? "⌘ Cmd" : "Ctrl"}
                </span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">K</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">F</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">L</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">B</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">S</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5">← →</span>
              </div>
              <div className="h-2.5 w-16 rounded-sm bg-black/20" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
