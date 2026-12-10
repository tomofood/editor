import mammoth from "mammoth";
import { Document, Packer, Paragraph, TextRun } from "docx";

const paragraphs = [];
for (let i = 0; i < 4000; i += 1) {
  paragraphs.push(new Paragraph({ children: [new TextRun(`第 ${i} 段：中文内容，用于内存测量。`.repeat(3))] }));
}
const buffer = await Packer.toBuffer(new Document({ sections: [{ children: paragraphs }] }));
const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

const before = process.memoryUsage();
const samples = [];
const timer = setInterval(() => {
  samples.push(process.memoryUsage().heapUsed);
}, 5);
const started = performance.now();
const result = await mammoth.convertToHtml({ arrayBuffer, buffer: arrayBuffer });
const elapsed = performance.now() - started;
clearInterval(timer);
const after = process.memoryUsage();
const peak = samples.reduce((m, x) => Math.max(m, x), before.heapUsed);
console.log(JSON.stringify({
  docxMB: Math.round(buffer.length / 1048576 * 100) / 100,
  htmlKB: Math.round(result.value.length / 1024),
  ms: Math.round(elapsed),
  heapBeforeMB: Math.round(before.heapUsed / 1048576 * 10) / 10,
  heapAfterMB: Math.round(after.heapUsed / 1048576 * 10) / 10,
  heapPeakMB: Math.round(peak / 1048576 * 10) / 10,
  deltaPeakMB: Math.round((peak - before.heapUsed) / 1048576 * 10) / 10,
  rssDeltaMB: Math.round((after.rss - before.rss) / 1048576 * 10) / 10,
  samples: samples.length,
}));
