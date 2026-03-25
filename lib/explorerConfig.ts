import { TimeSeriesPoint, ParsedK6Data } from "@/lib/types";

/* ─── Catalogue ──────────────────────────────────────────────────────────── */

export interface MetricOption {
    key: keyof ParsedK6Data["timeSeries"];
    label: string;
    unit: string;
    color: string;
    defaultSelected?: boolean;
}

export const METRIC_OPTIONS: MetricOption[] = [
    { key: "vus", label: "Virtual Users", unit: "VUs", color: "#60a5fa", defaultSelected: true },
    { key: "http_reqs_rate", label: "Requests/s", unit: "req/s", color: "#34d399", defaultSelected: true },
    { key: "http_req_duration_avg", label: "Duration avg", unit: "ms", color: "#818cf8" },
    { key: "http_req_duration_p95", label: "Duration p95", unit: "ms", color: "#f59e0b", defaultSelected: true },
    { key: "http_req_failed_rate", label: "Error rate", unit: "%", color: "#f87171" },
    { key: "iteration_duration_avg", label: "Iteration duration", unit: "ms", color: "#a78bfa" },
    { key: "data_received_rate", label: "Data received", unit: "KB/s", color: "#34d399" },
    { key: "data_sent_rate", label: "Data sent", unit: "KB/s", color: "#fb923c" },
];

export const X_AXIS_OPTIONS: Array<{ value: string; label: string }> = [
    { value: "time", label: "Time" },
    { value: "vus", label: "Virtual Users" },
    { value: "http_reqs_rate", label: "Requests/s" },
    { value: "http_req_duration_avg", label: "Duration avg (ms)" },
    { value: "http_req_duration_p95", label: "Duration p95 (ms)" },
    { value: "iteration_duration_avg", label: "Iteration duration (ms)" },
];

export const CHART_COLORS = [
    "#60a5fa", "#34d399", "#f59e0b", "#f87171",
    "#a78bfa", "#fb923c", "#38bdf8", "#4ade80",
];

/* ─── Axis grouping ──────────────────────────────────────────────────────── */

/**
 * Group active metrics by their unit so same-nature metrics share a Y axis.
 *
 * leftKeys  — first unit group  → left axis
 * rightKeys — second unit group → right axis (may be empty)
 * extraKeys — remaining groups  → scaled onto left axis
 *
 * Within a group the first metric defines the axis domain; others share it
 * with no scaling transform.
 */
export interface AxisGroups {
    leftKeys: string[];
    rightKeys: string[];
    extraKeys: string[];
    leftUnit: string;
    rightUnit: string;
}

export function groupMetricsByUnit(activeMetrics: string[]): AxisGroups {
    const unitOrder: string[] = [];
    const byUnit: Record<string, string[]> = {};

    for (const key of activeMetrics) {
        const unit = METRIC_OPTIONS.find((m) => m.key === key)?.unit ?? key;
        if (!byUnit[unit]) { byUnit[unit] = []; unitOrder.push(unit); }
        byUnit[unit].push(key);
    }

    const leftUnit = unitOrder[0] ?? "";
    const rightUnit = unitOrder[1] ?? "";
    const leftKeys = byUnit[leftUnit] ?? [];
    const rightKeys = byUnit[rightUnit] ?? [];
    const extraKeys = unitOrder.slice(2).flatMap((u) => byUnit[u]);

    return { leftKeys, rightKeys, extraKeys, leftUnit, rightUnit };
}

/* ─── Data helpers ───────────────────────────────────────────────────────── */

export function downsample(data: TimeSeriesPoint[], n: number): TimeSeriesPoint[] {
    if (data.length <= n) return data;
    const step = Math.ceil(data.length / n);
    return data.filter((_, i) => i % step === 0);
}

export function mergeByTime(
    metrics: Array<{ key: string; data: TimeSeriesPoint[] }>,
    maxPoints: number,
): Record<string, number>[] {
    const map = new Map<number, Record<string, number>>();
    for (const m of metrics) {
        for (const pt of downsample(m.data, maxPoints)) {
            if (!map.has(pt.time)) map.set(pt.time, { time: pt.time });
            map.get(pt.time)![m.key] = pt.value;
        }
    }
    return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

export interface BuiltChartData {
    data: Record<string, number>[];
    xIsTime: boolean;
}

export function buildChartData(
    xKey: string,
    merged: Record<string, number>[],
): BuiltChartData {
    if (xKey === "time") return { data: merged, xIsTime: true };
    const remapped = merged
        .filter((r) => r[xKey] !== undefined)
        .map((r) => ({ ...r, __x: r[xKey] }))
        .sort((a, b) => a.__x - b.__x);
    return { data: remapped, xIsTime: false };
}

/* ─── Smoothing (SMA) ────────────────────────────────────────────────────── */

/**
 * Centred Simple Moving Average.
 *   SMA(i, w) = (1/w) * Σ x_j   for j ∈ [i - floor(w/2), i + floor(w/2)]
 * window = 1 → identity (no smoothing).
 */
export function applySMA(
    data: Record<string, number>[],
    window: number,
): Record<string, number>[] {
    if (window <= 1 || data.length === 0) return data;
    const half = Math.floor(window / 2);
    const reserved = new Set(["time", "__x"]);
    return data.map((row, i) => {
        const out: Record<string, number> = {};
        for (const key of Object.keys(row)) {
            if (reserved.has(key)) { out[key] = row[key]; continue; }
            const lo = Math.max(0, i - half);
            const hi = Math.min(data.length - 1, i + half);
            let sum = 0, count = 0;
            for (let j = lo; j <= hi; j++) {
                const v = data[j][key];
                if (v !== undefined && !Number.isNaN(v)) { sum += v; count++; }
            }
            out[key] = count > 0 ? sum / count : row[key];
        }
        return out;
    });
}

/* ─── Per-metric Y scaling (metrics 3+) ─────────────────────────────────── */

/**
 * Describes the linear transform applied to a metric so it fits visually
 * within the domain of the left Y axis.
 *
 *   y_auto = y_original * scale + offset
 *
 * where:
 *   scale  = (refMax - refMin) / (metricMax - metricMin)
 *   offset = refMin - metricMin * scale
 *
 * The user can further adjust with a multiplier m applied around the midpoint
 * of the auto-scaled range:
 *
 *   midpoint  = (refMax + refMin) / 2
 *   y_final   = midpoint + (y_auto - midpoint) * m
 *             = y_auto * m + midpoint * (1 - m)
 *
 * Inverse (for tooltip):
 *   y_original = ((y_final - midpoint * (1 - m)) / m - offset) / scale
 */
export interface ScaledSeries {
    scaledKey: string;   // dataKey used in Recharts, e.g. "__scaled_vus"
    originalKey: string;
    scale: number;
    offset: number;
    midpoint: number;
}

export function computeAutoScaling(
    data: Record<string, number>[],
    axisKeys: [string, string],
    extraKeys: string[],
): Record<string, ScaledSeries> {
    if (extraKeys.length === 0 || data.length === 0) return {};

    // Reference domain = left axis (first metric)
    const refKey = axisKeys[0];
    let refMin = Infinity, refMax = -Infinity;
    for (const row of data) {
        const v = row[refKey];
        if (v !== undefined && isFinite(v)) {
            if (v < refMin) refMin = v;
            if (v > refMax) refMax = v;
        }
    }
    if (!isFinite(refMin)) { refMin = 0; refMax = 1; }
    if (refMax === refMin) refMax = refMin + 1;
    const refRange = refMax - refMin;
    const midpoint = (refMax + refMin) / 2;

    const result: Record<string, ScaledSeries> = {};

    for (const key of extraKeys) {
        let kMin = Infinity, kMax = -Infinity;
        for (const row of data) {
            const v = row[key];
            if (v !== undefined && isFinite(v)) {
                if (v < kMin) kMin = v;
                if (v > kMax) kMax = v;
            }
        }
        if (!isFinite(kMin)) { kMin = 0; kMax = 1; }
        if (kMax === kMin) kMax = kMin + 1;
        const kRange = kMax - kMin;

        const scale = refRange / kRange;
        const offset = refMin - kMin * scale;

        result[key] = { scaledKey: `__scaled_${key}`, originalKey: key, scale, offset, midpoint };
    }
    return result;
}

/**
 * Materialise __scaled_* columns into every data row.
 * userMultiplier applies around the midpoint so the shape is preserved
 * but the amplitude expands/compresses symmetrically.
 */
export function applyScaling(
    data: Record<string, number>[],
    scaling: Record<string, ScaledSeries>,
    userMultipliers: Record<string, number>,
): Record<string, number>[] {
    if (Object.keys(scaling).length === 0) return data;
    return data.map((row) => {
        const next = { ...row };
        for (const [key, s] of Object.entries(scaling)) {
            const v = row[key];
            if (v !== undefined) {
                const m = userMultipliers[key] ?? 1;
                const autoVal = v * s.scale + s.offset;
                next[s.scaledKey] = s.midpoint + (autoVal - s.midpoint) * m;
            }
        }
        return next;
    });
}

/** Inverse: recover original value from a scaled+multiplied Recharts value. */
export function inverseScale(
    scaledValue: number,
    s: ScaledSeries,
    userMultiplier: number,
): number {
    const m = userMultiplier || 1;
    const autoVal = s.midpoint + (scaledValue - s.midpoint) / m;
    return (autoVal - s.offset) / s.scale;
}

export function getMetricColors(
    selectedMetrics: Set<keyof ParsedK6Data["timeSeries"]>,
): Record<string, string> {
    const map: Record<string, string> = {};
    Array.from(selectedMetrics).forEach((key, i) => {
        const found = METRIC_OPTIONS.find((m) => m.key === key);
        map[key] = found?.color ?? CHART_COLORS[i % CHART_COLORS.length];
    });
    return map;
}

/* ─── Comparison helpers ─────────────────────────────────────────────────── */

/** Prefix used to namespace comparison-file series in merged data rows */
export const CMP_PREFIX = "__cmp_";

/**
 * Build a merged dataset combining file A and file B time-series.
 * File B keys are prefixed with CMP_PREFIX so they coexist in the same rows.
 *
 * Both files are time-aligned independently (each downsampled to maxPoints),
 * then joined on the nearest second bucket so shapes are comparable even if
 * test start times differ (we normalise both to t=0).
 */
export function mergeWithComparison(
    primaryMetrics: Array<{ key: string; data: TimeSeriesPoint[] }>,
    compareTimeSeries: Record<string, TimeSeriesPoint[]>,
    activeMetrics: string[],
    maxPoints: number,
): Record<string, number>[] {
    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Normalise a raw TimeSeriesPoint array to elapsed ms (t - tMin), then bucket
     *  into 1000ms slots so both files land on the same integer grid. */
    const normalise = (pts: TimeSeriesPoint[]): TimeSeriesPoint[] => {
        if (pts.length === 0) return [];
        const sorted = [...pts].sort((a, b) => a.time - b.time);
        const tMin = sorted[0].time;
        // Round each point to nearest 1000ms bucket
        return sorted.map((p) => ({ time: Math.round((p.time - tMin) / 1000) * 1000, value: p.value }));
    };

    // ── Primary (file A) — normalise BEFORE downsample ────────────────────────
    const allAMetrics = primaryMetrics.map((m) => ({
        key: m.key,
        data: normalise(m.data),
    }));

    const mapA = new Map<number, Record<string, number>>();
    for (const m of allAMetrics) {
        for (const pt of downsample(m.data, maxPoints)) {
            if (!mapA.has(pt.time)) mapA.set(pt.time, { time: pt.time });
            mapA.get(pt.time)![m.key] = pt.value;
        }
    }
    const rowsA = Array.from(mapA.values()).sort((a, b) => a.time - b.time);
    if (rowsA.length === 0) return rowsA;

    // ── Comparison (file B) — normalise BEFORE downsample ────────────────────
    const mapB = new Map<number, Record<string, number>>();
    for (const key of activeMetrics) {
        const normB = normalise(compareTimeSeries[key] ?? []);
        for (const pt of downsample(normB, maxPoints)) {
            if (!mapB.has(pt.time)) mapB.set(pt.time, { time: pt.time });
            mapB.get(pt.time)![key] = pt.value;
        }
    }
    const rowsB = Array.from(mapB.values()).sort((a, b) => a.time - b.time);

    // ── Merge A + B by exact elapsed-ms bucket (both are on 1000ms grid now) ─
    const bByTime = new Map<number, Record<string, number>>();
    for (const r of rowsB) bByTime.set(r.time, r);

    const result: Record<string, number>[] = [];
    for (const rowA of rowsA) {
        const merged: Record<string, number> = { ...rowA };

        // Exact match first, then ±1000ms fallback (handles minor bucket drift)
        const rowB = bByTime.get(rowA.time)
            ?? bByTime.get(rowA.time - 1000)
            ?? bByTime.get(rowA.time + 1000);

        if (rowB) {
            for (const key of activeMetrics) {
                const v = rowB[key];
                if (v !== undefined) merged[CMP_PREFIX + key] = v;
            }
        }
        result.push(merged);
    }
    return result;
}

/** Derive a visually distinct "comparison" colour from the base colour.
 *  Shifts hue by +25° and desaturates slightly, keeping it recognisable. */
export function compareColor(hexColor: string): string {
    // Parse hex → rgb
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);

    // rgb → hsl
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6; break;
            case gn: h = ((bn - rn) / d + 2) / 6; break;
            case bn: h = ((rn - gn) / d + 4) / 6; break;
        }
    }

    // Shift hue +25°, clamp saturation
    const h2 = (h + 25 / 360) % 1;
    const s2 = Math.min(s * 0.85, 1);

    // hsl → rgb
    const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1; if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    const q2 = l < 0.5 ? l * (1 + s2) : l + s2 - l * s2;
    const p2 = 2 * l - q2;
    const tr = Math.round(hue2rgb(p2, q2, h2 + 1 / 3) * 255);
    const tg = Math.round(hue2rgb(p2, q2, h2) * 255);
    const tb = Math.round(hue2rgb(p2, q2, h2 - 1 / 3) * 255);
    return `#${tr.toString(16).padStart(2, "0")}${tg.toString(16).padStart(2, "0")}${tb.toString(16).padStart(2, "0")}`;
}