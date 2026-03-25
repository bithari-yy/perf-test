"use client";

import { useCallback, useState } from "react";
import { ParsedK6Data } from "@/lib/types";

export type CompareStatus = "idle" | "loading" | "ready" | "error";

export interface CompareState {
    status: CompareStatus;
    filename: string | null;
    timeSeries: ParsedK6Data["timeSeries"] | null;
    error: string | null;
    load: (filename: string) => Promise<void>;
    clear: () => void;
}

export function useCompareFile(): CompareState {
    const [status, setStatus] = useState<CompareStatus>("idle");
    const [filename, setFilename] = useState<string | null>(null);
    const [timeSeries, setTimeSeries] = useState<ParsedK6Data["timeSeries"] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (file: string) => {
        setStatus("loading");
        setFilename(file);
        setError(null);
        try {
            const res = await fetch(`/api/metrics?file=${encodeURIComponent(file)}`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data: { data: ParsedK6Data } = await res.json();
            setTimeSeries(data.data.timeSeries);
            setStatus("ready");
        } catch (e: any) {
            setError(e?.message ?? "Failed to load file");
            setStatus("error");
        }
    }, []);

    const clear = useCallback(() => {
        setStatus("idle");
        setFilename(null);
        setTimeSeries(null);
        setError(null);
    }, []);

    return { status, filename, timeSeries, error, load, clear };
}