"use client";

import { useState } from "react";
import { ParsedK6Data } from "@/lib/types";
import { StatsCard } from "./StatsCard";
import { MetricChart } from "./MetricChart";
import { EndpointsTable } from "./EndpointsTable";
import { ThresholdBadge } from "./ThresholdBadge";
import { ThemeToggle } from "./ThemeToggle";
import { ChartExplorer } from "./ChartExplorer";
import { Status } from "@/app/page";

interface K6DashboardProps {
    data: ParsedK6Data;
    filename: string;
    setStatus: (status: Status) => void;
    setData: (data: ParsedK6Data | null) => void;
}

interface ExplorerState {
    open: boolean;
    metrics: Array<keyof ParsedK6Data["timeSeries"]>;
    title: string;
}

function fmt(ms: number) {
    if (ms >= 60000) return `${(ms / 60000).toFixed(1)}m`;
    if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
    return `${ms.toFixed(0)}ms`;
}

function fmtBytes(bytes: number) {
    if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
    if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
    return `${bytes} B`;
}

export function K6Dashboard({ data, filename, setStatus, setData }: K6DashboardProps) {
    const { summary, timeSeries, endpoints } = data;

    const [explorer, setExplorer] = useState<ExplorerState>({
        open: false,
        metrics: ["http_req_duration_p95"],
        title: "",
    });

    const openExplorer = (metrics: Array<keyof ParsedK6Data["timeSeries"]>, title: string) => {
        setExplorer({ open: true, metrics, title });
    };

    const testDuration = fmt(summary.duration_ms);
    const startDate = new Date(summary.startTime).toLocaleString("fr-FR");
    const errorPct = (summary.errorRate * 100).toFixed(2);
    const checksPct = (summary.checks_rate * 100).toFixed(1);

    return (
        <div className="min-h-screen bg-(--bg) text-(--text-base) font-sans">

            {/* Header */}
            <header className="border-b border-(--border) bg-(--bg)/80 backdrop-blur-sm sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => { setStatus("idle"); setData(null); }}
                            className="text-xs text-(--text-muted) hover:text-(--text-base) font-mono bg-(--surface) border border-(--border) hover:border-(--border-hover) px-3 py-1.5 rounded-lg transition-colors"
                        >
                            ← Back
                        </button>
                        <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/50" />
                        <span className="text-sm font-medium text-(--text-base) tracking-wide">k6 Load Test Dashboard</span>
                        <span className="text-xs text-(--text-muted) font-mono bg-(--surface) border border-(--border) px-2 py-0.5 rounded">
                            {filename}
                        </span>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-xs text-(--text-muted) font-mono hidden sm:block">{startDate}</span>
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">

                {/* Thresholds */}
                {summary.thresholds.length > 0 && (
                    <div>
                        <h2 className="text-xs font-medium tracking-widest uppercase text-(--text-muted) mb-3">Thresholds</h2>
                        <div className="flex flex-wrap gap-2">
                            {summary.thresholds.map((t, i) => (
                                <ThresholdBadge key={i} metric={t.metric} condition={t.condition} passed={t.passed} />
                            ))}
                        </div>
                    </div>
                )}

                {/* KPI Cards */}
                <div>
                    <h2 className="text-xs font-medium tracking-widest uppercase text-(--text-muted) mb-3">Summary</h2>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <StatsCard label="Total Requests" value={summary.totalRequests.toLocaleString()} sub={`${summary.totalIterations.toLocaleString()} iterations`} status="neutral" mono />
                        <StatsCard label="VUs Max" value={summary.vus_max} sub={`Duration: ${testDuration}`} status="neutral" mono />
                        <StatsCard label="Error Rate" value={`${errorPct}%`} sub={`${summary.totalErrors} errors`} status={summary.errorRate > 0.05 ? "error" : summary.errorRate > 0 ? "warn" : "ok"} mono />
                        <StatsCard label="Checks Passed" value={`${checksPct}%`} sub="success rate" status={summary.checks_rate >= 0.99 ? "ok" : summary.checks_rate >= 0.95 ? "warn" : "error"} mono />
                    </div>
                </div>

                {/* Latency KPIs */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <StatsCard label="Avg Latency" value={fmt(summary.http_req_duration.avg)} status="neutral" mono />
                    <StatsCard label="p95 Latency" value={fmt(summary.http_req_duration.p95)} sub="threshold: <1000ms" status={summary.http_req_duration.p95 < 1000 ? "ok" : "error"} mono />
                    <StatsCard label="p99 Latency" value={fmt(summary.http_req_duration.p99)} status="neutral" mono />
                    <StatsCard label="Max Latency" value={fmt(summary.http_req_duration.max)} status="neutral" mono />
                </div>

                {/* Data transfer */}
                <div className="grid grid-cols-2 gap-3">
                    <StatsCard label="Data Received" value={fmtBytes(summary.totalDataReceived)} status="neutral" mono />
                    <StatsCard label="Data Sent" value={fmtBytes(summary.totalDataSent)} status="neutral" mono />
                </div>

                {/* Charts */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-medium tracking-widest uppercase text-(--text-muted)">Timeline</h2>
                        <button
                            onClick={() => openExplorer(["http_req_duration_p95", "vus", "http_reqs_rate"], "Custom Explorer")}
                            className="
                flex items-center gap-1.5 text-xs text-(--text-muted)
                hover:text-(--text-base) transition-colors
                border border-(--border) hover:border-(--border-hover)
                bg-(--surface) px-3 py-1.5 rounded-lg
              "
                        >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
                                <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
                            </svg>
                            Open Explorer
                        </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                        <MetricChart
                            title="Virtual Users" unit="VUs" type="area"
                            series={[{ key: "value", label: "VUs", color: "#60a5fa", data: timeSeries.vus }]}
                            onExpand={() => openExplorer(["vus"], "Virtual Users")}
                        />
                        <MetricChart
                            title="Requests / second" unit="req/s" type="area"
                            series={[{ key: "value", label: "Requests", color: "#34d399", data: timeSeries.http_reqs_rate }]}
                            onExpand={() => openExplorer(["http_reqs_rate"], "Requests / second")}
                        />
                        <MetricChart
                            title="HTTP Request Duration" unit="ms" type="line"
                            series={[
                                { key: "avg", label: "avg", color: "#60a5fa", data: timeSeries.http_req_duration_avg },
                                { key: "p95", label: "p95", color: "#f59e0b", data: timeSeries.http_req_duration_p95 },
                            ]}
                            referenceLines={[{ y: 1000, label: "1s threshold", color: "#ef4444" }]}
                            onExpand={() => openExplorer(["http_req_duration_avg", "http_req_duration_p95"], "HTTP Request Duration")}
                        />
                        <MetricChart
                            title="HTTP Error Rate" unit="%" type="area"
                            series={[{ key: "value", label: "Error %", color: "#f87171", data: timeSeries.http_req_failed_rate }]}
                            referenceLines={[{ y: 5, label: "5% threshold", color: "#ef4444" }]}
                            formatValue={(v) => v.toFixed(2)}
                            onExpand={() => openExplorer(["http_req_failed_rate"], "HTTP Error Rate")}
                        />
                        <MetricChart
                            title="Iteration Duration (avg)" unit="ms" type="area"
                            series={[{ key: "value", label: "iter_duration", color: "#a78bfa", data: timeSeries.iteration_duration_avg }]}
                            onExpand={() => openExplorer(["iteration_duration_avg"], "Iteration Duration")}
                        />
                        <MetricChart
                            title="Bandwidth" unit="KB/s" type="area"
                            series={[
                                { key: "rx", label: "received", color: "#34d399", data: timeSeries.data_received_rate },
                                { key: "tx", label: "sent", color: "#60a5fa", data: timeSeries.data_sent_rate },
                            ]}
                            formatValue={(v) => v.toFixed(1)}
                            onExpand={() => openExplorer(["data_received_rate", "data_sent_rate"], "Bandwidth")}
                        />
                    </div>
                </div>

                {/* Percentile Summary */}
                <div>
                    <h2 className="text-xs font-medium tracking-widest uppercase text-(--text-muted) mb-3">
                        Latency Distribution — http_req_duration
                    </h2>
                    <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                        {(["p50", "p75", "p90", "p95", "p99", "max"] as const).map((pct) => (
                            <StatsCard
                                key={pct}
                                label={pct}
                                value={fmt(summary.http_req_duration[pct === "max" ? "max" : pct])}
                                status={summary.http_req_duration[pct === "max" ? "max" : pct] > 2000 ? "error" : summary.http_req_duration[pct === "max" ? "max" : pct] > 1000 ? "warn" : "ok"}
                                mono
                            />
                        ))}
                    </div>
                </div>

                {/* Endpoints table */}
                {endpoints.length > 0 && <EndpointsTable endpoints={endpoints} />}

                <footer className="text-center text-xs text-(--text-muted) pb-4 font-mono opacity-50">
                    k6 Dashboard · {summary.totalRequests.toLocaleString()} requests · {testDuration} test
                </footer>
            </main>

            {/* Chart Explorer Dialog */}
            <ChartExplorer
                open={explorer.open}
                onClose={() => setExplorer((s) => ({ ...s, open: false }))}
                data={data}
                filename={filename}
                initialMetrics={explorer.metrics}
                initialTitle={explorer.title}
            />
        </div>
    );
}