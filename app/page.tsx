"use client";

import { useState, useEffect, useCallback } from "react";
import { ParsedK6Data } from "@/lib/types";
import { K6Dashboard } from "@/components/K6dashboard";
import { LoadingScreen } from "@/components/LoadingScreen";

interface FileInfo {
    name: string;
    sizeMB: string;
    modified: string;
}

export type Status = "idle" | "loading" | "done" | "error";

export default function Home() {
    const [files, setFiles] = useState<FileInfo[]>([]);
    const [selectedFile, setSelectedFile] = useState<string>("");
    const [status, setStatus] = useState<Status>("idle");
    const [data, setData] = useState<ParsedK6Data | null>(null);
    const [error, setError] = useState<string>("");
    const [selectedFileMB, setSelectedFileMB] = useState<string>("");

    // Load file list on mount
    useEffect(() => {
        fetch("/api/files")
            .then((r) => r.json())
            .then(({ files: f }: { files: FileInfo[] }) => {
                setFiles(f);
                if (f.length > 0) setSelectedFile(f[0].name);
            })
            .catch(() => { });
    }, []);

    const loadFile = useCallback(async (filename: string) => {
        if (!filename) return;
        setStatus("loading");
        setData(null);
        setError("");
        const mb = files.find((f) => f.name === filename)?.sizeMB ?? "";
        setSelectedFileMB(mb);

        try {
            const res = await fetch(`/api/metrics?file=${encodeURIComponent(filename)}`);
            if (!res.ok) {
                const body = await res.json();
                throw new Error(body.error || `HTTP ${res.status}`);
            }
            const body = await res.json();
            setData(body.data as ParsedK6Data);
            setStatus("done");
        } catch (e: any) {
            setError(e.message || "Unknown error");
            setStatus("error");
        }
    }, [files]);

    if (status === "idle" || status === "error") {
        return (
            <div className="min-h-screen bg-[#080b10] flex flex-col items-center justify-center gap-8 px-4">
                {/* Title */}
                <div className="text-center">
                    <div className="flex items-center justify-center gap-2 mb-3">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/50" />
                        <span className="text-xs font-medium tracking-widest uppercase text-slate-500">k6 Load Test</span>
                    </div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">Dashboard</h1>
                    <p className="text-slate-500 text-sm mt-2">
                        Place your k6 JSON output in <code className="text-slate-400 font-mono bg-white/5 px-1 py-0.5 rounded">/public</code> and select it below.
                    </p>
                </div>

                {/* File selector */}
                <div className="w-full max-w-md space-y-4">
                    {files?.length === 0 ? (
                        <div className="text-center text-slate-600 text-sm border border-dashed border-white/10 rounded-xl py-8">
                            No JSON files found in <code className="font-mono">/public</code>
                            <br />
                            <span className="text-xs mt-1 block">Run: <code className="text-slate-500 font-mono">k6 run --out json=public/results.json script.js</code></span>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {files?.map((f) => (
                                <button
                                    key={f.name}
                                    onClick={() => {
                                        setSelectedFile(f.name);
                                        loadFile(f.name);
                                    }}
                                    className={`
                    w-full flex items-center justify-between px-4 py-3 rounded-xl border
                    text-left transition-all duration-150
                    ${selectedFile === f.name
                                            ? "border-white/20 bg-white/5"
                                            : "border-white/5 bg-white/2 hover:border-white/10 hover:bg-white/5"
                                        }
                  `}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-slate-500">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                <polyline points="14 2 14 8 20 8" />
                                            </svg>
                                        </div>
                                        <div>
                                            <div className="text-sm text-slate-300 font-mono">{f.name}</div>
                                            <div className="text-xs text-slate-600">{f.sizeMB} MB · {new Date(f.modified).toLocaleDateString("fr-FR")}</div>
                                        </div>
                                    </div>
                                    <div className="text-xs text-slate-600 font-mono">{f.sizeMB} MB</div>
                                </button>
                            ))}
                        </div>
                    )}

                    {error && (
                        <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                            {error}
                        </div>
                    )}
                </div>

                {/* Hint */}
                <p className="text-xs text-slate-700 font-mono text-center">
                    k6 run --out json=public/results.json script.js
                </p>
            </div>
        );
    }

    if (status === "loading") {
        return <LoadingScreen message={`Parsing ${selectedFile}…`} fileSizeMB={selectedFileMB} />;
    }

    if (status === "done" && data) {
        return <K6Dashboard data={data} filename={selectedFile} setStatus={setStatus} setData={setData} />
    }

    return null;
}