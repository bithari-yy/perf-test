"use client";

interface LoadingScreenProps {
    message?: string;
    fileSizeMB?: string;
}

export function LoadingScreen({ message = "Parsing k6 results…", fileSizeMB }: LoadingScreenProps) {
    return (
        <div className="min-h-screen bg-(--bg) flex flex-col items-center justify-center gap-6">
            <div className="relative w-12 h-12">
                <div className="absolute inset-0 rounded-full border border-(--border) animate-ping" style={{ animationDuration: "2s" }} />
                <div className="absolute inset-2 rounded-full border border-(--border-hover) animate-spin" style={{ animationDuration: "3s" }} />
                <div className="absolute inset-4 rounded-full bg-(--surface)" />
            </div>
            <div className="text-center">
                <p className="text-(--text-base) text-sm font-medium">{message}</p>
                {fileSizeMB && (
                    <p className="text-(--text-muted) text-xs mt-1 font-mono opacity-60">
                        File: {fileSizeMB} MB — large files may take a moment
                    </p>
                )}
            </div>
            <div className="w-full max-w-5xl px-6 mt-8 grid grid-cols-4 gap-4">
                {[...Array(4).map((_, i) => (
                    <div key={i} className="h-24 bg-(--surface) rounded-xl animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
                ))]}
            </div>
            <div className="w-full max-w-5xl px-6 grid grid-cols-2 gap-4">
                {[...Array(4).map((_, i) => (
                    <div key={i} className="h-52 bg-(--surface) rounded-xl animate-pulse" style={{ animationDelay: `${i * 0.1}s` }} />
                ))]}
            </div>
        </div>
    );
}