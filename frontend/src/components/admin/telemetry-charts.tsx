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

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export interface ChartSeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
  format?: (v: number) => string;
  dashed?: boolean;
}

interface MultiSeriesAreaChartProps {
  title: string;
  subtitle?: string;
  labels: string[];
  series: ChartSeriesDef[];
  unitSuffix?: string;
  height?: number;
  fixedMax?: number;
  icon?: React.ReactNode;
}

export function MultiSeriesAreaChart({
  title,
  subtitle,
  labels,
  series,
  unitSuffix = "",
  height = 190,
  fixedMax,
  icon,
}: MultiSeriesAreaChartProps) {
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys.has(s.key)),
    [series, hiddenKeys]
  );

  const count = labels.length;
  const maxVal = useMemo(() => {
    if (fixedMax && fixedMax > 0) return fixedMax;
    let m = 1;
    for (const s of visibleSeries) {
      for (const v of s.values) {
        if (v > m) m = v;
      }
    }
    return m * 1.12;
  }, [visibleSeries, fixedMax]);

  const activeIdx = hoverIdx !== null && hoverIdx < count ? hoverIdx : Math.max(0, count - 1);

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });
  };

  const vbW = 720;
  const vbH = height;
  const padTop = 14;
  const padBot = 22;
  const padLeft = 44;
  const padRight = 10;
  const plotW = vbW - padLeft - padRight;
  const plotH = vbH - padTop - padBot;

  const xOf = (idx: number) =>
    count <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
  const yOf = (val: number) =>
    padTop + plotH - (Math.max(0, val) / maxVal) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    y: padTop + plotH * (1 - frac),
    val: maxVal * frac,
  }));

  const formatTick = (v: number) => {
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    if (v >= 100) return String(Math.round(v));
    if (v >= 10) return v.toFixed(0);
    return v.toFixed(1);
  };

  const xLabelIndices = useMemo(() => {
    if (count <= 1) return [0];
    const step = Math.max(1, Math.floor((count - 1) / 5));
    const arr: number[] = [];
    for (let i = 0; i < count; i += step) arr.push(i);
    if (arr[arr.length - 1] !== count - 1) arr.push(count - 1);
    return arr;
  }, [count]);

  return (
    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
      <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {icon}
            <h3 className="text-xs font-semibold text-[var(--text-primary)] md:text-sm">
              {title}
            </h3>
          </div>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{subtitle}</p>
          )}
        </div>

        {/* Series Legend & Toggle Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {series.map((s) => {
            const isHidden = hiddenKeys.has(s.key);
            const curVal = s.values[activeIdx] ?? 0;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={cn(
                  "tabular-nums inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-opacity",
                  isHidden
                    ? "border-[var(--hairline)] bg-transparent text-[var(--text-muted)] opacity-45"
                    : "border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}:</span>
                <span>
                  {s.format ? s.format(curVal) : `${curVal.toLocaleString("th-TH")}${unitSuffix}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Point Timestamp Indicator */}
      <div className="mb-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
        <span className="tabular-nums font-medium text-[var(--text-secondary)]">
          ช่วงเวลา: {labels[activeIdx] ?? "-"}
        </span>
        <span>เลื่อนเมาส์หรือแตะบนกราฟเพื่อดูค่าแต่ละช่วงเวลา</span>
      </div>

      {count === 0 ? (
        <div className="flex h-40 items-center justify-center text-xs text-[var(--text-muted)]">
          ยังไม่มีข้อมูลในช่วงเวลาที่เลือก
        </div>
      ) : (
        <div className="relative w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${vbW} ${vbH}`}
            className="h-auto w-full select-none"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * vbW;
              const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
              setHoverIdx(Math.round(ratio * (count - 1)));
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((t.clientX - rect.left) / rect.width) * vbW;
              const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
              setHoverIdx(Math.round(ratio * (count - 1)));
            }}
          >
            {/* Horizontal grid lines */}
            {yTicks.map((t, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={t.y}
                  x2={vbW - padRight}
                  y2={t.y}
                  stroke="currentColor"
                  className="text-[var(--hairline)]"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={t.y + 3}
                  textAnchor="end"
                  className="fill-[var(--text-muted)] text-[9px]"
                >
                  {formatTick(t.val)}
                </text>
              </g>
            ))}

            {/* Area fills + crisp line strokes */}
            {visibleSeries.map((s) => {
              const pts = s.values.map((v, idx) => `${xOf(idx).toFixed(1)},${yOf(v).toFixed(1)}`);
              const linePath = `M ${pts.join(" L ")}`;
              const areaPath = `${linePath} L ${xOf(count - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${xOf(0).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;

              return (
                <g key={s.key}>
                  {!s.dashed && (
                    <path d={areaPath} fill={s.color} fillOpacity={0.1} />
                  )}
                  <path
                    d={linePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                    strokeDasharray={s.dashed ? "4 3" : undefined}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Active vertical crosshair + highlight dots */}
            <line
              x1={xOf(activeIdx)}
              y1={padTop}
              x2={xOf(activeIdx)}
              y2={padTop + plotH}
              stroke="currentColor"
              className="text-[var(--text-muted)]"
              strokeDasharray="2 2"
              strokeWidth={1}
            />
            {visibleSeries.map((s) => (
              <circle
                key={`dot-${s.key}`}
                cx={xOf(activeIdx)}
                cy={yOf(s.values[activeIdx] ?? 0)}
                r={3.8}
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={1.8}
              />
            ))}

            {/* X-Axis time labels */}
            {xLabelIndices.map((idx) => (
              <text
                key={`xl-${idx}`}
                x={xOf(idx)}
                y={vbH - 5}
                textAnchor={idx === 0 ? "start" : idx === count - 1 ? "end" : "middle"}
                className="fill-[var(--text-muted)] text-[9px]"
              >
                {labels[idx]}
              </text>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

interface HorizontalBreakdownListProps {
  title: string;
  items: { label: string; count: number; color?: string }[];
  emptyText?: string;
}

export function HorizontalBreakdownList({
  title,
  items,
  emptyText = "ยังไม่มีข้อมูลในช่วงเวลานี้",
}: HorizontalBreakdownListProps) {
  const total = useMemo(() => items.reduce((acc, it) => acc + it.count, 0), [items]);
  const max = useMemo(() => Math.max(1, ...items.map((it) => it.count)), [items]);

  return (
    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">{title}</h3>
        <span className="tabular-nums text-[10px] text-[var(--text-muted)]">
          รวม {total.toLocaleString("th-TH")}
        </span>
      </div>
      {items.length === 0 || total === 0 ? (
        <p className="py-6 text-center text-xs text-[var(--text-muted)]">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((it) => {
            const pct = total > 0 ? (it.count / total) * 100 : 0;
            const barW = Math.max(4, Math.round((it.count / max) * 100));
            return (
              <div key={it.label}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {it.label}
                  </span>
                  <span className="tabular-nums shrink-0 text-[var(--text-secondary)]">
                    {it.count.toLocaleString("th-TH")} ({pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barW}%`,
                      backgroundColor: it.color ?? "var(--accent-purple)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
