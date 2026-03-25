// Raw k6 NDJSON types
export interface K6MetricDefinition {
    type: "Metric";
    data: {
        name: string;
        type: "gauge" | "counter" | "trend" | "rate";
        contains: string;
        thresholds: string[];
        submetrics: null | Array<{ name: string; suffix: string; tags: Record<string, string> }>;
    };
    metric: string;
}

export interface K6DataPoint {
    type: "Point";
    metric: string;
    data: {
        time: string;
        value: number;
        tags: Record<string, string>;
    };
}

export type K6RawLine = K6MetricDefinition | K6DataPoint;

// Processed / aggregated types
export interface TimeSeriesPoint {
    time: number; // epoch ms
    value: number;
}

export interface PercentileSnapshot {
    p50: number;
    p75: number;
    p90: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
    avg: number;
    count: number;
}

export interface EndpointStats {
    name: string;
    url: string;
    method: string;
    count: number;
    errorRate: number;
    avg: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
}

export interface BucketedSeries {
    /** Unix ms timestamp of the bucket start */
    time: number;
    /** Metric name → aggregated value */
    [metric: string]: number;
}

export interface ParsedK6Data {
    // Time series (bucketed by second)
    timeSeries: {
        vus: TimeSeriesPoint[];
        http_req_duration_avg: TimeSeriesPoint[];
        http_req_duration_p95: TimeSeriesPoint[];
        http_reqs_rate: TimeSeriesPoint[]; // req/s per bucket
        http_req_failed_rate: TimeSeriesPoint[];
        iteration_duration_avg: TimeSeriesPoint[];
        data_received_rate: TimeSeriesPoint[];
        data_sent_rate: TimeSeriesPoint[];
    };
    // Global summary stats
    summary: {
        totalRequests: number;
        totalIterations: number;
        totalErrors: number;
        errorRate: number;
        duration_ms: number; // test duration
        startTime: number;
        endTime: number;
        vus_max: number;
        http_req_duration: PercentileSnapshot;
        iteration_duration: PercentileSnapshot;
        checks_rate: number;
        totalDataReceived: number;
        totalDataSent: number;
        thresholds: Array<{ metric: string; condition: string; passed: boolean }>;
    };
    // Per-endpoint breakdown
    endpoints: EndpointStats[];
    // Metadata
    metricDefinitions: Record<string, K6MetricDefinition["data"]>;
}

export interface LoadingState {
    status: "idle" | "loading" | "done" | "error";
    progress?: string;
    error?: string;
}