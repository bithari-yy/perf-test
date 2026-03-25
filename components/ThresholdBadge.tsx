"use client";

interface ThresholdBadgeProps {
    metric: string;
    condition: string;
    passed: boolean;
}

export function ThresholdBadge({ metric, condition, passed }: ThresholdBadgeProps) {
    return (
        <div className={`
      flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono
      ${passed
                ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-500"
                : "bg-red-500/10 border border-red-500/20 text-red-500"
            }
    `}>
            <span className={`w-1.5 h-1.5 rounded-full ${passed ? "bg-emerald-500" : "bg-red-500"}`} />
            <span className="text-(--text-muted)">{metric}</span>
            <span className="opacity-40">›</span>
            <span>{condition}</span>
            <span className="ml-1">{passed ? "✓" : "✗"}</span>
        </div>
    );
}