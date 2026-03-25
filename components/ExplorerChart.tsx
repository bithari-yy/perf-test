"use client";

import React, { Fragment } from "react";
import {
    AreaChart, Area, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer,
} from "recharts";
import {
    METRIC_OPTIONS, X_AXIS_OPTIONS, CHART_COLORS,
    BuiltChartData, ScaledSeries, AxisGroups, inverseScale, CMP_PREFIX,
} from "@/lib/explorerConfig";
import { ChartStyle } from "@/hooks/use-explorer";

/* ─── Style palette ──────────────────────────────────────────────────────────
 * Solo mode    → each metric gets its own color (METRIC_OPTIONS or CHART_COLORS)
 *               all strokes solid
 * Compare mode → File A = blue (#60a5fa), File B = amber (#f59e0b)
 *               metrics differentiated by strokeDasharray
 */
const FILE_A_COLOR = "#60a5fa";
const FILE_B_COLOR = "#f59e0b";

const DASH_PATTERNS: (string | undefined)[] = [
    undefined, "8 4", "2 4", "8 4 2 4", "12 4", "4 2 2 2", "1 3", "6 2 2 2 2 2",
];

function metricColor(key: string, idx: number): string {
    const found = METRIC_OPTIONS.find((m) => m.key === key);
    return found?.color ?? CHART_COLORS[idx % CHART_COLORS.length];
}

/* ─── Elapsed time formatter ─────────────────────────────────────────────── */

function formatElapsed(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    if (ms < 3600000) {
        const m = Math.floor(ms / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        return s > 0 ? `${m}m${String(s).padStart(2, "0")}s` : `${m}m`;
    }
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return m > 0 ? `${h}h${String(m).padStart(2, "0")}m` : `${h}h`;
}

/* ─── Tooltip ────────────────────────────────────────────────────────────── */

function ExplorerTooltip({ active, payload, label, xIsTime, xLabel, scaling, userMultipliers, hasComparison, filenameA, filenameB, activeMetrics }: any) {
    if (!active || !payload?.length) return null;

    const xDisplay = xIsTime
        ? formatElapsed(Math.round(label))
        : `${xLabel}: ${Number(label).toFixed(1)}`;

    const entries: Array<{ name: string; color: string; dash: string | undefined; value: number; unit: string }> = [];

    for (const p of payload) {
        if (p.value === undefined || p.value === null) continue;
        const dKey = p.dataKey as string;
        const isCompare = dKey.startsWith(CMP_PREFIX);
        const rawKey = isCompare ? dKey.slice(CMP_PREFIX.length) : dKey;
        const scaledEntry = Object.values(scaling as Record<string, ScaledSeries>)
            .find((s) => s.scaledKey === rawKey || s.scaledKey === dKey);
        const displayVal = scaledEntry
            ? inverseScale(p.value, scaledEntry, userMultipliers[scaledEntry.originalKey] ?? 1)
            : p.value;
        const metricKey = scaledEntry?.originalKey ?? rawKey;
        const meta = METRIC_OPTIONS.find((m) => m.key === metricKey);
        const metricIdx = (activeMetrics as string[]).indexOf(metricKey);
        const fileLabel = hasComparison
            ? ` (${isCompare ? (filenameB ?? "B") : (filenameA ?? "A")})`
            : "";

        const color = hasComparison
            ? (isCompare ? FILE_B_COLOR : FILE_A_COLOR)
            : metricColor(metricKey, metricIdx);
        const dash = hasComparison
            ? DASH_PATTERNS[metricIdx >= 0 ? metricIdx % DASH_PATTERNS.length : 0]
            : undefined;

        entries.push({
            name: (meta?.label ?? rawKey) + fileLabel,
            color, dash,
            value: displayVal,
            unit: meta?.unit ?? "",
        });
    }

    return (
        <div className="bg-(--surface) border border-(--border) rounded-lg px-3 py-2 shadow-xl text-xs max-w-xs z-50">
            <div className="text-(--text-muted) mb-2 font-mono">{xDisplay}</div>
            {entries.map((e, i) => (
                <div key={i} className="flex items-center gap-2 mb-1 last:mb-0">
                    <svg width="28" height="10" className="shrink-0">
                        <line x1="0" y1="5" x2="28" y2="5"
                            stroke={e.color} strokeWidth="2"
                            strokeDasharray={e.dash ?? undefined} />
                    </svg>
                    <span className="text-(--text-muted) truncate">{e.name}:</span>
                    <span className="text-(--text-base) font-mono font-medium ml-auto pl-2">
                        {typeof e.value === "number" ? e.value.toFixed(2) : "-"}
                        {e.unit && <span className="opacity-40 ml-0.5 text-[9px]">{e.unit}</span>}
                    </span>
                </div>
            ))}
        </div>
    );
}

/* ─── Props ──────────────────────────────────────────────────────────────── */

interface ExplorerChartProps {
    chartData: BuiltChartData;
    activeMetrics: string[];
    axisGroups: AxisGroups;
    xAxisKey: string;
    chartStyle: ChartStyle;
    scaling: Record<string, ScaledSeries>;
    userMultipliers: Record<string, number>;
    hasComparison: boolean;
    filenameA?: string | null;
    filenameB?: string | null;
    chartRef?: React.RefObject<HTMLDivElement | null>;
    xDomain: [number | "auto", number | "auto"];
}

/* ─── Component ──────────────────────────────────────────────────────────── */

export function ExplorerChart({
    chartData, activeMetrics, axisGroups, xDomain,
    xAxisKey, chartStyle, scaling, userMultipliers,
    hasComparison, filenameA, filenameB, chartRef,
}: ExplorerChartProps) {
    const { data, xIsTime } = chartData;
    const dataKey = xIsTime ? "time" : "__x";
    const xLabel = X_AXIS_OPTIONS.find((o) => o.value === xAxisKey)?.label ?? xAxisKey;
    const ChartComp = chartStyle === "area" ? AreaChart : LineChart;
    const hasRight = axisGroups.rightKeys.length > 0;

    const xTickFmt = xIsTime
        ? (v: number) => formatElapsed(Math.round(v))
        : (v: number) => {
            const n = Number(v);
            if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
            if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
            return n.toFixed(0);
        };

    const yTickFmt = (v: number) => {
        if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
        if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
        return v.toFixed(0);
    };

    const resolveKey = (key: string) => scaling[key]?.scaledKey ?? key;

    // Determine yAxisId for a given metric key based on its group
    const yAxisIdFor = (key: string): "left" | "right" => {
        if (axisGroups.rightKeys.includes(key)) return "right";
        return "left"; // leftKeys + extraKeys all render on left axis
    };

    const renderSeries = (key: string, isCompare: boolean) => {
        const metricIdx = activeMetrics.indexOf(key);
        const meta = METRIC_OPTIONS.find((m) => m.key === key);
        const isExtra = !!scaling[key];
        const dKey = isCompare ? CMP_PREFIX + key : resolveKey(key);
        const yAxisId = yAxisIdFor(key);
        const name = (meta?.label ?? key) + (isExtra ? " ≈" : "")
            + (hasComparison ? ` (${isCompare ? filenameB ?? "B" : filenameA ?? "A"})` : "");

        const color = hasComparison
            ? (isCompare ? FILE_B_COLOR : FILE_A_COLOR)
            : metricColor(key, metricIdx);
        const dash = hasComparison
            ? DASH_PATTERNS[metricIdx % DASH_PATTERNS.length]
            : undefined;

        const gradId = hasComparison
            ? `grad-cmp-${isCompare ? "b" : "a"}-${metricIdx}`
            : `grad-solo-${metricIdx}`;

        const common = {
            type: "monotone" as const,
            dataKey: dKey,
            name,
            stroke: color,
            strokeWidth: isCompare ? 1.5 : 2,
            dot: false,
            activeDot: { r: 4, fill: color, strokeWidth: 0 },
            isAnimationActive: false,
            connectNulls: true,
            yAxisId,
            strokeDasharray: dash,
            strokeOpacity: isCompare ? 0.85 : 1,
            legendType: "none" as const,
        };

        return chartStyle === "area"
            ? <Area key={dKey} {...common} fill={`url(#${gradId})`} fillOpacity={isCompare ? 0.15 : 0.2} />
            : <Line key={dKey} {...common} />;
    };

    if (data.length === 0) {
        return (
            <div className="w-full h-full flex items-center justify-center text-(--text-muted) text-sm">
                No data — select at least one metric
            </div>
        );
    }

    // Axis colors
    const leftColor = hasComparison ? FILE_A_COLOR : metricColor(axisGroups.leftKeys[0] ?? "", 0);
    const rightColor = hasComparison
        ? "var(--chart-tick)"
        : (axisGroups.rightKeys[0] ? metricColor(axisGroups.rightKeys[0], activeMetrics.indexOf(axisGroups.rightKeys[0])) : "var(--chart-tick)");

    // Axis unit labels
    const leftUnit = axisGroups.leftUnit;
    const rightUnit = axisGroups.rightUnit;

    return (
        <div ref={chartRef} className="flex flex-col w-full h-full gap-2">

            {/* ── Legend ── */}
            <div className="flex flex-wrap gap-x-6 gap-y-1 px-1" style={{ minHeight: 24 }}>
                {hasComparison && (
                    <div className="flex items-center gap-3 text-[14px] font-mono mr-2">
                        <span className="flex items-center gap-1.5" style={{ color: FILE_A_COLOR }}>
                            <span className="w-3 h-3 rounded-sm shrink-0"
                                style={{ backgroundColor: FILE_A_COLOR + "40", border: `1.5px solid ${FILE_A_COLOR}` }} />
                            {filenameA ?? "A"}
                        </span>
                        <span className="text-(--text-muted) opacity-50">vs</span>
                        <span className="flex items-center gap-1.5" style={{ color: FILE_B_COLOR }}>
                            <span className="w-3 h-3 rounded-sm shrink-0"
                                style={{ backgroundColor: FILE_B_COLOR + "40", border: `1.5px solid ${FILE_B_COLOR}` }} />
                            {filenameB ?? "B"}
                        </span>
                        <span className="text-(--text-muted) opacity-30 text-[14px]">· style = metric</span>
                    </div>
                )}

                {activeMetrics.map((key, i) => {
                    const meta = METRIC_OPTIONS.find((m) => m.key === key);
                    const color = hasComparison ? "var(--text-muted)" : metricColor(key, i);
                    const dash = hasComparison ? DASH_PATTERNS[i % DASH_PATTERNS.length] : undefined;
                    const side = axisGroups.rightKeys.includes(key) ? "R"
                        : axisGroups.extraKeys.includes(key) ? "≈"
                            : "L";
                    return (
                        <span key={key} className="flex items-center gap-2 text-[14px] font-mono"
                            style={{ color: hasComparison ? "var(--text-muted)" : metricColor(key, i) }}>
                            <svg width="32" height="10" className="shrink-0" style={{ overflow: "visible" }}>
                                <line x1="0" y1="5" x2="32" y2="5"
                                    stroke={color} strokeWidth="2"
                                    strokeDasharray={dash ?? undefined} />
                            </svg>
                            {meta?.label ?? key}
                            <span className="opacity-30 text-[9px] font-mono ml-0.5">{side}</span>
                            {!!scaling[key] && <span className="opacity-40 ml-0.5">≈</span>}
                        </span>
                    );
                })}
            </div>

            {/* ── Chart ── */}
            <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                    <ChartComp data={data} margin={{ top: 8, right: hasRight ? 64 : 24, bottom: xIsTime ? 8 : 28, left: 4 }}>
                        <defs>
                            {activeMetrics.map((key, i) => {
                                const soloColor = metricColor(key, i);
                                return (
                                    <Fragment key={i}>
                                        <linearGradient id={`grad-solo-${i}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={soloColor} stopOpacity={0.2} />
                                            <stop offset="95%" stopColor={soloColor} stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id={`grad-cmp-a-${i}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={FILE_A_COLOR} stopOpacity={0.2} />
                                            <stop offset="95%" stopColor={FILE_A_COLOR} stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id={`grad-cmp-b-${i}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={FILE_B_COLOR} stopOpacity={0.15} />
                                            <stop offset="95%" stopColor={FILE_B_COLOR} stopOpacity={0} />
                                        </linearGradient>
                                    </Fragment>
                                );
                            })}
                        </defs>

                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />

                        <XAxis
                            dataKey={dataKey} type="number" scale="auto"
                            domain={[
                                xDomain[0] === "auto" ? "dataMin" : xDomain[0],
                                xDomain[1] === "auto" ? "dataMax" : xDomain[1],
                            ]}
                            tickFormatter={xTickFmt}
                            tick={{ fill: "var(--chart-tick)", fontSize: 14, fontFamily: "monospace" }}
                            axisLine={false} tickLine={false} minTickGap={60}
                            label={!xIsTime ? { value: xLabel, position: "insideBottom", offset: -8, fill: "var(--chart-tick)", fontSize: 14 } : undefined}
                        />

                        {/* Left Y axis — first unit group */}
                        <YAxis
                            yAxisId="left" orientation="left"
                            tickFormatter={yTickFmt}
                            tick={{ fill: leftColor, fontSize: 14, fontFamily: "monospace" }}
                            axisLine={{ stroke: leftColor, strokeWidth: 1 }}
                            tickLine={false} width={54}
                            label={{ value: leftUnit, angle: -90, position: "insideLeft", offset: 14, fill: leftColor, fontSize: 14 }}
                        />

                        {/* Right Y axis — second unit group (if any) */}
                        {hasRight && (
                            <YAxis
                                yAxisId="right" orientation="right"
                                tickFormatter={yTickFmt}
                                tick={{ fill: rightColor, fontSize: 14, fontFamily: "monospace" }}
                                axisLine={{ stroke: rightColor, strokeWidth: 1 }}
                                tickLine={false} width={54}
                                label={{ value: rightUnit, angle: 90, position: "insideRight", offset: 14, fill: rightColor, fontSize: 14 }}
                            />
                        )}

                        <Tooltip content={
                            <ExplorerTooltip
                                xIsTime={xIsTime} xLabel={xLabel}
                                scaling={scaling} userMultipliers={userMultipliers}
                                hasComparison={hasComparison}
                                filenameA={filenameA} filenameB={filenameB}
                                activeMetrics={activeMetrics}
                            />
                        } />

                        {/* File A series */}
                        {activeMetrics.map((key) => renderSeries(key, false))}
                        {/* File B series (comparison) */}
                        {hasComparison && activeMetrics.map((key) => renderSeries(key, true))}

                    </ChartComp>
                </ResponsiveContainer>
            </div>
        </div>
    );
}