import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET() {
    const publicDir = path.join(process.cwd(), "public");
    try {
        const files = fs.readdirSync(publicDir)
            .filter((f) => f.endsWith(".json"))
            .map((f) => {
                const stat = fs.statSync(path.join(publicDir, f));
                return {
                    name: f,
                    size: stat.size,
                    sizeMB: (stat.size / 1_000_000).toFixed(1),
                    modified: stat.mtime.toISOString(),
                };
            })
            .sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

        return NextResponse.json({ files });
    } catch {
        return NextResponse.json({ files: [] });
    }
}