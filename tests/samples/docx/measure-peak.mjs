import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import mammoth from "mammoth";

const dir = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(dir, "large-0.83mb.docx");
const buffer = fs.readFileSync(file);
const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

const before = process.memoryUsage();
const started = performance.now();
const result = await mammoth.convertToHtml({ arrayBuffer, buffer });
const elapsed = performance.now() - started;
const after = process.memoryUsage();

console.log(
  JSON.stringify({
    file: path.basename(file),
    fileMB: Math.round((buffer.length / 1048576) * 100) / 100,
    htmlKB: Math.round(result.value.length / 1024),
    ms: Math.round(elapsed),
    heapBeforeMB: Math.round((before.heapUsed / 1048576) * 10) / 10,
    heapAfterMB: Math.round((after.heapUsed / 1048576) * 10) / 10,
    heapDeltaMB: Math.round(((after.heapUsed - before.heapUsed) / 1048576) * 10) / 10,
    rssBeforeMB: Math.round((before.rss / 1048576) * 10) / 10,
    rssAfterMB: Math.round((after.rss / 1048576) * 10) / 10,
    rssDeltaMB: Math.round(((after.rss - before.rss) / 1048576) * 10) / 10,
  }),
);

// 保持进程存活，便于外部读取 PeakWorkingSet64。
await new Promise((resolve) => setTimeout(resolve, 8000));
