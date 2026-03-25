"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ParsedK6Data } from "@/lib/types";
import {
    METRIC_OPTIONS,
    buildChartData,
    getMetricColors,
    mergeWithComparison,
    applySMA,
    applyScaling,
    computeAutoScaling,
    groupMetricsByUnit,
    AxisGroups,
    BuiltChartData,
    ScaledSeries,
} from "@/lib/explorerConfig";

const MAX_POINTS = 500;

export type ChartStyle = "line" | "area";

export interface ExplorerState {
    selectedMetrics: Set<keyof ParsedK6Data["timeSeries"]>;
    xAxisKey: string;
    chartStyle: ChartStyle;
    smoothingWindow: number;
    userMultipliers: Record<string, number>;
    chartData: BuiltChartData;
    scaling: Record<string, ScaledSeries>;
    metricColors: Record<string, string>;
    activeMetrics: Array<keyof ParsedK6Data["timeSeries"]>;
    axisGroups: AxisGroups;
    hasComparison: boolean;
    xDomain: [number | "auto", number | "auto"];
    toggleMetric: (key: keyof ParsedK6Data["timeSeries"]) => void;
    setXAxisKey: (key: string) => void;
    setChartStyle: (s: ChartStyle) => void;
    setSmoothingWindow: (w: number) => void;
    setUserMultiplier: (key: string, value: number) => void;
    setXDomain: (d: [number | "auto", number | "auto"]) => void;
}

export function useExplorerState(
    open: boolean,
    timeSeries: ParsedK6Data["timeSeries"],
    initialMetrics?: Array<keyof ParsedK6Data["timeSeries"]>,
    compareTimeSeries?: ParsedK6Data["timeSeries"] | null,
): ExplorerState {
    const [selectedMetrics, setSelectedMetrics] = useState<Set<keyof ParsedK6Data["timeSeries"]>>(
        () => new Set(
            initialMetrics ?? METRIC_OPTIONS.filter((m) => m.defaultSelected).map((m) => m.key)
        ),
    );
    const [xAxisKey, setXAxisKey] = useState<string>("time");
    const [chartStyle, setChartStyle] = useState<ChartStyle>("line");
    const [smoothingWindow, setSmoothingWindow] = useState<number>(1);
    const [userMultipliers, setUserMultipliers] = useState<Record<string, number>>({});
    const [xDomain, setXDomain] = useState<[number | "auto", number | "auto"]>(["auto", "auto"]);

    useEffect(() => {
        if (open) {
            setSelectedMetrics(new Set(
                initialMetrics ?? METRIC_OPTIONS.filter((m) => m.defaultSelected).map((m) => m.key)
            ));
            setUserMultipliers({});
            setXDomain(["auto", "auto"]);
        }
    }, [open, initialMetrics]);

    const toggleMetric = useCallback((key: keyof ParsedK6Data["timeSeries"]) => {
        setSelectedMetrics((prev) => {
            const next = new Set(prev);
            if (next.has(key)) { if (next.size > 1) next.delete(key); }
            else next.add(key);
            return next;
        });
    }, []);

    const setUserMultiplier = useCallback((key: string, value: number) => {
        setUserMultipliers((prev) => ({ ...prev, [key]: value }));
    }, []);

    const activeMetrics = useMemo(() => Array.from(selectedMetrics), [selectedMetrics]);
    const hasComparison = !!compareTimeSeries;

    // Group metrics by unit — same-unit metrics share an axis
    const axisGroups = useMemo(() => groupMetricsByUnit(activeMetrics), [activeMetrics]);

    const { chartData, scaling } = useMemo(() => {
        const metrics = activeMetrics.map((key) => ({ key, data: timeSeries[key] ?? [] }));
        if (xAxisKey !== "time" && !selectedMetrics.has(xAxisKey as keyof ParsedK6Data["timeSeries"])) {
            metrics.push({ key: xAxisKey as keyof ParsedK6Data["timeSeries"], data: timeSeries[xAxisKey as keyof ParsedK6Data["timeSeries"]] ?? [] });
        }

        const merged = mergeWithComparison(
            metrics,
            compareTimeSeries ?? {},
            compareTimeSeries ? activeMetrics : [],
            MAX_POINTS,
        );

        const smoothed = applySMA(merged, smoothingWindow);

        // Only the first metric of each axis group defines the domain.
        // extraKeys = metrics in groups beyond left + right → need scaling.
        const axisKeyPair = [axisGroups.leftKeys[0], axisGroups.rightKeys[0] ?? axisGroups.leftKeys[0]] as [string, string];
        const scaling = computeAutoScaling(smoothed, axisKeyPair, axisGroups.extraKeys);
        const scaled = applyScaling(smoothed, scaling, userMultipliers);
        return { chartData: buildChartData(xAxisKey, scaled), scaling };
    }, [activeMetrics, xAxisKey, selectedMetrics, timeSeries, compareTimeSeries,
        smoothingWindow, axisGroups, userMultipliers]);

    const metricColors = useMemo(() => getMetricColors(selectedMetrics), [selectedMetrics]);

    return {
        selectedMetrics, xAxisKey, chartStyle, smoothingWindow,
        userMultipliers, chartData, scaling, metricColors,
        activeMetrics, axisGroups, hasComparison, xDomain,
        toggleMetric, setXAxisKey, setChartStyle, setSmoothingWindow,
        setUserMultiplier, setXDomain,
    };
}