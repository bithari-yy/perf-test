"use client";

import { ReactNode } from "react";

interface StatsCardProps {
    label: string;
    value: string | number;
    sub?: string;
    status?: "ok" | "warn" | "error" | "neutral";
    icon?: ReactNode;
    mono?: boolean;
}

const statusColors: Record<string, string> = {
    ok: "text-emerald-500",
    warn: "text-amber-500",
    error: "text-red-500",
    neutral: "text-(--text-base)",
};

const statusLine: Record<string, string> = {
    ok: "bg-emerald-500/20",
    warn: "bg-amber-500/20",
    error: "bg-red-500/20",
    neutral: "bg-(--border)",
};

export function StatsCard({ label, value, sub, status = "neutral", icon, mono = false }: StatsCardProps) {
    return (
        <div className="relative bg-(--surface) border border-(--border) rounded-xl p-5 hover:border-(--border-hover) transition-colors duration-200">
            <div className="flex items-start justify-between mb-3">
                <span className="text-xs font-medium tracking-widest uppercase text-(--text-muted)">{label}</span>
                {icon && <span className="text-(--text-muted) opacity-50">{icon}</span>}
            </div>
            <div className={`text-2xl font-bold ${statusColors[status]} ${mono ? "font-mono" : ""}`}>
                {value}
            </div>
            {sub && <div className="mt-1 text-xs text-(--text-muted) opacity-60">{sub}</div>}
            <div className={`absolute bottom-0 left-4 right-4 h-px ${statusLine[status]}`} />
        </div>
    );
}