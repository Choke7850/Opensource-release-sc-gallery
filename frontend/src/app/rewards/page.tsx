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
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Bookmark,
  Clock,
  Crown,
  Download,
  Eye,
  Heart,
  Lock,
  LogIn,
  Music,
  Share2,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import {
  flushRewardsSync,
  getGuestDaysRemaining,
  readGuestRewardsCookie,
  trackRewardSignal,
} from "@/lib/rewards-tracker";
import { playRewardFanfare, playTapSound } from "@/lib/sound-engine";
import {
  shareOrDownloadRewardCard,
  type RewardTier,
} from "@/components/rewards/reward-story-card";
import { cn } from "@/lib/utils";

interface RewardBadgeProgress {
  code: string;
  title: string;
  description: string;
  category: string;
  metric: string;
  target: number;
  tier: RewardTier;
  emoji: string;
  accent: string;
  unlocked: boolean;
  progress: number;
  progress_pct: number;
  unlock_rank?: number;
  unlocked_at?: string;
  total_unlocks: number;
  rarity_pct: number;
  is_new?: boolean;
}

interface UserRewardCounters {
  photos_viewed: number;
  photos_liked: number;
  photos_saved: number;
  photos_downloaded: number;
  stories_shared: number;
  ai_searches: number;
  face_searches: number;
}

interface AdminUploadAwardRow {
  user_id: string;
  display_name: string;
  nickname?: string;
  department?: string;
  avatar_url?: string;
  role: string;
  uploaded_photos: number;
  total_likes: number;
  total_downloads: number;
  total_views: number;
  events_covered: number;
  award_title: string;
  award_tier: RewardTier;
  award_emoji: string;
  rank: number;
}

interface UserRewardsResponse {
  total_gallery_photos: number;
  total_users: number;
  unlocked_count: number;
  total_badges: number;
  counters: UserRewardCounters;
  badges: RewardBadgeProgress[];
  newly_unlocked: string[];
  my_admin_award?: AdminUploadAwardRow;
}

interface PublicRewardsCatalog {
  total_gallery_photos: number;
  total_users: number;
  badges: RewardBadgeProgress[];
}

const TIER_STYLES: Record<
  RewardTier,
  { border: string; glow: string; pill: string; label: string; grad: string }
> = {
  bronze: {
    border: "border-amber-600/45",
    glow: "from-amber-700/20 via-orange-600/10 to-transparent",
    pill: "bg-amber-600/20 text-amber-300 border-amber-500/40",
    label: "Bronze",
    grad: "from-amber-600 to-orange-500",
  },
  silver: {
    border: "border-slate-400/45",
    glow: "from-slate-400/20 via-slate-500/10 to-transparent",
    pill: "bg-slate-400/20 text-slate-200 border-slate-400/40",
    label: "Silver",
    grad: "from-slate-300 to-slate-500",
  },
  gold: {
    border: "border-yellow-400/55",
    glow: "from-yellow-400/25 via-amber-500/12 to-transparent",
    pill: "bg-yellow-400/20 text-yellow-200 border-yellow-400/50",
    label: "Gold",
    grad: "from-yellow-400 via-amber-400 to-orange-500",
  },
  diamond: {
    border: "border-cyan-400/55",
    glow: "from-cyan-400/25 via-indigo-500/15 to-transparent",
    pill: "bg-cyan-400/20 text-cyan-200 border-cyan-400/50",
    label: "Diamond",
    grad: "from-cyan-400 via-sky-400 to-indigo-500",
  },
  mythic: {
    border: "border-fuchsia-400/65",
    glow: "from-fuchsia-500/30 via-purple-500/18 to-rose-500/12",
    pill: "bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/60",
    label: "Mythic",
    grad: "from-fuchsia-500 via-purple-500 to-rose-500",
  },
};

const CATEGORIES = [
  { id: "all", label: "ทั้งหมด" },
  { id: "viewing", label: "การดูรูป" },
  { id: "likes", label: "กดถูกใจ" },
  { id: "saves", label: "บันทึก" },
  { id: "downloads", label: "ดาวน์โหลด" },
  { id: "stories", label: "IG Story" },
  { id: "ai", label: "พลัง AI" },
];

export default function RewardsPage() {
  const { user, loading: authLoading, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<UserRewardsResponse | null>(null);
  const [guestDaysLeft, setGuestDaysLeft] = useState<number>(15);
  const [activeCat, setActiveCat] = useState<string>("all");
  const [selectedBadge, setSelectedBadge] = useState<RewardBadgeProgress | null>(null);
  const [exportingMode, setExportingMode] = useState<"share" | "download" | null>(null);

  const loadRewards = useCallback(async () => {
    setLoading(true);
    try {
      if (user) {
        await flushRewardsSync();
        const res = await apiFetch<UserRewardsResponse>("/api/v1/rewards/me");
        if (res.data) {
          setData(res.data);
          if (res.data.newly_unlocked && res.data.newly_unlocked.length > 0) {
            playRewardFanfare();
            pushToast({
              title: `ปลดล็อกรางวัลใหม่ ${res.data.newly_unlocked.length} เหรียญ!`,
              description: "แตะที่ป้ายรางวัลเพื่อแชร์ลง IG Story หรือบันทึกการ์ดสวยๆ",
              tone: "success",
            });
          }
        }
      } else {
        const res = await apiFetch<PublicRewardsCatalog>("/api/v1/rewards/catalog");
        const guest = readGuestRewardsCookie();
        setGuestDaysLeft(getGuestDaysRemaining(guest));
        const counters: UserRewardCounters = {
          photos_viewed: guest.photos_viewed,
          photos_liked: guest.photos_liked,
          photos_saved: guest.photos_saved,
          photos_downloaded: guest.photos_downloaded,
          stories_shared: guest.stories_shared,
          ai_searches: guest.ai_searches,
          face_searches: guest.face_searches,
        };
        const rawBadges = res.data?.badges ?? [];
        const badges: RewardBadgeProgress[] = rawBadges.map((b) => {
          let prog = 0;
          if (b.metric === "photos_viewed") prog = counters.photos_viewed;
          else if (b.metric === "photos_liked") prog = counters.photos_liked;
          else if (b.metric === "photos_saved") prog = counters.photos_saved;
          else if (b.metric === "photos_downloaded") prog = counters.photos_downloaded;
          else if (b.metric === "stories_shared") prog = counters.stories_shared;
          else if (b.metric === "ai_searches") prog = counters.ai_searches + counters.face_searches;
          const pct = Math.min(100, Math.round((prog * 100) / Math.max(1, b.target)));
          return {
            ...b,
            progress: prog,
            progress_pct: pct,
            unlocked: prog >= b.target,
          };
        });
        setData({
          total_gallery_photos: res.data?.total_gallery_photos ?? 0,
          total_users: res.data?.total_users ?? 0,
          unlocked_count: badges.filter((b) => b.unlocked).length,
          total_badges: badges.length,
          counters,
          badges,
          newly_unlocked: [],
        });
      }
    } catch {
      pushToast({ title: "ไม่สามารถโหลดข้อมูลรางวัลได้", tone: "error" });
    } finally {
      setLoading(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    if (authLoading) return;
    void loadRewards();
  }, [authLoading, loadRewards]);

  const filteredBadges = useMemo(() => {
    const list = data?.badges ?? [];
    if (activeCat === "all") return list;
    return list.filter((b) => b.category === activeCat);
  }, [data, activeCat]);

  const handleOpenBadge = (badge: RewardBadgeProgress) => {
    if (badge.unlocked) {
      playRewardFanfare();
    } else {
      playTapSound();
    }
    setSelectedBadge(badge);
  };

  const handleExportBadge = async (
    badge: RewardBadgeProgress,
    mode: "share" | "download"
  ) => {
    setExportingMode(mode);
    try {
      const outcome = await shareOrDownloadRewardCard(
        {
          emoji: badge.emoji,
          title: badge.title,
          subtitle: badge.description,
          tier: badge.tier,
          holderName: user?.display_name || "ผู้เยี่ยมชม SC Gallery",
          rankText: badge.unlock_rank ? `คนที่ #${badge.unlock_rank.toLocaleString("th-TH")}` : "ปลดล็อกแล้ว",
          rarityText: `${badge.rarity_pct.toFixed(1)}% ของผู้ใช้`,
          metricSummary: `ความคืบหน้า ${badge.progress.toLocaleString("th-TH")} / ${badge.target.toLocaleString("th-TH")}`,
        },
        mode
      );
      trackRewardSignal("story");
      playRewardFanfare();
      pushToast({
        title: outcome === "shared" ? "เปิดหน้าต่างแชร์ IG Story แล้ว!" : "บันทึกการ์ดรางวัล 9:16 แล้ว!",
        description: "สามารถอัปโหลดลง Instagram Story ได้ทันที",
        tone: "success",
      });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        pushToast({ title: "ไม่สามารถสร้างการ์ดรางวัลได้", tone: "error" });
      }
    } finally {
      setExportingMode(null);
    }
  };

  const handleExportAdminAward = async (
    award: AdminUploadAwardRow,
    mode: "share" | "download"
  ) => {
    setExportingMode(mode);
    try {
      const outcome = await shareOrDownloadRewardCard(
        {
          emoji: award.award_emoji,
          title: award.award_title,
          subtitle: `อัปโหลดภาพแห่งความทรงจำแล้ว ${award.uploaded_photos.toLocaleString("th-TH")} รูป ครอบคลุม ${award.events_covered} กิจกรรม`,
          tier: award.award_tier,
          holderName: award.display_name,
          rankText: `อันดับ #${award.rank} ช่างภาพสภา`,
          rarityText: `${award.total_downloads.toLocaleString("th-TH")} ดาวน์โหลด`,
          metricSummary: `ถูกใจรวม ${award.total_likes.toLocaleString("th-TH")} ครั้ง`,
          isAdminAward: true,
        },
        mode
      );
      trackRewardSignal("story");
      playRewardFanfare();
      pushToast({
        title: outcome === "shared" ? "แชร์การ์ดช่างภาพลง IG Story แล้ว!" : "บันทึกการ์ดรางวัลช่างภาพแล้ว!",
        tone: "success",
      });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        pushToast({ title: "ไม่สามารถสร้างการ์ดได้", tone: "error" });
      }
    } finally {
      setExportingMode(null);
    }
  };

  return (
    <div className="min-h-dvh pb-20">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 px-3 pt-3 md:px-6">
        <div className="liquid-glass mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full px-4">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-fuchsia-500 to-purple-600 text-white shadow-sm">
                <Trophy className="h-4 w-4" />
              </span>
              <div>
                <h1 className="text-sm font-bold text-[var(--text-primary)] md:text-base">
                  รางวัลของฉัน
                </h1>
                <p className="hidden text-[11px] text-[var(--text-secondary)] sm:block">
                  คลังป้ายความสำเร็จ • ลำดับผู้พิชิต & แชร์ IG Story
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => playRewardFanfare(true)}
              title="ฟังเพลงเอฟเฟกต์ปลดล็อกรางวัล"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Music className="h-3.5 w-3.5 text-fuchsia-400" />
              <span className="hidden sm:inline">เล่นเสียงรางวัล</span>
            </button>
            <ThemeToggleButton className="h-9 w-9 bg-[var(--surface-subtle)]" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-3 pt-6 md:px-6">
        {/* Guest 15-Day Cookie Warning Banner */}
        {!authLoading && !user && (
          <div className="liquid-glass relative overflow-hidden rounded-3xl border border-amber-400/45 bg-gradient-to-r from-amber-500/15 via-purple-500/10 to-rose-500/15 p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
                  <Clock className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    โหมดผู้เยี่ยมชม • เก็บประวัติในคุกกี้เหลืออีก {guestDaysLeft} วัน
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    หากไม่มีการเข้าสู่ระบบภายใน 15 วัน ประวัติรางวัลที่สะสมไว้จะถูกรีเซ็ตอัตโนมัติ — เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu) เพื่อรวมประวัติเดิมเข้าบัญชีถาวรและรับลำดับผู้พิชิต #1, #2, #3!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loginWithGoogle("/rewards")}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white shadow-lg shadow-purple-500/25 hover:bg-[var(--accent-purple-hover)]"
              >
                <LogIn className="h-4 w-4" />
                <span>เข้าสู่ระบบเพื่อบันทึกถาวร</span>
              </button>
            </div>
          </div>
        )}

        {/* Hero Summary Banner */}
        <section className="liquid-glass relative overflow-hidden rounded-3xl border border-[var(--hairline)] p-5 md:p-7">
          <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/15 blur-3xl" />

          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300 ring-1 ring-amber-400/35">
                <Sparkles className="h-3.5 w-3.5" />
                <span>NONWIT ACHIEVEMENT VAULT</span>
              </div>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] md:text-3xl">
                {user ? `คลังรางวัลของ ${user.display_name}` : "คลังรางวัล & ความสำเร็จของฉัน"}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)] md:text-sm">
                สะสมยอดดูภาพ กดหัวใจ บันทึก ดาวน์โหลด แชร์ IG Story และใช้ AI ค้นหา • แตะที่ป้ายรางวัลเพื่อแชร์ลงสตอรี่พร้อมเสียงแฟนแฟร์สุดอลังการ
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/80 px-5 py-3.5">
              <div className="text-right">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">ปลดล็อกแล้ว</p>
                <p className="tabular-nums text-2xl font-black text-[var(--text-primary)]">
                  {data?.unlocked_count ?? 0}
                  <span className="text-sm font-semibold text-[var(--text-muted)]">
                    {" "}
                    / {data?.total_badges ?? 24}
                  </span>
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-fuchsia-500 to-purple-600 text-2xl shadow-lg">
                🏆
              </div>
            </div>
          </div>

          {/* Activity KPI Strip */}
          <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "ดูรูปสะสม", val: data?.counters.photos_viewed ?? 0, icon: Eye, color: "text-sky-400" },
              { label: "กดถูกใจ", val: data?.counters.photos_liked ?? 0, icon: Heart, color: "text-rose-400" },
              { label: "บันทึกรูป", val: data?.counters.photos_saved ?? 0, icon: Bookmark, color: "text-amber-400" },
              { label: "ดาวน์โหลด", val: data?.counters.photos_downloaded ?? 0, icon: Download, color: "text-emerald-400" },
              { label: "แชร์ IG Story", val: data?.counters.stories_shared ?? 0, icon: Share2, color: "text-fuchsia-400" },
              {
                label: "ค้นหาด้วย AI",
                val: (data?.counters.ai_searches ?? 0) + (data?.counters.face_searches ?? 0),
                icon: Sparkles,
                color: "text-purple-400",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--text-muted)]">{stat.label}</span>
                  <stat.icon className={cn("h-3.5 w-3.5", stat.color)} />
                </div>
                <p className="tabular-nums mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                  {stat.val.toLocaleString("th-TH")}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Admin / Photographer Upload Award Spotlight */}
        {data?.my_admin_award && (
          <section className="liquid-glass relative overflow-hidden rounded-3xl border border-yellow-400/50 bg-gradient-to-r from-yellow-500/15 via-amber-500/10 to-fuchsia-500/15 p-5 md:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-600 text-3xl shadow-lg shadow-amber-500/30">
                  {data.my_admin_award.award_emoji}
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400/20 px-2.5 py-0.5 text-[10px] font-bold text-yellow-300">
                    <Crown className="h-3 w-3" />
                    <span>รางวัลทีมงาน / ช่างภาพสภา • อันดับ #{data.my_admin_award.rank}</span>
                  </div>
                  <h3 className="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                    {data.my_admin_award.award_title}
                  </h3>
                  <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                    อัปโหลดแล้ว {data.my_admin_award.uploaded_photos.toLocaleString("th-TH")} รูป •{" "}
                    {data.my_admin_award.events_covered} กิจกรรม • ถูกใจรวม{" "}
                    {data.my_admin_award.total_likes.toLocaleString("th-TH")} • โหลดรวม{" "}
                    {data.my_admin_award.total_downloads.toLocaleString("th-TH")}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingMode !== null}
                  onClick={() => void handleExportAdminAward(data.my_admin_award!, "share")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 via-rose-500 to-amber-500 px-4 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60"
                >
                  <InstagramIcon className="h-4 w-4" />
                  <span>แชร์ IG Story</span>
                </button>
                <button
                  type="button"
                  disabled={exportingMode !== null}
                  onClick={() => void handleExportAdminAward(data.my_admin_award!, "download")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  <span>บันทึกการ์ด</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                playTapSound();
                setActiveCat(cat.id);
              }}
              className={cn(
                "h-9 rounded-full px-4 text-xs font-semibold transition-all",
                activeCat === cat.id
                  ? "bg-[var(--accent-purple)] text-white shadow-sm"
                  : "border border-[var(--hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Badge Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-3xl border border-[var(--hairline)] bg-[var(--surface-subtle)]"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBadges.map((badge) => {
              const style = TIER_STYLES[badge.tier] ?? TIER_STYLES.bronze;
              return (
                <motion.button
                  key={badge.code}
                  type="button"
                  whileHover={{ y: -4, scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleOpenBadge(badge)}
                  className={cn(
                    "group relative flex flex-col justify-between overflow-hidden rounded-3xl border p-5 text-left transition-all",
                    badge.unlocked
                      ? cn("liquid-glass bg-gradient-to-br", style.border, style.glow)
                      : "border-[var(--hairline)] bg-[var(--surface)]/55 opacity-80 hover:opacity-100"
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={cn(
                          "flex h-14 w-14 items-center justify-center rounded-2xl text-3xl shadow-inner",
                          badge.unlocked
                            ? `bg-gradient-to-br ${style.grad} shadow-md`
                            : "bg-[var(--surface-subtle)] grayscale"
                        )}
                      >
                        {badge.unlocked ? badge.emoji : <Lock className="h-6 w-6 text-[var(--text-muted)]" />}
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                            style.pill
                          )}
                        >
                          {style.label}
                        </span>
                        <span className="tabular-nums text-[10px] font-medium text-[var(--text-muted)]">
                          หายาก {badge.rarity_pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-3.5 text-base font-extrabold text-[var(--text-primary)]">
                      {badge.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {badge.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                        {badge.progress.toLocaleString("th-TH")} / {badge.target.toLocaleString("th-TH")}
                      </span>
                      {badge.unlocked ? (
                        <span className="tabular-nums font-bold text-emerald-400">
                          {badge.unlock_rank
                            ? `คนที่ #${badge.unlock_rank.toLocaleString("th-TH")}`
                            : "ปลดล็อกแล้ว ✓"}
                        </span>
                      ) : (
                        <span className="tabular-nums text-[var(--text-muted)]">
                          {badge.progress_pct}%
                        </span>
                      )}
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        style={{ width: `${badge.progress_pct}%` }}
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          badge.unlocked
                            ? `bg-gradient-to-r ${style.grad}`
                            : "bg-[var(--accent-purple)]/75"
                        )}
                      />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </main>

      {/* Spectacular Badge Inspection & IG Story Share Modal */}
      <AnimatePresence>
        {selectedBadge && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            onClick={() => setSelectedBadge(null)}
          >
            <motion.div
              initial={{ scale: 0.86, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 16 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "liquid-glass-strong relative w-full max-w-md overflow-hidden rounded-[2rem] border p-6 text-center shadow-2xl",
                (TIER_STYLES[selectedBadge.tier] ?? TIER_STYLES.gold).border
              )}
            >
              {/* Animated Celebration Particles for Unlocked Badges */}
              {selectedBadge.unlocked && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((deg, idx) => (
                    <motion.span
                      key={deg}
                      initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                      animate={{
                        x: Math.cos((deg * Math.PI) / 180) * 145,
                        y: Math.sin((deg * Math.PI) / 180) * 145 - 30,
                        scale: [0.3, 1.3, 0],
                        opacity: [1, 1, 0],
                      }}
                      transition={{ duration: 1.15, delay: idx * 0.03, ease: "easeOut" }}
                      className="absolute top-28 left-1/2 h-2.5 w-2.5 rounded-full bg-gradient-to-r from-amber-300 via-fuchsia-400 to-cyan-300"
                    />
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedBadge(null)}
                aria-label="ปิด"
                className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>

              <motion.div
                initial={{ scale: 0.6, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 18 }}
                className={cn(
                  "mx-auto mt-2 flex h-28 w-28 items-center justify-center rounded-3xl text-6xl shadow-2xl",
                  selectedBadge.unlocked
                    ? `bg-gradient-to-br ${(TIER_STYLES[selectedBadge.tier] ?? TIER_STYLES.gold).grad}`
                    : "bg-[var(--surface-subtle)] grayscale"
                )}
              >
                {selectedBadge.unlocked ? selectedBadge.emoji : "🔒"}
              </motion.div>

              <span
                className={cn(
                  "mt-4 inline-block rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider",
                  (TIER_STYLES[selectedBadge.tier] ?? TIER_STYLES.gold).pill
                )}
              >
                {(TIER_STYLES[selectedBadge.tier] ?? TIER_STYLES.gold).label} TIER
              </span>

              <h3 className="mt-2.5 text-xl font-black text-[var(--text-primary)]">
                {selectedBadge.title}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {selectedBadge.description}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">ลำดับผู้พิชิต</p>
                  <p className="tabular-nums mt-0.5 text-base font-extrabold text-[var(--text-primary)]">
                    {selectedBadge.unlocked
                      ? selectedBadge.unlock_rank
                        ? `คนที่ #${selectedBadge.unlock_rank.toLocaleString("th-TH")}`
                        : "ปลดล็อกแล้ว"
                      : "ยังไม่ปลดล็อก"}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">โอกาส / ความหายาก</p>
                  <p className="tabular-nums mt-0.5 text-base font-extrabold text-amber-400">
                    {selectedBadge.rarity_pct.toFixed(1)}%
                  </p>
                </div>
              </div>

              {selectedBadge.unlocked ? (
                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    disabled={exportingMode !== null}
                    onClick={() => void handleExportBadge(selectedBadge, "share")}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-fuchsia-500 via-rose-500 to-amber-500 text-xs font-bold text-white shadow-lg shadow-fuchsia-500/25 hover:opacity-95 disabled:opacity-60"
                  >
                    <InstagramIcon className="h-4 w-4" />
                    <span>
                      {exportingMode === "share" ? "กำลังสร้างการ์ด 9:16..." : "แชร์ป้ายรางวัลลง IG Story"}
                    </span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={exportingMode !== null}
                      onClick={() => void handleExportBadge(selectedBadge, "download")}
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      <span>บันทึกรูป PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => playRewardFanfare(true)}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-semibold text-fuchsia-400 hover:bg-[var(--surface-hover)]"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>เล่นเสียง</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
                  ความคืบหน้าของคุณ:{" "}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {selectedBadge.progress.toLocaleString("th-TH")} /{" "}
                    {selectedBadge.target.toLocaleString("th-TH")} ({selectedBadge.progress_pct}%)
                  </strong>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/25">
                    <div
                      style={{ width: `${selectedBadge.progress_pct}%` }}
                      className="h-full rounded-full bg-[var(--accent-purple)]"
                    />
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
