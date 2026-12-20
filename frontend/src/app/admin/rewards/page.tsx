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
import { useEffect, useState } from "react";
import { Award, Camera, Crown, Download, Heart, RefreshCw, Sparkles, Trophy, Users } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { ROLE_LABELS_TH, type UserRole } from "@/types/api";
import { cn } from "@/lib/utils";

interface RewardBadgeStat {
  code: string;
  title: string;
  description: string;
  category: string;
  target: number;
  tier: string;
  emoji: string;
  total_unlocks: number;
  rarity_pct: number;
}

interface AdminTopEarnerRow {
  user_id: string;
  display_name: string;
  email: string;
  class_room?: string;
  unlocked_count: number;
  photos_viewed: number;
  photos_liked: number;
  photos_saved: number;
  photos_downloaded: number;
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
  award_tier: string;
  award_emoji: string;
  rank: number;
}

interface AdminRewardsOverview {
  total_users: number;
  total_active_earners: number;
  total_unlocks: number;
  total_gallery_photos: number;
  badge_stats: RewardBadgeStat[];
  top_earners: AdminTopEarnerRow[];
  uploader_awards: AdminUploadAwardRow[];
}

export default function AdminRewardsPage() {
  const [data, setData] = useState<AdminRewardsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AdminRewardsOverview>("/api/v1/admin/rewards/overview");
      setData(res.data ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-[var(--text-primary)]">
              <Trophy className="h-5 w-5 text-amber-400" />
              <span>รางวัล & สถิติความสำเร็จ (นักเรียน + ช่างภาพแอดมิน)</span>
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              ติดตามอัตราการปลดล็อกรางวัลทั้ง 24 เหรียญ, อันดับนักเรียนสายสะสม และรางวัลอัปโหลดของทีมช่างภาพ (มากที่สุด → น้อยที่สุด)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>รีเฟรชข้อมูล</span>
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "ผู้ใช้ในระบบทั้งหมด", val: data?.total_users ?? 0, icon: Users, color: "text-sky-400" },
            { label: "ผู้ที่ปลดล็อกรางวัลแล้ว", val: data?.total_active_earners ?? 0, icon: Award, color: "text-emerald-400" },
            { label: "จำนวนป้ายที่ปลดล็อกรวม", val: data?.total_unlocks ?? 0, icon: Trophy, color: "text-amber-400" },
            { label: "รูปภาพทั้งหมดในคลัง", val: data?.total_gallery_photos ?? 0, icon: Camera, color: "text-purple-400" },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--text-muted)]">{k.label}</span>
                <k.icon className={cn("h-4 w-4", k.color)} />
              </div>
              <p className="tabular-nums mt-1.5 text-2xl font-black text-[var(--text-primary)]">
                {k.val.toLocaleString("th-TH")}
              </p>
            </div>
          ))}
        </div>

        {/* Admin & Photographer Upload Awards (Highest to Lowest) */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <Crown className="h-4 w-4 text-yellow-400" />
                <span>รางวัลแอดมิน & ช่างภาพ (เรียงจากอัปโหลดมากที่สุด → น้อยที่สุด)</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                แสดงจำนวนภาพที่อัปโหลดจริงในคลัง กิจกรรมที่ดูแล ยอดถูกใจ และยอดดาวน์โหลดสะสม
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--text-muted)]">
                  <th className="py-2.5 pr-3 font-semibold">อันดับ</th>
                  <th className="py-2.5 pr-3 font-semibold">ช่างภาพ / แอดมิน</th>
                  <th className="py-2.5 pr-3 font-semibold">รางวัลที่ได้รับ</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">รูปที่อัปโหลด</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">กิจกรรม</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">ถูกใจรวม</th>
                  <th className="py-2.5 text-right font-semibold">ดาวน์โหลดรวม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(data?.uploader_awards ?? []).map((row) => (
                  <tr key={row.user_id} className="hover:bg-[var(--surface-subtle)]/50">
                    <td className="tabular-nums py-3 pr-3 font-black text-[var(--text-primary)]">
                      #{row.rank}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        {row.avatar_url ? (
                          <img
                            src={row.avatar_url}
                            alt={row.display_name}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-purple)] text-xs font-bold text-white">
                            {row.display_name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div>
                          <p className="font-semibold text-[var(--text-primary)]">
                            {row.display_name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {ROLE_LABELS_TH[row.role as UserRole] ?? row.role}
                            {row.department ? ` • ${row.department}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                        <span>{row.award_emoji}</span>
                        <span>{row.award_title}</span>
                      </span>
                    </td>
                    <td className="tabular-nums py-3 pr-3 text-right font-bold text-[var(--text-primary)]">
                      {row.uploaded_photos.toLocaleString("th-TH")}
                    </td>
                    <td className="tabular-nums py-3 pr-3 text-right text-[var(--text-secondary)]">
                      {row.events_covered}
                    </td>
                    <td className="tabular-nums py-3 pr-3 text-right text-rose-400">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3" />
                        {row.total_likes.toLocaleString("th-TH")}
                      </span>
                    </td>
                    <td className="tabular-nums py-3 text-right text-emerald-400">
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3 w-3" />
                        {row.total_downloads.toLocaleString("th-TH")}
                      </span>
                    </td>
                  </tr>
                ))}
                {!loading && (data?.uploader_awards?.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                      ยังไม่มีข้อมูลช่างภาพ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* All 24 Badges Unlock & Rarity Breakdown */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            <Sparkles className="h-4 w-4 text-fuchsia-400" />
            <span>รายละเอียดรางวัลทั้ง 24 เหรียญ & เปอร์เซ็นต์ความหายาก</span>
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.badge_stats ?? []).map((b) => (
              <div
                key={b.code}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/60 p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-2xl">{b.emoji}</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {b.title}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">
                      เป้า {b.target.toLocaleString("th-TH")} • {b.tier.toUpperCase()}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums text-xs font-extrabold text-[var(--text-primary)]">
                    {b.total_unlocks.toLocaleString("th-TH")} คน
                  </p>
                  <p className="tabular-nums text-[10px] font-semibold text-amber-400">
                    {b.rarity_pct.toFixed(1)}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Top 30 Student Earners */}
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            <Award className="h-4 w-4 text-emerald-400" />
            <span>Top 30 ผู้ใช้งานที่สะสมรางวัลมากที่สุด</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-semibold">#</th>
                  <th className="py-2 pr-3 font-semibold">ผู้ใช้งาน</th>
                  <th className="py-2 pr-3 text-right font-semibold">รางวัลที่ปลดล็อก</th>
                  <th className="py-2 pr-3 text-right font-semibold">ดูรูป</th>
                  <th className="py-2 pr-3 text-right font-semibold">กดใจ</th>
                  <th className="py-2 pr-3 text-right font-semibold">บันทึก</th>
                  <th className="py-2 text-right font-semibold">ดาวน์โหลด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(data?.top_earners ?? []).map((u, i) => (
                  <tr key={u.user_id} className="hover:bg-[var(--surface-subtle)]/50">
                    <td className="tabular-nums py-2.5 pr-3 font-bold text-[var(--text-muted)]">
                      {i + 1}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[var(--text-primary)]">{u.display_name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {u.email}
                        {u.class_room ? ` • ${u.class_room}` : ""}
                      </p>
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right font-black text-amber-400">
                      {u.unlocked_count} / 24
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right text-[var(--text-secondary)]">
                      {u.photos_viewed.toLocaleString("th-TH")}
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right text-rose-400">
                      {u.photos_liked.toLocaleString("th-TH")}
                    </td>
                    <td className="tabular-nums py-2.5 pr-3 text-right text-amber-300">
                      {u.photos_saved.toLocaleString("th-TH")}
                    </td>
                    <td className="tabular-nums py-2.5 text-right text-emerald-400">
                      {u.photos_downloaded.toLocaleString("th-TH")}
                    </td>
                  </tr>
                ))}
                {!loading && (data?.top_earners?.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                      ยังไม่มีผู้ใช้งานที่ปลดล็อกรางวัล
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
  );
}
