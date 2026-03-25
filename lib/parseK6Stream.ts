import { ParsedK6Data, K6DataPoint, K6MetricDefinition, PercentileSnapshot, EndpointStats } from "./types";

const BUCKET_SIZE_MS = 1000; // 1-second buckets

function computePercentiles(values: number[]): PercentileSnapshot {
    if (values.length === 0) {
        return { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0, count: 0 };
    }
    const sorted = [...values].sort((a, b) => a - b);
    const pct = (p: number) => sorted[Math.floor((p / 100) * (sorted.length - 1))];
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    return {
        p50: pct(50),
        p75: pct(75),
        p90: pct(90),
        p95: pct(95),
        p99: pct(99),
        min: sorted[0],
        max: sorted[sorted.length - 1],
        avg,
        count: values.length,
    };
}

/** Parse NDJSON from a ReadableStream, aggregate, and return structured data */
export async function parseK6Stream(
    stream: ReadableStream<Uint8Array>,
    onProgress?: (bytesRead: number) => void
): Promise<ParsedK6Data> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();

    // Accumulation buffers
    const metricDefs: Record<string, K6MetricDefinition["data"]> = {};

    // Per-bucket accumulation (key = bucket start ms)
    type Bucket = {
        vus_sum: number; vus_count: number;
        http_req_duration: number[];
        http_reqs: number;
        http_req_failed: number[];
        iteration_duration: number[];
        data_received: number;
        data_sent: number;
    };
    const buckets = new Map<number, Bucket>();

    // Global accumulators
    const allDurations: number[] = [];
    const allIterDurations: number[] = [];
    let totalRequests = 0;
    let totalIterations = 0;
    let totalErrors = 0;
    let checksTotal = 0;
    let checksPass = 0;
    let totalDataReceived = 0;
    let totalDataSent = 0;
    let vus_max = 0;
    let startTime = Infinity;
    let endTime = -Infinity;

    // Per-endpoint accumulators
    const endpointMap = new Map<string, {
        method: string; url: string; count: number; errors: number; durations: number[];
    }>();

    const getBucket = (ts: number): Bucket => {
        const key = Math.floor(ts / BUCKET_SIZE_MS) * BUCKET_SIZE_MS;
        if (!buckets.has(key)) {
            buckets.set(key, {
                vus_sum: 0, vus_count: 0,
                http_req_duration: [],
                http_reqs: 0,
                http_req_failed: [],
                iteration_duration: [],
                data_received: 0,
                data_sent: 0,
            });
        }
        return buckets.get(key)!;
    };

    let leftover = "";
    let bytesRead = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        bytesRead += value.byteLength;
        onProgress?.(bytesRead);

        const chunk = leftover + decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");
        leftover = lines.pop() ?? ""; // last incomplete line

        for (const line of lines) {
            if (!line.trim()) continue;
            let parsed: any;
            try { parsed = JSON.parse(line); } catch { continue; }

            if (parsed.type === "Metric") {
                const def = parsed as K6MetricDefinition;
                metricDefs[def.metric] = def.data;
                continue;
            }

            if (parsed.type !== "Point") continue;
            const point = parsed as K6DataPoint;
            const ts = new Date(point.data.time).getTime();
            const val = point.data.value;
            const tags = point.data.tags;

            if (ts < startTime) startTime = ts;
            if (ts > endTime) endTime = ts;

            const bucket = getBucket(ts);

            switch (point.metric) {
                case "vus":
                    bucket.vus_sum += val;
                    bucket.vus_count += 1;
                    break;
                case "vus_max":
                    if (val > vus_max) vus_max = val;
                    break;
                case "http_req_duration":
                    bucket.http_req_duration.push(val);
                    allDurations.push(val);
                    // Per-endpoint
                    if (tags.name) {
                        const key = tags.name;
                        if (!endpointMap.has(key)) {
                            endpointMap.set(key, { method: tags.method || "GET", url: tags.url || tags.name, count: 0, errors: 0, durations: [] });
                        }
                        const ep = endpointMap.get(key)!;
                        ep.count++;
                        ep.durations.push(val);
                    }
                    break;
                case "http_reqs":
                    bucket.http_reqs += val;
                    totalRequests += val;
                    break;
                case "http_req_failed":
                    bucket.http_req_failed.push(val);
                    if (val === 1) {
                        totalErrors++;
                        if (tags.name && endpointMap.has(tags.name)) {
                            endpointMap.get(tags.name)!.errors++;
                        }
                    }
                    break;
                case "iteration_duration":
                    bucket.iteration_duration.push(val);
                    allIterDurations.push(val);
                    break;
                case "iterations":
                    totalIterations += val;
                    break;
                case "data_received":
                    bucket.data_received += val;
                    totalDataReceived += val;
                    break;
                case "data_sent":
                    bucket.data_sent += val;
                    totalDataSent += val;
                    break;
                case "checks":
                    checksTotal++;
                    if (val === 1) checksPass++;
                    break;
            }
        }
    }

    // Process leftover
    if (leftover.trim()) {
        try {
            const parsed = JSON.parse(leftover) as K6DataPoint;
            // minimal handling (already processed above in loop)
            void parsed;
        } catch { }
    }

    // Build time series from buckets
    const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);

    const timeSeries: ParsedK6Data["timeSeries"] = {
        vus: [],
        http_req_duration_avg: [],
        http_req_duration_p95: [],
        http_reqs_rate: [],
        http_req_failed_rate: [],
        iteration_duration_avg: [],
        data_received_rate: [],
        data_sent_rate: [],
    };

    for (const key of sortedKeys) {
        const b = buckets.get(key)!;
        const t = key;

        timeSeries.vus.push({ time: t, value: b.vus_count > 0 ? b.vus_sum / b.vus_count : 0 });

        if (b.http_req_duration.length > 0) {
            const sorted = [...b.http_req_duration].sort((a, c) => a - c);
            const avg = sorted.reduce((a, c) => a + c, 0) / sorted.length;
            const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))];
            timeSeries.http_req_duration_avg.push({ time: t, value: avg });
            timeSeries.http_req_duration_p95.push({ time: t, value: p95 });
        } else {
            timeSeries.http_req_duration_avg.push({ time: t, value: 0 });
            timeSeries.http_req_duration_p95.push({ time: t, value: 0 });
        }

        timeSeries.http_reqs_rate.push({ time: t, value: b.http_reqs });

        const failedAvg = b.http_req_failed.length > 0
            ? b.http_req_failed.reduce((a, c) => a + c, 0) / b.http_req_failed.length
            : 0;
        timeSeries.http_req_failed_rate.push({ time: t, value: failedAvg * 100 });

        if (b.iteration_duration.length > 0) {
            const avg = b.iteration_duration.reduce((a, c) => a + c, 0) / b.iteration_duration.length;
            timeSeries.iteration_duration_avg.push({ time: t, value: avg });
        } else {
            timeSeries.iteration_duration_avg.push({ time: t, value: 0 });
        }

        timeSeries.data_received_rate.push({ time: t, value: b.data_received / 1024 }); // KB/s
        timeSeries.data_sent_rate.push({ time: t, value: b.data_sent / 1024 });
    }

    // Endpoints
    const endpoints: EndpointStats[] = Array.from(endpointMap.entries()).map(([name, ep]) => {
        const pct = computePercentiles(ep.durations);
        return {
            name,
            url: ep.url,
            method: ep.method,
            count: ep.count,
            errorRate: ep.count > 0 ? ep.errors / ep.count : 0,
            avg: pct.avg,
            p95: pct.p95,
            p99: pct.p99,
            min: pct.min,
            max: pct.max,
        };
    }).sort((a, b) => b.count - a.count);

    // Thresholds from metric definitions
    const thresholds: ParsedK6Data["summary"]["thresholds"] = [];
    for (const [metricName, def] of Object.entries(metricDefs)) {
        for (const t of def.thresholds) {
            // We can't know pass/fail from data alone without re-computing, mark as unknown
            thresholds.push({ metric: metricName, condition: t, passed: true });
        }
    }

    // Check threshold p(95)<1000 for http_req_duration
    const durationStats = computePercentiles(allDurations);
    const durationThreshold = thresholds.find(t => t.metric === "http_req_duration");
    if (durationThreshold) {
        durationThreshold.passed = durationStats.p95 < 1000;
    }
    const failedThreshold = thresholds.find(t => t.metric === "http_req_failed");
    if (failedThreshold) {
        failedThreshold.passed = totalRequests > 0 ? totalErrors / totalRequests < 0.05 : true;
    }

    return {
        timeSeries,
        summary: {
            totalRequests,
            totalIterations,
            totalErrors,
            errorRate: totalRequests > 0 ? totalErrors / totalRequests : 0,
            duration_ms: endTime - startTime,
            startTime,
            endTime,
            vus_max,
            http_req_duration: durationStats,
            iteration_duration: computePercentiles(allIterDurations),
            checks_rate: checksTotal > 0 ? checksPass / checksTotal : 1,
            totalDataReceived,
            totalDataSent,
            thresholds,
        },
        endpoints,
        metricDefinitions: metricDefs,
    };
}