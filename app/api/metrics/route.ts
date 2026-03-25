import { NextRequest, NextResponse } from "next/server";
import { parseK6Stream } from "@/lib/parseK6Stream";
import path from "path";
import fs from "fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Increase timeout for large files
export const maxDuration = 300;

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const filename = searchParams.get("file") || "results.json";

    // Security: only allow alphanumeric + dash/underscore + .json
    if (!/^[\w\-]+\.json$/.test(filename)) {
        return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), "public", filename);

    if (!fs.existsSync(filePath)) {
        return NextResponse.json(
            { error: `File not found: ${filename}. Place your k6 JSON output in the /public folder.` },
            { status: 404 }
        );
    }

    try {
        const fileStream = fs.createReadStream(filePath);
        const fileSize = fs.statSync(filePath).size;

        // Convert Node.js ReadableStream to Web ReadableStream
        const webStream = new ReadableStream<Uint8Array>({
            start(controller) {
                fileStream.on("data", (chunk) => {
                    controller.enqueue(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                });
                fileStream.on("end", () => controller.close());
                fileStream.on("error", (err) => controller.error(err));
            },
        });

        let lastReported = 0;
        const parsed = await parseK6Stream(webStream, (bytesRead) => {
            // Could stream progress via SSE in future
            if (bytesRead - lastReported > 5_000_000) {
                lastReported = bytesRead;
                console.log(`Parsed ${(bytesRead / 1_000_000).toFixed(1)} MB / ${(fileSize / 1_000_000).toFixed(1)} MB`);
            }
        });

        return NextResponse.json({ data: parsed, fileSize }, { status: 200 });
    } catch (err) {
        console.error("Error parsing k6 file:", err);
        return NextResponse.json(
            { error: "Failed to parse k6 results file", detail: String(err) },
            { status: 500 }
        );
    }
}