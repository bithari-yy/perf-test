"use client";

import { ParsedK6Data } from "@/lib/types";
import { METRIC_OPTIONS, X_AXIS_OPTIONS, ScaledSeries } from "@/lib/explorerConfig";
import { ChartStyle } from "@/hooks/use-explorer";
import { useState } from "react";

const SMOOTHING_MIN = 1;
const SMOOTHING_MAX = 30;
const AMP_MIN = 0.1;
const AMP_MAX = 3.0;
const AMP_STEP = 0.05;

interface ExplorerControlsProps {
    selectedMetrics: Set<keyof ParsedK6Data["timeSeries"]>;
    xAxisKey: string;
    chartStyle: ChartStyle;
    smoothingWindow: number;
    scaling: Record<string, ScaledSeries>;
    userMultipliers: Record<string, number>;
    onToggleMetric: (key: keyof ParsedK6Data["timeSeries"]) => void;
    onXAxisChange: (key: string) => void;
    onStyleChange: (s: ChartStyle) => void;
    onSmoothingChange: (w: number) => void;
    onMultiplierChange: (key: string, v: number) => void;
    xDomain: [number | "auto", number | "auto"];
    xIsTime?: boolean;
    onXDomainChange: (d: [number | "auto", number | "auto"]) => void;
}

function parseElapsedInput(raw: string): number | null {
    const s = raw.trim().toLowerCase();
    if (!s) return null;
    // plain number → treat as seconds
    if (/^\d+$/.test(s)) return parseInt(s) * 1000;
    // Xs
    const secOnly = s.match(/^(\d+(?:\.\d+)?)s$/);
    if (secOnly) return Math.round(parseFloat(secOnly[1]) * 1000);
    // Xm or XmYs
    const minSec = s.match(/^(\d+)m(?:(\d+)s?)?$/);
    if (minSec) return (parseInt(minSec[1]) * 60 + parseInt(minSec[2] ?? "0")) * 1000;
    return null;
}

function XRangeInput({
    xDomain,
    onXDomainChange,
}: {
    xDomain: [number | "auto", number | "auto"];
    onXDomainChange: (d: [number | "auto", number | "auto"]) => void;
}) {
    const [minVal, setMinVal] = useState("");
    const [maxVal, setMaxVal] = useState("");

    const apply = () => {
        const min = parseElapsedInput(minVal);
        const max = parseElapsedInput(maxVal);
        onXDomainChange([min ?? "auto", max ?? "auto"]);
    };

    const reset = () => {
        setMinVal("");
        setMaxVal("");
        onXDomainChange(["auto", "auto"]);
    };

    const isActive = xDomain[0] !== "auto" || xDomain[1] !== "auto";

    return (
        <>
            <div className="flex items-center gap-1.5">
                <input
                    type="text"
                    placeholder="min"
                    value={minVal}
                    onChange={(e) => setMinVal(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") apply(); }}
                    className="w-16 text-[10px] font-mono px-2 py-1 rounded-md bg-(--bg) border border-(--border) text-(--text-base) focus:outline-none focus:border-(--border-hover) placeholder:text-(--text-muted)"
                />
                <span className="text-(--text-muted) text-[10px]">→</span>
                <input
                    type="text"
                    placeholder="max"
                    value={maxVal}
                    onChange={(e) => setMaxVal(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") apply(); }}
                    className="w-16 text-[10px] font-mono px-2 py-1 rounded-md bg-(--bg) border border-(--border) text-(--text-base) focus:outline-none focus:border-(--border-hover) placeholder:text-(--text-muted)"
                />
                <button
                    onClick={apply}
                    className="text-[10px] font-medium px-2 py-1 rounded-md bg-(--accent) text-white hover:opacity-80 transition-opacity"
                >
                    Apply
                </button>
                {isActive && (
                    <button
                        onClick={reset}
                        className="text-[10px] text-(--text-muted) hover:text-(--text-base) transition-colors"
                        title="Reset range"
                    >
                        ↺
                    </button>
                )}
            </div>
            <p className="text-[9px] text-(--text-muted) opacity-40 mt-1">ex: 1m, 90s, 2m30s — Enter ou Apply</p>
        </>
    );
}

export function ExplorerControls({
    selectedMetrics, xAxisKey, xDomain, xIsTime, chartStyle,
    smoothingWindow, scaling, userMultipliers,
    onToggleMetric, onXAxisChange, onStyleChange,
    onSmoothingChange, onMultiplierChange, onXDomainChange
}: ExplorerControlsProps) {
    const activeMetrics = Array.from(selectedMetrics);
    const smoothingLabel = smoothingWindow <= 1 ? "Off" : `w = ${smoothingWindow}`;
    const hasExtraMetrics = Object.keys(scaling).length > 0;

    // Badge shown next to each metric toggle indicating its axis role
    const axisBadge = (i: number) => {
        if (i === 0) return <span className="text-[9px] font-mono opacity-60 ml-0.5">L</span>;
        if (i === 1) return <span className="text-[9px] font-mono opacity-60 ml-0.5">R</span>;
        return null;
    };

    return (
        <div className="border-b border-(--border) bg-(--surface) divide-y divide-(--border)">

            {/* ── Row 1: Metric toggles + right-side controls ── */}
            <div className="px-6 py-3 flex flex-wrap gap-x-6 gap-y-3 items-start">

                {/* Y axis metric toggles */}
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted) mb-2">
                        Y Axis — Metrics
                        <span className="normal-case font-normal ml-2 opacity-50">(L = left axis, R = right, ≈ = scaled)</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {METRIC_OPTIONS.map((m) => {
                            const active = selectedMetrics.has(m.key);
                            const idx = activeMetrics.indexOf(m.key);
                            return (
                                <button
                                    key={m.key}
                                    onClick={() => onToggleMetric(m.key)}
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all duration-150"
                                    style={active ? { backgroundColor: m.color + "20", borderColor: m.color + "70", color: m.color } : undefined}
                                >
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color, opacity: active ? 1 : 0.25 }} />
                                    <span className={active ? "" : "text-(--text-muted)"}>{m.label}</span>
                                    <span className="font-mono text-[10px] opacity-40">{m.unit}</span>
                                    {active && axisBadge(idx)}
                                    {active && idx >= 2 && <span className="text-[9px] opacity-50 ml-0.5">≈</span>}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="w-px self-stretch bg-(--border) hidden md:block" />

                {/* Right side controls */}
                <div className="grid grid-cols-2 gap-2 shrink-0">

                    {/* X Axis */}
                    <div>
                        <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted) mb-2">X Axis</p>
                        <select
                            value={xAxisKey}
                            onChange={(e) => onXAxisChange(e.target.value)}
                            className="text-xs px-3 py-1.5 rounded-lg bg-(--bg) border border-(--border) text-(--text-base) font-mono focus:outline-none focus:border-(--border-hover) cursor-pointer"
                        >
                            {X_AXIS_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                        </select>
                    </div>

                    {/* Smoothing */}
                    <div className="min-w-20">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted)">Smoothing</p>
                            <span className={`text-[10px] font-mono font-semibold ml-2 ${smoothingWindow <= 1 ? "text-(--text-muted)" : "text-(--accent)"}`}>
                                {smoothingLabel}
                            </span>
                        </div>
                        <input
                            type="range" min={SMOOTHING_MIN} max={SMOOTHING_MAX} step={1} value={smoothingWindow}
                            onChange={(e) => onSmoothingChange(Number(e.target.value))}
                            className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-(--accent)"
                            style={{ background: `linear-gradient(to right, var(--accent) ${((smoothingWindow - SMOOTHING_MIN) / (SMOOTHING_MAX - SMOOTHING_MIN)) * 100}%, var(--border) 0%)` }}
                        />
                        <div className="flex justify-between text-[9px] text-(--text-muted) font-mono mt-1 opacity-50">
                            <span>Off</span><span>w=30</span>
                        </div>
                    </div>
                    {xIsTime !== false && (
                        <div className="min-w-45">
                            <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted) mb-2">
                                X Range
                            </p>
                            <XRangeInput xDomain={xDomain} onXDomainChange={onXDomainChange} />
                        </div>
                    )}

                    {/* Style toggle */}
                    <div>
                        <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted) mb-2">Style</p>
                        <div className="flex rounded-lg overflow-hidden border border-(--border)">
                            {(["line", "area"] as const).map((t) => (
                                <button
                                    key={t}
                                    onClick={() => onStyleChange(t)}
                                    className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${chartStyle === t ? "bg-(--accent) text-white" : "bg-(--bg) text-(--text-muted) hover:text-(--text-base)"}`}
                                >
                                    {t}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Row 2: Amplitude controls for metrics 3+ ── */}
            {hasExtraMetrics && (
                <div className="px-6 py-3">
                    <p className="text-[10px] font-semibold tracking-widest uppercase text-(--text-muted) mb-3">
                        Amplitude — scaled metrics
                        <span className="normal-case font-normal ml-2 opacity-50">
                            Auto-fitted to left axis. Adjust multiplier to expand or compress.
                        </span>
                    </p>
                    <div className="flex flex-wrap gap-6">
                        {Object.entries(scaling).map(([key, s]) => {
                            const m = userMultipliers[key] ?? 1;
                            const meta = METRIC_OPTIONS.find((opt) => opt.key === key);
                            const pct = ((m - AMP_MIN) / (AMP_MAX - AMP_MIN)) * 100;
                            return (
                                <div key={key} className="flex items-center gap-3 min-w-55">
                                    {/* Color dot + label */}
                                    <div className="flex items-center gap-1.5 w-28 shrink-0">
                                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta?.color ?? "#94a3b8" }} />
                                        <span className="text-xs text-(--text-muted) truncate">{meta?.label ?? key}</span>
                                    </div>
                                    {/* Slider */}
                                    <input
                                        type="range" min={AMP_MIN} max={AMP_MAX} step={AMP_STEP} value={m}
                                        onChange={(e) => onMultiplierChange(key, Number(e.target.value))}
                                        className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer"
                                        style={{
                                            accentColor: meta?.color ?? "var(--accent)",
                                            background: `linear-gradient(to right, ${meta?.color ?? "var(--accent)"}90 ${pct}%, var(--border) 0%)`,
                                        }}
                                    />
                                    {/* Value + reset */}
                                    <div className="flex items-center gap-1.5 w-16 shrink-0">
                                        <span className="text-[10px] font-mono text-(--text-muted) w-8 text-right">
                                            ×{m.toFixed(2)}
                                        </span>
                                        {m !== 1 && (
                                            <button
                                                onClick={() => onMultiplierChange(key, 1)}
                                                title="Reset to ×1"
                                                className="text-[9px] text-(--text-muted) hover:text-(--text-base) transition-colors"
                                            >
                                                ↺
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}