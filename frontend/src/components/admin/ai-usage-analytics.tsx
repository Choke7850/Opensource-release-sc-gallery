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
import {
  BarChart3,
  Clock,
  GraduationCap,
  RefreshCw,
  ScanFace,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast-provider";
import type { AIAnalyticsRange, AIUsageAnalytics } from "@/types/api";
import { cn } from "@/lib/utils";

const RANGE_OPTIONS: { value: AIAnalyticsRange; label: string }[] = [
  { value: "24h", label: "24 ชม." },
  { value: "7d", label: "7 วัน" },
  { value: "30d", label: "30 วัน" },
  { value: "90d", label: "90 วัน" },
];

interface TimelineSeriesDef {
  key: "face" | "vision_text" | "vision_cat";
  label: string;
  color: string;
  values: number[];
}

function AITimelineChart({
  data,
}: {
  data: AIUsageAnalytics["timeline"];
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series: TimelineSeriesDef[] = useMemo(
    () => [
      {
        key: "face",
        label: "AI ค้นหาใบหน้า",
        color: "#8b5cf6",
        values: data.map((d) => d.face_searches),
      },
      {
        key: "vision_text",
        label: "AI ค้นหาด้วยข้อความ/ภาษาพูด",
        color: "#0ea5e9",
        values: data.map((d) => d.vision_text),
      },
      {
        key: "vision_cat",
        label: "กรองหมวดบริบท AI",
        color: "#10b981",
        values: data.map((d) => d.vision_category),
      },
    ],
    [data]
  );

  const visibleSeries = useMemo(
    () => series.filter((s) => !hidden.has(s.key)),
    [series, hidden]
  );

  const count = data.length;
  const maxVal = useMemo(() => {
    let m = 4;
    for (const s of visibleSeries) {
      for (const v of s.values) {
        if (v > m) m = v;
      }
    }
    return Math.ceil(m * 1.15);
  }, [visibleSeries]);

  const width = 760;
  const height = 220;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xOf = (idx: number) =>
    count <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
  const yOf = (v: number) => padTop + plotH - (Math.max(0, v) / maxVal) * plotH;

  const activeIdx = hoverIdx !== null && hoverIdx < count ? hoverIdx : Math.max(0, count - 1);
  const activePoint = data[activeIdx];

  const tickIndices = useMemo(() => {
    if (count <= 1) return [0];
    const step = Math.max(1, Math.floor((count - 1) / 6));
    const out: number[] = [];
    for (let i = 0; i < count; i += step) out.push(i);
    if (out[out.length - 1] !== count - 1) out.push(count - 1);
    return out;
  }, [count]);

  const toggleKey = (key: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });
  };

  return (
    <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <TrendingUp className="h-4 w-4 text-[var(--accent-purple)]" />
            <span>กราฟแนวโน้มการใช้งาน AI ค้นหาใบหน้า และ AI ค้นหาภาพตามช่วงเวลา</span>
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            เลื่อนเมาส์หรือแตะบนกราฟเพื่อดูยอดแยกแต่ละฟีเจอร์และจำนวนผู้ใช้งานจริงในช่วงเวลานั้น
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {series.map((s) => {
            const isOff = hidden.has(s.key);
            const curVal = s.values[activeIdx] ?? 0;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleKey(s.key)}
                className={cn(
                  "tabular-nums inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-opacity",
                  isOff
                    ? "border-[var(--hairline)] bg-transparent text-[var(--text-muted)] opacity-45"
                    : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
                )}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.label}:</span>
                <span>{curVal.toLocaleString("th-TH")}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span className="tabular-nums font-medium text-[var(--text-secondary)]">
          ช่วงที่เลือก: {activePoint?.label ?? "-"} • ผู้ใช้ไม่ซ้ำ{" "}
          {(activePoint?.unique_users ?? 0).toLocaleString("th-TH")} คน
        </span>
        <span className="tabular-nums">
          รวมทั้งหมดในช่วงนี้:{" "}
          {(
            (activePoint?.face_searches ?? 0) +
            (activePoint?.vision_text ?? 0) +
            (activePoint?.vision_category ?? 0)
          ).toLocaleString("th-TH")}{" "}
          ครั้ง
        </span>
      </div>

      {count === 0 ? (
        <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
          ยังไม่มีข้อมูลการใช้งาน AI ในช่วงเวลาที่เลือก
        </div>
      ) : (
        <div className="relative w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const normX = (((e.clientX - rect.left) / rect.width) * width - padLeft) / plotW;
              const idx = Math.round(Math.max(0, Math.min(1, normX)) * (count - 1));
              setHoverIdx(idx);
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const normX = (((t.clientX - rect.left) / rect.width) * width - padLeft) / plotW;
              const idx = Math.round(Math.max(0, Math.min(1, normX)) * (count - 1));
              setHoverIdx(idx);
            }}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
              const y = padTop + plotH * (1 - f);
              const val = Math.round(maxVal * f);
              return (
                <g key={i}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="currentColor"
                    className="text-[var(--hairline)]"
                    strokeDasharray={i === 0 ? undefined : "3 3"}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[var(--text-muted)] text-[10px]"
                  >
                    {val.toLocaleString("th-TH")}
                  </text>
                </g>
              );
            })}

            {visibleSeries.map((s) => {
              const pts = s.values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`);
              const linePath = `M ${pts.join(" L ")}`;
              const areaPath = `${linePath} L ${xOf(count - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${xOf(0).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;
              return (
                <g key={s.key}>
                  <path d={areaPath} fill={s.color} fillOpacity={0.11} />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Hover vertical indicator & dots */}
            <line
              x1={xOf(activeIdx)}
              y1={padTop}
              x2={xOf(activeIdx)}
              y2={padTop + plotH}
              stroke="currentColor"
              className="text-[var(--text-muted)]"
              strokeDasharray="3 3"
              strokeWidth={1}
              opacity={0.6}
            />
            {visibleSeries.map((s) => (
              <circle
                key={`dot-${s.key}`}
                cx={xOf(activeIdx)}
                cy={yOf(s.values[activeIdx] ?? 0)}
                r={4}
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={2}
              />
            ))}

            {tickIndices.map((idx) => (
              <text
                key={`x-${idx}`}
                x={xOf(idx)}
                y={height - 6}
                textAnchor="middle"
                className="fill-[var(--text-muted)] text-[10px]"
              >
                {data[idx]?.label ?? ""}
              </text>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

function HourlyFrequencyChart({
  hours,
  peakHour,
}: {
  hours: AIUsageAnalytics["hourly_frequency"];
  peakHour: number;
}) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const maxTotal = useMemo(
    () => Math.max(1, ...hours.map((h) => h.total)),
    [hours]
  );

  const periodSums = useMemo(() => {
    const sumRange = (hrs: number[]) =>
      hrs.reduce((acc, h) => acc + (hours[h]?.total ?? 0), 0);
    return [
      { label: "เช้า (06–11 น.)", value: sumRange([6, 7, 8, 9, 10, 11]) },
      { label: "กลางวัน/บ่าย (12–15 น.)", value: sumRange([12, 13, 14, 15]) },
      { label: "หลังเลิกเรียน (16–19 น.)", value: sumRange([16, 17, 18, 19]) },
      { label: "ค่ำ/ดึก (20–05 น.)", value: sumRange([20, 21, 22, 23, 0, 1, 2, 3, 4, 5]) },
    ];
  }, [hours]);

  const activeH = hoverHour !== null ? hours[hoverHour] : hours[peakHour];

  return (
    <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Clock className="h-4 w-4 text-sky-500" />
            <span>กราฟความถี่การใช้งาน AI ตลอด 24 ชั่วโมง (เวลาไทย)</span>
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            แสดงช่วงเวลาที่นักเรียนและผู้ใช้งานเรียก AI ค้นหาใบหน้า (ม่วง) และ AI ค้นหาภาพ (ฟ้า) หนาแน่นที่สุด
          </p>
        </div>
        {activeH && (
          <div className="tabular-nums rounded-2xl bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px]">
            <span className="font-semibold text-[var(--text-primary)]">
              เวลา {String(activeH.hour).padStart(2, "0")}:00–{String(activeH.hour).padStart(2, "0")}:59 น.
            </span>
            <span className="mx-1.5 text-[var(--text-muted)]">•</span>
            <span className="text-violet-500 font-semibold">ใบหน้า {activeH.face_searches}</span>
            <span className="mx-1.5 text-[var(--text-muted)]">|</span>
            <span className="text-sky-500 font-semibold">ค้นหาภาพ {activeH.vision_searches}</span>
          </div>
        )}
      </div>

      {/* 24-hour stacked bar chart */}
      <div className="mt-4 flex h-44 items-end gap-1 sm:gap-1.5">
        {hours.map((h) => {
          const totalPct = (h.total / maxTotal) * 100;
          const facePct = h.total > 0 ? (h.face_searches / h.total) * totalPct : 0;
          const visionPct = Math.max(0, totalPct - facePct);
          const isPeak = h.hour === peakHour && h.total > 0;
          const isHovered = hoverHour === h.hour;
          return (
            <button
              key={h.hour}
              type="button"
              onMouseEnter={() => setHoverHour(h.hour)}
              onMouseLeave={() => setHoverHour(null)}
              onFocus={() => setHoverHour(h.hour)}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1 focus:outline-none"
              title={`${h.label} น.: รวม ${h.total} ครั้ง (ใบหน้า ${h.face_searches}, ค้นหาภาพ ${h.vision_searches})`}
            >
              <div className="flex h-36 w-full flex-col justify-end overflow-hidden rounded-t-md bg-[var(--surface-subtle)]/60">
                {visionPct > 0 && (
                  <div
                    className={cn(
                      "w-full transition-all",
                      isHovered ? "bg-sky-400" : "bg-sky-500/85"
                    )}
                    style={{ height: `${Math.max(visionPct, 2)}%` }}
                  />
                )}
                {facePct > 0 && (
                  <div
                    className={cn(
                      "w-full transition-all",
                      isHovered ? "bg-violet-400" : "bg-violet-500"
                    )}
                    style={{ height: `${Math.max(facePct, 2)}%` }}
                  />
                )}
              </div>
              <span
                className={cn(
                  "tabular-nums text-[9px]",
                  isPeak
                    ? "font-bold text-[var(--accent-purple)]"
                    : "text-[var(--text-muted)]"
                )}
              >
                {h.hour % 2 === 0 || isPeak ? String(h.hour).padStart(2, "0") : ""}
              </span>
            </button>
          );
        })}
      </div>

      {/* Period Summary Pills */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {periodSums.map((p) => (
          <div
            key={p.label}
            className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]/50 px-3 py-2"
          >
            <p className="text-[10px] text-[var(--text-muted)]">{p.label}</p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-[var(--text-primary)]">
              {p.value.toLocaleString("th-TH")} <span className="text-[10px] font-normal text-[var(--text-muted)]">ครั้ง</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AIUsageAnalyticsPanel() {
  const { pushToast } = useToast();
  const [range, setRange] = useState<AIAnalyticsRange>("7d");
  const [data, setData] = useState<AIUsageAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [gradeMetric, setGradeMetric] = useState<"users" | "uses">("users");
  const [expandQueries, setExpandQueries] = useState(false);
  const [querySearch, setQuerySearch] = useState("");
  const [expandCategories, setExpandCategories] = useState(false);

  const loadAnalytics = useCallback(
    async (r: AIAnalyticsRange, silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiFetch<AIUsageAnalytics>(`/api/v1/admin/ai/analytics?range=${r}`);
        setData(res.data);
      } catch (err) {
        if (!silent) {
          const msg = err instanceof ApiError ? err.message : "โหลดสถิติการใช้งาน AI ไม่สำเร็จ";
          pushToast({ title: "โหลดสถิติไม่สำเร็จ", description: msg, tone: "error" });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadAnalytics(range, false);
  }, [range, loadAnalytics]);

  const summary = data?.summary;
  const maxGradeValue = useMemo(() => {
    if (!data?.by_grade?.length) return 1;
    return Math.max(
      1,
      ...data.by_grade.map((g) =>
        gradeMetric === "users" ? Math.max(g.unique_users, g.consented_users) : g.total_uses
      )
    );
  }, [data, gradeMetric]);

  const totalDeviceUses = useMemo(
    () => (data?.by_device ?? []).reduce((acc, d) => acc + d.count, 0),
    [data]
  );

  return (
    <div className="space-y-5">
      {/* Toolbar: Range Selector & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--accent-purple)]" />
          <span className="text-xs font-bold text-[var(--text-primary)]">
            สถิติผู้ใช้งาน AI แยกตามระดับชั้น ช่วงเวลา และประเภทการค้นหา
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-1 ring-1 ring-[var(--hairline)]">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                  range === opt.value
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAnalytics(range, false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>อัปเดต</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              ผู้ใช้งาน AI รวม (ไม่ซ้ำ)
            </span>
            <Users className="h-4 w-4 text-[var(--accent-purple)]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {(summary?.total_unique_users ?? 0).toLocaleString("th-TH")}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">คน</span>
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
            ค้นหาใบหน้า {(summary?.face_search_users ?? 0).toLocaleString("th-TH")} • ค้นหาภาพ{" "}
            {(summary?.vision_search_users ?? 0).toLocaleString("th-TH")}
          </p>
        </div>

        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              ยืนยันสิทธิ์ PDPA ใบหน้า (สะสม)
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {(summary?.total_face_consented ?? 0).toLocaleString("th-TH")}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">คน</span>
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
            บันทึกโปรไฟล์ {(summary?.total_face_profiles ?? 0).toLocaleString("th-TH")} • แบน Face-Lock{" "}
            {(summary?.total_face_banned ?? 0).toLocaleString("th-TH")}
          </p>
        </div>

        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              จำนวนครั้งใช้งาน AI ทั้งหมด
            </span>
            <Sparkles className="h-4 w-4 text-sky-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {(summary?.total_ai_searches ?? 0).toLocaleString("th-TH")}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">ครั้ง</span>
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
            ใบหน้า {(summary?.face_searches ?? 0).toLocaleString("th-TH")} • ข้อความ{" "}
            {(summary?.vision_text_searches ?? 0).toLocaleString("th-TH")} • หมวด AI{" "}
            {(summary?.vision_category_filters ?? 0).toLocaleString("th-TH")}
          </p>
        </div>

        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              ช่วงเวลาพีค & ความเร็วตอบสนอง
            </span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {summary && summary.peak_hour_count > 0
              ? `${String(summary.peak_hour).padStart(2, "0")}:00 น.`
              : "-"}
            {summary && summary.peak_hour_count > 0 && (
              <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                ({summary.peak_hour_count} ครั้ง)
              </span>
            )}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
            Face {summary?.face_avg_latency_ms ?? 0} ms • Vision {summary?.vision_avg_latency_ms ?? 0} ms
          </p>
        </div>
      </section>

      {/* Timeline & 24h Frequency Charts */}
      <AITimelineChart data={data?.timeline ?? []} />
      <HourlyFrequencyChart
        hours={data?.hourly_frequency ?? []}
        peakHour={summary?.peak_hour ?? 0}
      />

      {/* Grade Level Breakdown + Top Classrooms */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* By Grade (ม.1 - ม.6 + Staff / Guest) */}
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <GraduationCap className="h-4 w-4 text-[var(--accent-purple)]" />
                <span>การใช้งาน AI แยกตามระดับชั้น (ม.1 – ม.6)</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                เปรียบเทียบจำนวนผู้ใช้ / ความถี่การใช้งาน และผู้ยืนยันสิทธิ์ PDPA ใบหน้าในแต่ละชั้น
              </p>
            </div>
            <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-0.5 text-[10px] ring-1 ring-[var(--hairline)]">
              <button
                type="button"
                onClick={() => setGradeMetric("users")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  gradeMetric === "users"
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)]"
                )}
              >
                จำนวนคน
              </button>
              <button
                type="button"
                onClick={() => setGradeMetric("uses")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  gradeMetric === "uses"
                    ? "bg-[var(--accent-purple)] text-white"
                    : "text-[var(--text-secondary)]"
                )}
              >
                จำนวนครั้ง
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {(data?.by_grade ?? []).map((g) => {
              const primaryVal = gradeMetric === "users" ? g.unique_users : g.total_uses;
              const faceVal = gradeMetric === "users" ? g.face_users : g.face_searches;
              const visionVal = gradeMetric === "users" ? g.vision_users : g.vision_searches;
              const barPct = Math.min(100, Math.round((primaryVal / maxGradeValue) * 100));
              const faceShare =
                faceVal + visionVal > 0 ? Math.round((faceVal / (faceVal + visionVal)) * 100) : 0;

              return (
                <div key={g.grade} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">{g.grade}</span>
                      {g.consented_users > 0 && (
                        <span className="tabular-nums rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                          PDPA {g.consented_users} คน
                        </span>
                      )}
                    </div>
                    <div className="tabular-nums flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span className="text-violet-500">ใบหน้า {faceVal}</span>
                      <span className="text-[var(--text-muted)]">/</span>
                      <span className="text-sky-500">ค้นหาภาพ {visionVal}</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        = {primaryVal.toLocaleString("th-TH")} {gradeMetric === "users" ? "คน" : "ครั้ง"}
                      </span>
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    {primaryVal > 0 && (
                      <div className="flex h-full" style={{ width: `${Math.max(barPct, 3)}%` }}>
                        {faceVal > 0 && (
                          <div
                            className="h-full bg-violet-500"
                            style={{ width: `${Math.max(faceShare, 8)}%` }}
                          />
                        )}
                        {visionVal > 0 && (
                          <div
                            className="h-full flex-1 bg-sky-500"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Classrooms */}
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <ScanFace className="h-4 w-4 text-emerald-500" />
                <span>อันดับห้องเรียนที่ใช้งาน AI มากที่สุด (Top 15)</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                แยกตามห้องเรียนจริงของนักเรียนที่เข้าสู่ระบบด้วยอีเมลโรงเรียน
              </p>
            </div>
          </div>

          {(data?.top_classrooms ?? []).length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-2xl bg-[var(--surface-subtle)]/50 text-xs text-[var(--text-muted)]">
              ยังไม่มีข้อมูลห้องเรียนที่เข้าใช้งาน AI ในช่วงเวลานี้
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--surface)] text-[10px] uppercase text-[var(--text-muted)]">
                  <tr className="border-b border-[var(--hairline)]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">ห้องเรียน</th>
                    <th className="py-2 pr-2 text-right">ผู้ใช้</th>
                    <th className="py-2 pr-2 text-right">PDPA</th>
                    <th className="py-2 pr-2 text-right">ใบหน้า</th>
                    <th className="py-2 text-right">ค้นหาภาพ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]/60">
                  {(data?.top_classrooms ?? []).map((c, idx) => (
                    <tr key={c.class_room} className="hover:bg-[var(--surface-subtle)]/50">
                      <td className="tabular-nums py-2 pr-2 text-[11px] font-semibold text-[var(--text-muted)]">
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-2 font-semibold text-[var(--text-primary)]">
                        {c.class_room}
                      </td>
                      <td className="tabular-nums py-2 pr-2 text-right text-[var(--text-primary)]">
                        {c.unique_users}
                      </td>
                      <td className="tabular-nums py-2 pr-2 text-right text-emerald-500">
                        {c.consented_users}
                      </td>
                      <td className="tabular-nums py-2 pr-2 text-right text-violet-500">
                        {c.face_searches}
                      </td>
                      <td className="tabular-nums py-2 text-right text-sky-500">
                        {c.vision_searches}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Deep Analytics: Top 20+ Search Queries (Expandable), Top 20+ AI Categories (Expandable), Device Breakdown */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* Top Queries: Top 20 + Expand All + Search */}
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Search className="h-4 w-4 text-sky-500" />
                <span>คำค้นหา AI ยอดนิยม ({expandQueries ? "ทั้งหมด" : "Top 20"})</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                รวมทั้งหมด {(data?.top_queries ?? []).length.toLocaleString("th-TH")} คำค้นหาในช่วงเวลาที่เลือก
              </p>
            </div>
            {(data?.top_queries ?? []).length > 20 && (
              <button
                type="button"
                onClick={() => setExpandQueries((v) => !v)}
                className="rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)] hover:bg-[var(--accent-purple)] hover:text-white"
              >
                {expandQueries
                  ? "ย่อเหลือ 20 อันดับ"
                  : `ขยายดูทั้งหมด (${(data?.top_queries ?? []).length})`}
              </button>
            )}
          </div>

          {(data?.top_queries ?? []).length > 8 && (
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={querySearch}
                onChange={(e) => {
                  setQuerySearch(e.target.value);
                  if (e.target.value.trim()) setExpandQueries(true);
                }}
                placeholder="กรองคำค้นหา..."
                className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>
          )}

          {(() => {
            const allQ = data?.top_queries ?? [];
            const qFilter = querySearch.trim().toLowerCase();
            const filteredQ = qFilter
              ? allQ.filter((x) => x.query.toLowerCase().includes(qFilter))
              : allQ;
            const visibleQ = expandQueries || qFilter ? filteredQ : filteredQ.slice(0, 20);
            const maxQ = Math.max(1, allQ[0]?.count ?? 1);

            if (visibleQ.length === 0) {
              return <p className="py-6 text-center text-xs text-[var(--text-muted)]">ยังไม่มีคำค้นหาในช่วงเวลานี้</p>;
            }
            return (
              <div className="max-h-[440px] space-y-1.5 overflow-y-auto pr-1">
                {visibleQ.map((q, idx) => {
                  const pct = Math.max(4, Math.round((q.count / maxQ) * 100));
                  return (
                    <div
                      key={q.query}
                      className="rounded-xl bg-[var(--surface-subtle)]/65 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="tabular-nums w-6 shrink-0 text-[10px] font-bold text-[var(--text-muted)]">
                            #{idx + 1}
                          </span>
                          <span className="truncate font-semibold text-[var(--text-primary)]">
                            {q.query}
                          </span>
                        </div>
                        <span className="tabular-nums shrink-0 text-[11px] font-semibold text-sky-400">
                          {q.count.toLocaleString("th-TH")} ครั้ง{" "}
                          <span className="font-normal text-[var(--text-muted)]">
                            ({q.unique_users} คน)
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface)]">
                        <div
                          className="h-full rounded-full bg-sky-500/80"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Top AI Categories (Top 20 + Expand All) */}
        <div className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Tag className="h-4 w-4 text-emerald-500" />
                <span>หมวดบริบท AI ที่ถูกกรองบ่อยที่สุด ({expandCategories ? "ทั้งหมด" : "Top 20"})</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                พบการกรอง {(data?.top_categories ?? []).length.toLocaleString("th-TH")} หมวดหมู่ในช่วงเวลาที่เลือก
              </p>
            </div>
            {(data?.top_categories ?? []).length > 20 && (
              <button
                type="button"
                onClick={() => setExpandCategories((v) => !v)}
                className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500 hover:text-white"
              >
                {expandCategories
                  ? "ย่อเหลือ 20 อันดับ"
                  : `ขยายดูทั้งหมด (${(data?.top_categories ?? []).length})`}
              </button>
            )}
          </div>
          {(() => {
            const allC = data?.top_categories ?? [];
            const visibleC = expandCategories ? allC : allC.slice(0, 20);
            const maxC = Math.max(1, allC[0]?.count ?? 1);
            if (visibleC.length === 0) {
              return <p className="py-6 text-center text-xs text-[var(--text-muted)]">ยังไม่มีการกรองหมวด AI ในช่วงเวลานี้</p>;
            }
            return (
              <div className="max-h-[440px] space-y-1.5 overflow-y-auto pr-1">
                {visibleC.map((cat, idx) => {
                  const pct = Math.max(4, Math.round((cat.count / maxC) * 100));
                  return (
                    <div
                      key={cat.category}
                      className="rounded-xl bg-[var(--surface-subtle)]/65 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="tabular-nums w-6 shrink-0 text-[10px] font-bold text-[var(--text-muted)]">
                            #{idx + 1}
                          </span>
                          <span className="truncate font-semibold text-[var(--text-primary)]">
                            {cat.category}
                          </span>
                        </div>
                        <span className="tabular-nums shrink-0 text-[11px] font-semibold text-emerald-400">
                          {cat.count.toLocaleString("th-TH")} ครั้ง{" "}
                          <span className="font-normal text-[var(--text-muted)]">
                            ({cat.unique_users} คน)
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface)]">
                        <div
                          className="h-full rounded-full bg-emerald-500/80"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </section>

      {/* Device Breakdown (Full Width Clear Card) */}
      <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <Smartphone className="h-4 w-4 text-[var(--accent-purple)]" />
          <span>สัดส่วนอุปกรณ์ที่ใช้งาน AI (Face &amp; Vision)</span>
        </h3>
        {(data?.by_device ?? []).length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">ยังไม่มีข้อมูลอุปกรณ์ในช่วงเวลานี้</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {(data?.by_device ?? []).map((d) => {
              const pct =
                totalDeviceUses > 0 ? Math.round((d.count / totalDeviceUses) * 100) : 0;
              return (
                <div key={d.device} className="rounded-2xl bg-[var(--surface-subtle)]/65 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{d.device}</span>
                    <span className="tabular-nums font-bold text-[var(--accent-purple-text)]">
                      {pct}%
                    </span>
                  </div>
                  <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                    {d.count.toLocaleString("th-TH")} ครั้ง • {d.unique_users.toLocaleString("th-TH")} คน
                  </p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-purple)]"
                      style={{ width: `${Math.max(pct, 3)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
