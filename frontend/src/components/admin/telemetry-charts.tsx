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
import { useId, useMemo, useState } from "react";
import { Maximize2, X, ZoomIn } from "lucide-react";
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
  timestamps?: string[];
  series: ChartSeriesDef[];
  unitSuffix?: string;
  height?: number;
  fixedMax?: number;
  icon?: React.ReactNode;
  onZoomRange?: (fromIso: string, toIso: string) => void;
}

function formatSeriesValue(s: ChartSeriesDef, v: number, unitSuffix: string): string {
  if (s.format) return s.format(v);
  if (Math.abs(v) < 10 && !Number.isInteger(v)) {
    return `${v.toFixed(1)}${unitSuffix}`;
  }
  return `${v.toLocaleString("th-TH")}${unitSuffix}`;
}

export function MultiSeriesAreaChart({
  title,
  subtitle,
  labels,
  timestamps,
  series,
  unitSuffix = "",
  height = 220,
  fixedMax,
  icon,
  onZoomRange,
}: MultiSeriesAreaChartProps) {
  const uid = useId().replace(/:/g, "");
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [dragStartIdx, setDragStartIdx] = useState<number | null>(null);
  const [dragEndIdx, setDragEndIdx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys.has(s.key)),
    [series, hiddenKeys]
  );

  const count = labels.length;

  const seriesStats = useMemo(() => {
    const map = new Map<string, { peak: number; avg: number; min: number }>();
    for (const s of series) {
      let peak = 0;
      let sum = 0;
      let min = Number.POSITIVE_INFINITY;
      let n = 0;
      for (const v of s.values) {
        const val = Number.isFinite(v) ? v : 0;
        if (val > peak) peak = val;
        if (val < min) min = val;
        sum += val;
        n++;
      }
      map.set(s.key, {
        peak,
        avg: n > 0 ? sum / n : 0,
        min: n > 0 && Number.isFinite(min) ? min : 0,
      });
    }
    return map;
  }, [series]);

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
  const canDragZoom = Boolean(onZoomRange && timestamps && timestamps.length === count && count >= 4);

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });
  };

  const renderChartBody = (chartHeight: number, isModal: boolean) => {
    const vbW = isModal ? 1160 : 920;
    const vbH = chartHeight;
    const padTop = 16;
    const padBot = 24;
    const padLeft = 50;
    const padRight = 14;
    const plotW = vbW - padLeft - padRight;
    const plotH = vbH - padTop - padBot;

    const xOf = (idx: number) =>
      count <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
    const yOf = (val: number) =>
      padTop + plotH - (Math.max(0, Math.min(val, maxVal)) / maxVal) * plotH;

    const idxFromClientX = (clientX: number, rect: DOMRect) => {
      const relX = ((clientX - rect.left) / rect.width) * vbW;
      const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
      return Math.round(ratio * (count - 1));
    };

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
      y: padTop + plotH * (1 - frac),
      val: maxVal * frac,
    }));

    const formatTick = (v: number) => {
      if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
      if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
      if (v >= 100) return String(Math.round(v));
      if (v >= 10) return v.toFixed(0);
      return v.toFixed(1);
    };

    const desiredTicks = isModal ? 9 : 7;
    const xLabelIndices: number[] = [];
    if (count <= 1) {
      xLabelIndices.push(0);
    } else {
      const step = Math.max(1, Math.floor((count - 1) / desiredTicks));
      for (let i = 0; i < count; i += step) xLabelIndices.push(i);
      if (xLabelIndices[xLabelIndices.length - 1] !== count - 1) {
        if (count - 1 - xLabelIndices[xLabelIndices.length - 1] < Math.max(2, step * 0.45)) {
          xLabelIndices[xLabelIndices.length - 1] = count - 1;
        } else {
          xLabelIndices.push(count - 1);
        }
      }
    }

    const selLo =
      dragStartIdx !== null && dragEndIdx !== null ? Math.min(dragStartIdx, dragEndIdx) : null;
    const selHi =
      dragStartIdx !== null && dragEndIdx !== null ? Math.max(dragStartIdx, dragEndIdx) : null;

    const commitDragZoom = () => {
      if (canDragZoom && selLo !== null && selHi !== null && selHi - selLo >= 2 && timestamps && onZoomRange) {
        const fromIso = timestamps[selLo];
        const toIso = timestamps[selHi];
        if (fromIso && toIso && fromIso !== toIso) {
          onZoomRange(fromIso, toIso);
        }
      }
      setDragStartIdx(null);
      setDragEndIdx(null);
    };

    const tooltipLeftPct = count <= 1 ? 50 : ((xOf(activeIdx) / vbW) * 100);
    const flipTooltipLeft = tooltipLeftPct > 62;

    return (
      <>
        <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {series.map((s) => {
              const isHidden = hiddenKeys.has(s.key);
              const curVal = s.values[activeIdx] ?? 0;
              const st = seriesStats.get(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  title={`คลิกเปิด/ปิดเส้น • สูงสุด ${st ? formatSeriesValue(s, st.peak, unitSuffix) : "-"} • เฉลี่ย ${st ? formatSeriesValue(s, st.avg, unitSuffix) : "-"}`}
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
                  <span>{formatSeriesValue(s, curVal, unitSuffix)}</span>
                </button>
              );
            })}
            {!isModal ? (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="ขยายกราฟเต็มจอ"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="ปิดหน้าต่างขยาย"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Peak / Avg Summary Strip + Active Timestamp */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
              เวลา: {labels[activeIdx] ?? "-"}
            </span>
            {visibleSeries.slice(0, 3).map((s) => {
              const st = seriesStats.get(s.key);
              if (!st) return null;
              return (
                <span key={`pk-${s.key}`} className="tabular-nums">
                  <span style={{ color: s.color }} className="font-semibold">
                    {s.label}
                  </span>{" "}
                  พีค <strong className="text-[var(--text-primary)]">{formatSeriesValue(s, st.peak, unitSuffix)}</strong>
                  {" / เฉลี่ย "}
                  {formatSeriesValue(s, st.avg, unitSuffix)}
                </span>
              );
            })}
          </div>
          {canDragZoom && (
            <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <ZoomIn className="h-3 w-3" />
              <span>ลากคลุมบนกราฟเพื่อซูมดูจุดพีค</span>
            </span>
          )}
        </div>

        {count === 0 ? (
          <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
            ยังไม่มีข้อมูลในช่วงเวลาที่เลือก
          </div>
        ) : (
          <div className="relative w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${vbW} ${vbH}`}
              className={cn(
                "h-auto w-full select-none",
                canDragZoom ? "cursor-crosshair" : "cursor-default"
              )}
              onMouseLeave={() => {
                setHoverIdx(null);
                if (dragStartIdx !== null) commitDragZoom();
              }}
              onMouseDown={(e) => {
                if (!canDragZoom || e.button !== 0) return;
                const idx = idxFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
                setDragStartIdx(idx);
                setDragEndIdx(idx);
              }}
              onMouseMove={(e) => {
                const idx = idxFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
                setHoverIdx(idx);
                if (dragStartIdx !== null) {
                  setDragEndIdx(idx);
                }
              }}
              onMouseUp={() => {
                if (dragStartIdx !== null) commitDragZoom();
              }}
              onTouchMove={(e) => {
                const t = e.touches[0];
                if (!t) return;
                const idx = idxFromClientX(t.clientX, e.currentTarget.getBoundingClientRect());
                setHoverIdx(idx);
              }}
            >
              <defs>
                {visibleSeries.map((s) => (
                  <linearGradient
                    key={`grad-${uid}-${isModal ? "m" : "c"}-${s.key}`}
                    id={`grad-${uid}-${isModal ? "m" : "c"}-${s.key}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0.01} />
                  </linearGradient>
                ))}
              </defs>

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
                    x={padLeft - 7}
                    y={t.y + 3.5}
                    textAnchor="end"
                    className="fill-[var(--text-muted)] text-[10px]"
                  >
                    {formatTick(t.val)}
                  </text>
                </g>
              ))}

              {/* Subtle vertical grid lines */}
              {xLabelIndices.map((idx) => (
                <line
                  key={`vg-${idx}`}
                  x1={xOf(idx)}
                  y1={padTop}
                  x2={xOf(idx)}
                  y2={padTop + plotH}
                  stroke="currentColor"
                  className="text-[var(--hairline)]"
                  strokeOpacity={0.45}
                  strokeDasharray="2 4"
                  strokeWidth={1}
                />
              ))}

              {/* Drag-to-Zoom selection highlight band */}
              {selLo !== null && selHi !== null && selHi > selLo && (
                <rect
                  x={xOf(selLo)}
                  y={padTop}
                  width={Math.max(2, xOf(selHi) - xOf(selLo))}
                  height={plotH}
                  fill="#7c3aed"
                  fillOpacity={0.2}
                  stroke="#a855f7"
                  strokeWidth={1}
                />
              )}

              {/* Area fills + sharp high-res line strokes */}
              {visibleSeries.map((s) => {
                const pts = s.values.map((v, idx) => `${xOf(idx).toFixed(1)},${yOf(v).toFixed(1)}`);
                const linePath = `M ${pts.join(" L ")}`;
                const areaPath = `${linePath} L ${xOf(count - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${xOf(0).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;

                return (
                  <g key={s.key}>
                    {!s.dashed && (
                      <path
                        d={areaPath}
                        fill={`url(#grad-${uid}-${isModal ? "m" : "c"}-${s.key})`}
                      />
                    )}
                    <path
                      d={linePath}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={isModal ? 2 : 1.75}
                      strokeDasharray={s.dashed ? "5 3" : undefined}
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
                className="text-[var(--accent-purple)]"
                strokeOpacity={0.75}
                strokeDasharray="2 2"
                strokeWidth={1.2}
              />
              {visibleSeries.map((s) => (
                <circle
                  key={`dot-${s.key}`}
                  cx={xOf(activeIdx)}
                  cy={yOf(s.values[activeIdx] ?? 0)}
                  r={isModal ? 4.5 : 3.8}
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
                  y={vbH - 6}
                  textAnchor={idx === 0 ? "start" : idx === count - 1 ? "end" : "middle"}
                  className="fill-[var(--text-muted)] text-[10px]"
                >
                  {labels[idx]}
                </text>
              ))}
            </svg>

            {/* Floating Crosshair Tooltip (visible when hovering/scrubbing) */}
            {hoverIdx !== null && dragStartIdx === null && (
              <div
                style={{
                  left: flipTooltipLeft
                    ? `max(8px, calc(${tooltipLeftPct}% - 196px))`
                    : `min(calc(100% - 196px), calc(${tooltipLeftPct}% + 12px))`,
                }}
                className="pointer-events-none absolute top-2 z-20 w-48 rounded-xl border border-[var(--hairline)] bg-[var(--surface)]/95 p-2.5 text-[10px] shadow-xl backdrop-blur-md"
              >
                <p className="tabular-nums mb-1.5 border-b border-[var(--hairline)] pb-1 font-bold text-[var(--text-primary)]">
                  {labels[activeIdx] ?? "-"}
                </p>
                <div className="space-y-1">
                  {visibleSeries.map((s) => (
                    <div key={`tt-${s.key}`} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="truncate">{s.label}</span>
                      </span>
                      <span className="tabular-nums shrink-0 font-semibold text-[var(--text-primary)]">
                        {formatSeriesValue(s, s.values[activeIdx] ?? 0, unitSuffix)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <>
      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
        {renderChartBody(height, false)}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-6xl rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderChartBody(380, true)}
          </div>
        </div>
      )}
    </>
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
