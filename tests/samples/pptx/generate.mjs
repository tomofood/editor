// 生成 US-011 验收样例：4 页 pptx（含表格与图片），以及损坏/旧 .ppt
// 运行：node tests/samples/pptx/generate.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

import PptxGenJS from "pptxgenjs";

const dir = path.dirname(fileURLToPath(import.meta.url));

// --- 最小 PNG 编码器：160x100 彩色块，避免提交 1x1 占位图 ---
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function makePng(width, height) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = y * stride + 1 + x * 4;
      const band = Math.floor(x / 20) % 4;
      const colors = [
        [220, 80, 80],
        [240, 200, 80],
        [90, 180, 120],
        [90, 140, 220],
      ][band];
      raw[offset] = colors[0];
      raw[offset + 1] = colors[1];
      raw[offset + 2] = colors[2];
      raw[offset + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const png = makePng(160, 100);
fs.writeFileSync(path.join(dir, "figure.png"), png);
const pngData = `image/png;base64,${png.toString("base64")}`;

const pptx = new PptxGenJS();
pptx.layout = "LAYOUT_16x9";
pptx.author = "editor US-011";
pptx.title = "US-011 演示文稿";

const cover = pptx.addSlide();
cover.addText("US-011 演示文稿", {
  x: 0.6, y: 1.3, w: 8.8, h: 1.0,
  fontSize: 34, bold: true, align: "center", color: "1F2328",
});
cover.addText("pptx 简化浏览验收样例", {
  x: 0.6, y: 2.4, w: 8.8, h: 0.6,
  fontSize: 18, align: "center", color: "57606A",
});

const bullets = pptx.addSlide();
bullets.addText("要点", {
  x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 26, bold: true,
});
bullets.addText(
  [
    { text: "按页显示文字与图片", options: { bullet: true } },
    { text: "不保证原始版式与字体", options: { bullet: true } },
    { text: "Mixed text 12345 与中文混排", options: { bullet: true } },
  ],
  { x: 0.8, y: 1.4, w: 8.4, h: 3.4, fontSize: 20, color: "24292F" },
);

const table = pptx.addSlide();
table.addText("表格页", {
  x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 26, bold: true,
});
table.addTable(
  [
    [{ text: "名称" }, { text: "数量" }, { text: "单价" }],
    [{ text: "苹果" }, { text: "10" }, { text: "5" }],
    [{ text: "香蕉" }, { text: "20" }, { text: "4" }],
  ],
  {
    x: 0.6, y: 1.4, w: 8.6,
    fontSize: 16, border: { pt: 1, color: "999999" },
    fill: { color: "F6F8FA" },
  },
);

const imageSlide = pptx.addSlide();
imageSlide.addText("图片页", {
  x: 0.5, y: 0.3, w: 9, h: 0.7, fontSize: 26, bold: true,
});
imageSlide.addImage({ data: pngData, x: 1.0, y: 1.2, w: 3.6, h: 2.25 });
imageSlide.addText("上图由脚本生成，用于验证图片提取与页内关联。", {
  x: 5.0, y: 1.4, w: 4.4, h: 1.8, fontSize: 16, color: "24292F",
});

const buffer = Buffer.from(await pptx.write({ outputType: "nodebuffer" }));
fs.writeFileSync(path.join(dir, "sample.pptx"), buffer);

// 损坏：保留 PK 头，截断 40%，破坏中央目录。
fs.writeFileSync(path.join(dir, "corrupted.pptx"), buffer.subarray(0, Math.floor(buffer.length * 0.4)));

// 旧版 .ppt / 加密 Office：OLE2 魔数 + 零填充，仅供格式门使用。
const legacy = Buffer.alloc(512);
Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(legacy);
fs.writeFileSync(path.join(dir, "legacy.ppt"), legacy);

console.log("generated:", fs.readdirSync(dir).join(", "));
