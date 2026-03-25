"use client";

import { EndpointStats } from "@/lib/types";
import { useState } from "react";

interface EndpointsTableProps {
    endpoints: EndpointStats[];
}

type SortKey = keyof Pick<EndpointStats, "count" | "avg" | "p95" | "p99" | "errorRate" | "min" | "max">;

function fmt(ms: number) {
    if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
    return `${ms.toFixed(0)}ms`;
}

function shortName(url: string): string {
    try { return new URL(url).pathname; } catch { return url; }
}

export function EndpointsTable({ endpoints }: EndpointsTableProps) {
    const [sortKey, setSortKey] = useState<SortKey>("count");
    const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

    const sorted = [...endpoints].sort((a, b) => {
        const diff = a[sortKey] - b[sortKey];
        return sortDir === "desc" ? -diff : diff;
    });

    const toggleSort = (key: SortKey) => {
        if (sortKey === key) setSortDir((d) => d === "desc" ? "asc" : "desc");
        else { setSortKey(key); setSortDir("desc"); }
    };

    const SortIcon = ({ k }: { k: SortKey }) =>
        sortKey !== k
            ? <span className="text-(--text-muted) opacity-30"> ↕</span>
            : <span className="text-(--text-muted)">{sortDir === "desc" ? " ↓" : " ↑"}</span>;

    const Th = ({ label, k }: { label: string; k: SortKey }) => (
        <th
            className="px-4 py-3 text-left text-xs font-medium tracking-widest uppercase text-(--text-muted) cursor-pointer select-none hover:text-(--text-base) transition-colors"
            onClick={() => toggleSort(k)}
        >
            {label}<SortIcon k={k} />
        </th>
    );

    return (
        <div className="bg-(--surface) border border-(--border) rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-(--border)">
                <h3 className="text-sm font-medium text-(--text-base) tracking-wide">Endpoints Breakdown</h3>
                <p className="text-xs text-(--text-muted) mt-0.5 opacity-60">{endpoints.length} endpoints tested</p>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-(--bg)">
                        <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium tracking-widest uppercase text-(--text-muted)">Endpoint</th>
                            <Th label="Requests" k="count" />
                            <Th label="Avg" k="avg" />
                            <Th label="p95" k="p95" />
                            <Th label="p99" k="p99" />
                            <Th label="Min" k="min" />
                            <Th label="Max" k="max" />
                            <Th label="Error Rate" k="errorRate" />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-(--border)">
                        {sorted.map((ep) => {
                            const errColor = ep.errorRate > 0.05 ? "text-red-500" : ep.errorRate > 0 ? "text-amber-500" : "text-emerald-500";
                            const p95Color = ep.p95 > 1000 ? "text-red-500" : ep.p95 > 500 ? "text-amber-500" : "text-(--text-base)";
                            return (
                                <tr key={ep.name} className="hover:bg-(--bg) transition-colors">
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono bg-(--border) text-(--text-muted) px-1.5 py-0.5 rounded">
                                                {ep.method}
                                            </span>
                                            <span className="text-sm text-(--text-base) font-mono truncate max-w-xs" title={ep.url}>
                                                {shortName(ep.url)}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-sm text-(--text-base)">{ep.count.toLocaleString()}</td>
                                    <td className="px-4 py-3 font-mono text-sm text-(--text-muted)">{fmt(ep.avg)}</td>
                                    <td className={`px-4 py-3 font-mono text-sm font-medium ${p95Color}`}>{fmt(ep.p95)}</td>
                                    <td className="px-4 py-3 font-mono text-sm text-(--text-muted)">{fmt(ep.p99)}</td>
                                    <td className="px-4 py-3 font-mono text-sm text-(--text-muted) opacity-60">{fmt(ep.min)}</td>
                                    <td className="px-4 py-3 font-mono text-sm text-(--text-muted) opacity-60">{fmt(ep.max)}</td>
                                    <td className={`px-4 py-3 font-mono text-sm font-medium ${errColor}`}>
                                        {(ep.errorRate * 100).toFixed(2)}%
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}