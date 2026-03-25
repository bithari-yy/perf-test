"use client";

import { useEffect, useState } from "react";

interface FileInfo {
    name: string;
    sizeMB: string;
    modified: string;
}

interface CompareFilePickerProps {
    open: boolean;
    currentFilename: string;          // exclude the already-loaded file
    onPick: (filename: string) => void;
    onClose: () => void;
}

export function CompareFilePicker({ open, currentFilename, onPick, onClose }: CompareFilePickerProps) {
    const [files, setFiles] = useState<FileInfo[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setLoading(true);
        setError(null);
        fetch("/api/files")
            .then((r) => r.json())
            .then((d) => setFiles((d.files ?? []).filter((f: FileInfo) => f.name !== currentFilename)))
            .catch(() => setError("Could not list files"))
            .finally(() => setLoading(false));
    }, [open, currentFilename]);

    // Close on Escape
    useEffect(() => {
        if (!open) return;
        const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", h);
        return () => window.removeEventListener("keydown", h);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div
                className="w-full max-w-md rounded-2xl overflow-hidden bg-(--bg) border border-(--border) shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-(--border)">
                    <div>
                        <h3 className="text-sm font-semibold text-(--text-base)">Select comparison file</h3>
                        <p className="text-xs text-(--text-muted) mt-0.5">
                            Results will be overlaid on the same chart
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-(--surface) border border-(--border) text-(--text-muted) hover:text-(--text-base) hover:border-(--border-hover) transition-all"
                    >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 max-h-80 overflow-y-auto">
                    {loading && (
                        <div className="flex items-center justify-center py-8 text-(--text-muted) text-sm">
                            Loading files…
                        </div>
                    )}
                    {error && (
                        <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                            {error}
                        </div>
                    )}
                    {!loading && !error && files.length === 0 && (
                        <div className="flex items-center justify-center py-8 text-(--text-muted) text-sm">
                            No other files found in <code className="font-mono ml-1">/public</code>
                        </div>
                    )}
                    {!loading && files.map((f) => (
                        <button
                            key={f.name}
                            onClick={() => { onPick(f.name); onClose(); }}
                            className="w-full flex items-center justify-between px-4 py-3 mb-1 rounded-xl border border-(--border) bg-(--surface) hover:border-(--border-hover) hover:bg-(--bg) transition-all text-left"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                {/* File icon */}
                                <div className="w-8 h-8 rounded-lg bg-(--border) flex items-center justify-center shrink-0 text-(--text-muted)">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                        <polyline points="14 2 14 8 20 8" />
                                    </svg>
                                </div>
                                <div className="min-w-0">
                                    <div className="text-sm text-(--text-base) font-mono truncate">{f.name}</div>
                                    <div className="text-xs text-(--text-muted) opacity-60 mt-0.5">
                                        {f.sizeMB} MB · {new Date(f.modified).toLocaleDateString("fr-FR")}
                                    </div>
                                </div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-(--text-muted) shrink-0 ml-2">
                                <polyline points="9 18 15 12 9 6" />
                            </svg>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}