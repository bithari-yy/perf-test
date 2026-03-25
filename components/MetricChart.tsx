"use client";

import {
    AreaChart, Area, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, ReferenceLine, Legend,
} from "recharts";
import { TimeSeriesPoint } from "@/lib/types";
import { useMemo } from "react";

export interface SeriesConfig {
    key: string;
    label: string;
    color: string;
    data: TimeSeriesPoint[];
}

interface MetricChartProps {
    title: string;
    series: SeriesConfig[];
    unit?: string;
    type?: "area" | "line";
    height?: number;
    maxPoints?: number;
    formatValue?: (v: number) => string;
    referenceLines?: Array<{ y: number; label: string; color: string }>;
    onExpand?: () => void;
}

function downsample(data: TimeSeriesPoint[], maxPoints: number): TimeSeriesPoint[] {
    if (data.length <= maxPoints) return data;
    const factor = Math.ceil(data.length / maxPoints);
    return data.filter((_, i) => i % factor === 0);
}

function mergeSeriesData(series: SeriesConfig[], maxPoints: number) {
    if (series.length === 0) return [];
    const timeSet = new Map<number, Record<string, number>>();
    for (const s of series) {
        const downsampled = downsample(s.data, maxPoints);
        for (const pt of downsampled) {
            if (!timeSet.has(pt.time)) timeSet.set(pt.time, {});
            timeSet.get(pt.time)![s.key] = pt.value;
        }
    }
    return Array.from(timeSet.entries())
        .sort(([a], [b]) => a - b)
        .map(([time, vals]) => ({ time, ...vals }));
}

const CustomTooltip = ({ active, payload, label, unit, formatValue }: any) => {
    if (!active || !payload?.length) return null;
    const timeStr = new Date(label).toLocaleTimeString("fr-FR", {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    return (
        <div className="bg-(--surface) border border-(--border) rounded-lg px-3 py-2 shadow-xl text-xs">
            <div className="text-(--text-muted) mb-2 font-mono">{timeStr}</div>
            {payload.map((p: any) => (
                <div key={p.dataKey} className="flex items-center gap-2 mb-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="text-(--text-muted)">{p.name}:</span>
                    <span className="text-(--text-base) font-mono font-medium">
                        {formatValue ? formatValue(p.value) : p.value?.toFixed(1)}{unit ? ` ${unit}` : ""}
                    </span>
                </div>
            ))}
        </div>
    );
};

export function MetricChart({
    title, series, unit, type = "area",
    height = 220, maxPoints = 300, formatValue,
    referenceLines = [], onExpand,
}: MetricChartProps) {
    const merged = useMemo(() => mergeSeriesData(series, maxPoints), [series, maxPoints]);
    const isEmpty = merged.length === 0;

    const tickFormatter = (v: number) =>
        new Date(v).toLocaleTimeString("fr-FR", { minute: "2-digit", second: "2-digit" });

    const yFormatter = (v: number) => {
        if (formatValue) return formatValue(v);
        return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0);
    };

    const ChartComponent = type === "area" ? AreaChart : LineChart;

    return (
        <div className="
      group relative
      bg-(--surface) border border-(--border) rounded-xl p-5
      hover:border-(--border-hover) transition-colors duration-200
    ">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-(--text-base) tracking-wide">{title}</h3>
                <div className="flex items-center gap-2">
                    {unit && <span className="text-xs text-(--text-muted) font-mono">{unit}</span>}
                    {onExpand && (
                        <button
                            onClick={onExpand}
                            title="Open in explorer"
                            className="
                opacity-0 group-hover:opacity-100 transition-opacity duration-150
                w-6 h-6 flex items-center justify-center rounded-md
                text-(--text-muted) hover:text-(--text-base)
                hover:bg-(--border) ml-1
              "
                        >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="15 3 21 3 21 9" />
                                <polyline points="9 21 3 21 3 15" />
                                <line x1="21" y1="3" x2="14" y2="10" />
                                <line x1="3" y1="21" x2="10" y2="14" />
                            </svg>
                        </button>
                    )}
                </div>
            </div>

            {isEmpty ? (
                <div
                    className="flex items-center justify-center rounded-lg border border-dashed border-(--border-hover)"
                    style={{ height }}
                >
                    <span className="text-(--text-muted) text-xs opacity-50">No data</span>
                </div>
            ) : (
                <ResponsiveContainer width="100%" height={height}>
                    <ChartComponent data={merged}>
                        <defs>
                            {series.map((s) => (
                                <linearGradient key={s.key} id={"grad-" + s.key} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={s.color} stopOpacity={0.15} />
                                    <stop offset="95%" stopColor={s.color} stopOpacity={0} />
                                </linearGradient>
                            ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                        <XAxis
                            dataKey="time"
                            tickFormatter={tickFormatter}
                            tick={{ fill: "var(--chart-tick)", fontSize: 10, fontFamily: "monospace" }}
                            axisLine={false} tickLine={false} minTickGap={60}
                        />
                        <YAxis
                            tickFormatter={yFormatter}
                            tick={{ fill: "var(--chart-tick)", fontSize: 10, fontFamily: "monospace" }}
                            axisLine={false} tickLine={false} width={45}
                        />
                        <Tooltip content={<CustomTooltip unit={unit} formatValue={formatValue} />} />
                        {series.length > 1 && (
                            <Legend
                                formatter={(value, entry: any) => (
                                    <span style={{ color: entry.color, fontSize: 11 }}>{entry.payload?.label || value}</span>
                                )}
                                wrapperStyle={{ paddingTop: 8 }}
                            />
                        )}
                        {referenceLines.map((ref) => (
                            <ReferenceLine
                                key={ref.y} y={ref.y} stroke={ref.color} strokeDasharray="4 4"
                                label={{ value: ref.label, fill: ref.color, fontSize: 10 }}
                            />
                        ))}
                        {series.map((s) =>
                            type === "area" ? (
                                <Area
                                    key={s.key} type="monotone" dataKey={s.key} name={s.label}
                                    stroke={s.color} strokeWidth={1.5} fill={"url(#grad-" + s.key + ")"}
                                    dot={false} activeDot={{ r: 3, fill: s.color }} isAnimationActive={false}
                                />
                            ) : (
                                <Line
                                    key={s.key} type="monotone" dataKey={s.key} name={s.label}
                                    stroke={s.color} strokeWidth={1.5}
                                    dot={false} activeDot={{ r: 3, fill: s.color }} isAnimationActive={false}
                                />
                            )
                        )}
                    </ChartComponent>
                </ResponsiveContainer>
            )}
        </div>
    );
}