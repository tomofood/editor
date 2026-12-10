// 生成 US-005 验收样例：sample.docx / corrupted.docx / legacy.doc
// 运行：node tests/samples/docx/generate.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

const dir = path.dirname(fileURLToPath(import.meta.url));

// 1x1 PNG，缩放到 64x64 显示；用于验证 mammoth 图片转 data URI。
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
fs.writeFileSync(path.join(dir, "logo.png"), png);

const cell = (text) => new TableCell({ children: [new Paragraph(text)] });

const doc = new Document({
  numbering: {
    config: [
      {
        reference: "us005-numbering",
        levels: [
          {
            level: 0,
            format: LevelFormat.DECIMAL,
            text: "%1.",
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720, hanging: 360 } } },
          },
        ],
      },
    ],
  },
  sections: [
    {
      children: [
        new Paragraph({ text: "US-005 docx 样例", heading: HeadingLevel.HEADING_1 }),
        new Paragraph({
          children: [
            new TextRun("中文段落：用于验证 mammoth 解析中文、标题、列表、表格与内嵌图片。"),
          ],
        }),
        new Paragraph({ text: "列表与表格", heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ text: "三级标题", heading: HeadingLevel.HEADING_3 }),
        new Paragraph({ text: "无序项一", bullet: { level: 0 } }),
        new Paragraph({ text: "无序项二", bullet: { level: 0 } }),
        new Paragraph({
          text: "有序项一",
          numbering: { reference: "us005-numbering", level: 0 },
        }),
        new Paragraph({
          text: "有序项二",
          numbering: { reference: "us005-numbering", level: 0 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ children: [cell("名称"), cell("数量"), cell("说明")] }),
            new TableRow({ children: [cell("苹果"), cell("3"), cell("红色")] }),
            new TableRow({ children: [cell("香蕉"), cell("5"), cell("黄色")] }),
          ],
        }),
        new Paragraph({
          children: [
            new ImageRun({
              type: "png",
              data: png,
              transformation: { width: 64, height: 64 },
            }),
          ],
        }),
        new Paragraph({ text: "结尾段落：图片应完整显示。" }),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(path.join(dir, "sample.docx"), buffer);

// US-006 内存基线：确定性生成约 0.83 MB 的大文档，浏览/编辑都测这一份。
function xorshift32(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x;
  };
}

const random = xorshift32(0x9e3779b9);
function randomHex(bytes) {
  let output = "";
  for (let i = 0; i < bytes; i += 1) {
    output += (random() & 0xff).toString(16).padStart(2, "0");
  }
  return output;
}

const largeParagraphs = [];
for (let i = 0; i < 6000; i += 1) {
  largeParagraphs.push(
    new Paragraph({ children: [new TextRun(`${i}:${randomHex(120)}`)] }),
  );
}
const largeDoc = new Document({ sections: [{ children: largeParagraphs }] });
fs.writeFileSync(
  path.join(dir, "large-0.83mb.docx"),
  await Packer.toBuffer(largeDoc),
);

// 保留 PK 头，截断 ZIP 中央目录，制造可复现的损坏 docx。
fs.writeFileSync(path.join(dir, "corrupted.docx"), buffer.subarray(0, 512));

// 合成 OLE2 头，仅用于验证“旧版 .doc”格式门，不是完整 Word 97 文件。
const legacy = Buffer.alloc(512);
Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(legacy);
fs.writeFileSync(path.join(dir, "legacy.doc"), legacy);

console.log("generated:", fs.readdirSync(dir).join(", "));
