"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ParsedK6Data } from "@/lib/types";
import { X_AXIS_OPTIONS } from "@/lib/explorerConfig";
import { useExplorerState } from "@/hooks/use-explorer";
import { useCompareFile } from "@/hooks/use-compare-file";
import { ExplorerControls } from "./ExplorerControls";
import { ExplorerChart } from "./ExplorerChart";
import { CompareFilePicker } from "./CompareFilePicker";

const stripExt = (f: string) => f.replace(/\.json$/i, "");

interface ChartExplorerProps {
    open: boolean;
    onClose: () => void;
    data: ParsedK6Data;
    filename: string;
    initialMetrics?: Array<keyof ParsedK6Data["timeSeries"]>;
    initialTitle?: string;
}

export function ChartExplorer({ open, onClose, data, filename, initialMetrics, initialTitle }: ChartExplorerProps) {
    const chartRef = useRef<HTMLDivElement>(null);
    const [pickerOpen, setPickerOpen] = useState(false);

    const compare = useCompareFile();

    const {
        selectedMetrics, xAxisKey, chartStyle,
        smoothingWindow, userMultipliers,
        chartData, scaling, metricColors,
        activeMetrics, axisGroups, hasComparison,
        xDomain, setXDomain,
        toggleMetric, setXAxisKey, setChartStyle,
        setSmoothingWindow, setUserMultiplier,
    } = useExplorerState(open, data.timeSeries, initialMetrics, compare.timeSeries);

    // Close on Escape
    useEffect(() => {
        if (!open) return;
        const handler = (e: KeyboardEvent) => { if (e.key === "Escape" && !pickerOpen) onClose(); };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [open, onClose, pickerOpen]);

    // Reset comparison when dialog closes
    useEffect(() => {
        if (!open) compare.clear();
    }, [open]);

    // PNG export
    const handleExport = useCallback(async () => {
        const el = chartRef.current;
        if (!el) return;
        try {
            const { toPng } = await import("html-to-image");
            const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#080b10";
            const dataUrl = await toPng(el, { pixelRatio: 2, backgroundColor: bg });
            const a = document.createElement("a");
            a.href = dataUrl;
            a.download = `k6-chart-${Date.now()}.png`;
            a.click();
        } catch (err) {
            console.error("Export failed:", err);
        }
    }, []);

    if (!open) return null;

    const xLabel = X_AXIS_OPTIONS.find((o) => o.value === xAxisKey)?.label ?? xAxisKey;

    return (
        <>
            <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
            >
                {/* Dialog */}
                <div
                    className="flex flex-col w-full max-w-6xl rounded-2xl overflow-hidden bg-[var(--bg)] border border-[var(--border)] shadow-2xl shadow-black/50"
                    style={{ height: "min(90vh, 820px)" }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* ── Header ── */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] flex-shrink-0">
                        <div>
                            <h2 className="text-base font-semibold text-[var(--text-base)]">
                                {initialTitle ?? "Chart Explorer"}
                            </h2>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">
                                {stripExt(filename)}
                                {hasComparison && (
                                    <span className="text-violet-400"> vs {stripExt(compare.filename ?? "")}</span>
                                )}
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            {/* Compare button */}
                            <button
                                onClick={() => setPickerOpen(true)}
                                className={`
                  flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium
                  border transition-all duration-150
                  ${hasComparison
                                        ? "bg-violet-500/15 border-violet-500/40 text-violet-400 hover:bg-violet-500/25"
                                        : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:border-[var(--border-hover)]"
                                    }
                `}
                            >
                                {compare.status === "loading" ? (
                                    <svg className="animate-spin" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                    </svg>
                                ) : (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" />
                                    </svg>
                                )}
                                {hasComparison ? `${stripExt(filename)} vs ${stripExt(compare.filename ?? "")}` : "Compare"}
                                {hasComparison && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); compare.clear(); }}
                                        className="ml-1 hover:text-white transition-colors"
                                        title="Remove comparison"
                                    >
                                        ×
                                    </button>
                                )}
                            </button>

                            {/* Export */}
                            <button
                                onClick={handleExport}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:border-[var(--border-hover)] transition-all duration-150"
                            >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                    <polyline points="7 10 12 15 17 10" />
                                    <line x1="12" y1="15" x2="12" y2="3" />
                                </svg>
                                Export PNG
                            </button>

                            {/* Close */}
                            <button
                                onClick={onClose}
                                aria-label="Close"
                                className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-base)] hover:border-[var(--border-hover)] transition-all duration-150"
                            >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    {/* ── Controls ── */}
                    <ExplorerControls
                        selectedMetrics={selectedMetrics}
                        xAxisKey={xAxisKey}
                        chartStyle={chartStyle}
                        smoothingWindow={smoothingWindow}
                        scaling={scaling}
                        userMultipliers={userMultipliers}
                        onToggleMetric={toggleMetric}
                        onXAxisChange={setXAxisKey}
                        onStyleChange={setChartStyle}
                        onSmoothingChange={setSmoothingWindow}
                        onMultiplierChange={setUserMultiplier}
                        xDomain={xDomain}
                        // xIsTime={xIsTime}
                        onXDomainChange={setXDomain}
                    />

                    {/* ── Chart ── */}
                    <div className="flex-1 min-h-0 px-4 pt-4 pb-2">
                        {compare.status === "loading" ? (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
                                <svg className="animate-spin w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                </svg>
                                <span className="text-sm">Loading comparison file…</span>
                            </div>
                        ) : compare.status === "error" ? (
                            <div className="w-full h-full flex items-center justify-center">
                                <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                                    {compare.error}
                                </div>
                            </div>
                        ) : (
                            <ExplorerChart
                                chartData={chartData}
                                activeMetrics={activeMetrics}
                                axisGroups={axisGroups}
                                xAxisKey={xAxisKey}
                                chartStyle={chartStyle}
                                scaling={scaling}
                                userMultipliers={userMultipliers}
                                hasComparison={hasComparison}
                                filenameA={stripExt(filename)}
                                filenameB={compare.filename ? stripExt(compare.filename) : null}
                                chartRef={chartRef}
                                xDomain={xDomain}
                            />
                        )}
                    </div>

                    {/* ── Footer ── */}
                    <div className="flex-shrink-0 px-6 py-2 border-t border-[var(--border)] bg-[var(--surface)] flex gap-4 text-[10px] text-[var(--text-muted)] font-mono">
                        <span>{smoothingWindow <= 1 ? "No smoothing" : `SMA w=${smoothingWindow}`}</span>
                        <span>·</span>
                        <span>{chartData.data.length} pts</span>
                        <span>·</span>
                        <span>{activeMetrics.length} metric{activeMetrics.length !== 1 ? "s" : ""}</span>
                        <span>·</span>
                        <span>X: {xLabel}</span>
                        {hasComparison && (
                            <>
                                <span>·</span>
                                <span className="text-violet-400">{stripExt(filename)} vs {stripExt(compare.filename ?? "")}</span>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* File picker (z-index above the dialog) */}
            <CompareFilePicker
                open={pickerOpen}
                currentFilename={filename}
                onPick={(f) => { compare.load(f); setPickerOpen(false); }}
                onClose={() => setPickerOpen(false)}
            />
        </>
    );
}