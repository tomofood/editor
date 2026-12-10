import crypto from "node:crypto";
import mammoth from "mammoth";
import { Document, Packer, Paragraph, TextRun } from "docx";

const paragraphs = [];
for (let i = 0; i < 6000; i += 1) {
  paragraphs.push(new Paragraph({ children: [new TextRun(crypto.randomBytes(120).toString("hex"))] }));
}
const buffer = await Packer.toBuffer(new Document({ sections: [{ children: paragraphs }] }));
const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

const before = process.memoryUsage();
const started = performance.now();
const result = await mammoth.convertToHtml({ arrayBuffer, buffer: arrayBuffer });
const elapsed = performance.now() - started;
const after = process.memoryUsage();

console.log(JSON.stringify({
  docxMB: Math.round(buffer.length / 1048576 * 100) / 100,
  htmlKB: Math.round(result.value.length / 1024),
  ms: Math.round(elapsed),
  heapBeforeMB: Math.round(before.heapUsed / 1048576 * 10) / 10,
  heapAfterMB: Math.round(after.heapUsed / 1048576 * 10) / 10,
  heapDeltaMB: Math.round((after.heapUsed - before.heapUsed) / 1048576 * 10) / 10,
  rssBeforeMB: Math.round(before.rss / 1048576 * 10) / 10,
  rssAfterMB: Math.round(after.rss / 1048576 * 10) / 10,
  rssDeltaMB: Math.round((after.rss - before.rss) / 1048576 * 10) / 10,
}));

// 保持进程存活，便于外部读取 PeakWorkingSet64。
await new Promise((resolve) => setTimeout(resolve, 8000));
