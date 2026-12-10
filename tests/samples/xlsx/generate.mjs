// 生成 US-007 验收样例：多 sheet、中文、公式、合并单元格、基本样式
// 运行：node tests/samples/xlsx/generate.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import ExcelJS from "exceljs";
import JSZip from "jszip";

const dir = path.dirname(fileURLToPath(import.meta.url));

const wb = new ExcelJS.Workbook();
wb.creator = "editor US-007";
wb.created = new Date("2026-12-10T00:00:00Z");

const headerFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E1F2" } };
const titleFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
const headerFont = { bold: true };
const center = { horizontal: "center", vertical: "middle" };

// Sheet 1：销售数据
const sales = wb.addWorksheet("销售数据");
sales.getColumn(1).width = 14;
sales.getColumn(2).width = 10;
sales.getColumn(3).width = 10;
sales.getColumn(4).width = 14;

sales.mergeCells("A1:D1");
sales.getCell("A1").value = "2026 年销售数据";
sales.getCell("A1").font = { bold: true, size: 14 };
sales.getCell("A1").fill = titleFill;
sales.getCell("A1").alignment = center;
sales.getRow(1).height = 26;

const headers = ["名称", "数量", "单价", "金额"];
headers.forEach((text, index) => {
  const cell = sales.getCell(2, index + 1);
  cell.value = text;
  cell.font = headerFont;
  cell.fill = headerFill;
  cell.alignment = center;
});

const rows = [
  ["苹果", 10, 5],
  ["香蕉", 20, 4],
  ["橙子", 30, 3],
];
rows.forEach(([name, qty, price], index) => {
  const row = index + 3;
  sales.getCell(`A${row}`).value = name;
  sales.getCell(`B${row}`).value = qty;
  sales.getCell(`C${row}`).value = price;
  sales.getCell(`D${row}`).value = { formula: `B${row}*C${row}` };
  sales.getCell(`C${row}`).numFmt = "0.00";
  sales.getCell(`D${row}`).numFmt = "0.00";
});

sales.getCell("A6").value = "合计";
sales.getCell("A6").font = headerFont;
sales.getCell("D6").value = { formula: "SUM(D3:D5)" };
sales.getCell("D6").numFmt = "0.00";
sales.getCell("D6").font = headerFont;

sales.getCell("A7").value = "平均单价";
sales.getCell("C7").value = { formula: "AVERAGE(C3:C5)" };
sales.getCell("C7").numFmt = "0.00";

sales.getCell("A8").value = "是否达标";
sales.getCell("D8").value = { formula: 'IF(D6>100,"达标","未达标")' };

// Sheet 2：统计（跨 sheet 引用）
const stats = wb.addWorksheet("统计");
stats.getColumn(1).width = 16;
stats.getColumn(2).width = 14;
const statHeaders = ["指标", "值"];
statHeaders.forEach((text, index) => {
  const cell = stats.getCell(1, index + 1);
  cell.value = text;
  cell.font = headerFont;
  cell.fill = headerFill;
  cell.alignment = center;
});
stats.getCell("A2").value = "销售总额";
stats.getCell("B2").value = { formula: "SUM(销售数据!D3:D5)" };
stats.getCell("A3").value = "平均单价";
stats.getCell("B3").value = { formula: "AVERAGE(销售数据!C3:C5)" };
stats.getCell("A4").value = "是否达标";
stats.getCell("B4").value = { formula: 'IF(B2>100,"达标","未达标")' };
stats.getCell("B2").numFmt = "0.00";
stats.getCell("B3").numFmt = "0.00";

// Sheet 3：中文说明 + 合并单元格
const notes = wb.addWorksheet("说明");
notes.getColumn(1).width = 20;
notes.getColumn(2).width = 20;
notes.getColumn(3).width = 20;
notes.mergeCells("A1:C1");
notes.getCell("A1").value = "中文说明：用于验证合并单元格、中文与基础样式。";
notes.getCell("A1").alignment = { horizontal: "left", vertical: "middle", wrapText: true };
notes.getRow(1).height = 32;
notes.getCell("A3").value = "提示";
notes.getCell("A3").font = { bold: true, color: { argb: "FFC00000" } };
notes.getCell("B3").value = "公式由 Univer 计算";
notes.getCell("B3").font = { italic: true };

const buffer = Buffer.from(await wb.xlsx.writeBuffer());
fs.writeFileSync(path.join(dir, "sample.xlsx"), buffer);

// 合成高级特性检测样例：在合法 xlsx 上追加图表/透视表部件路径。
// 仅用于验证 detectUnsupportedFeatures，不是完整可渲染的图表/透视表文件。
const advancedZip = await JSZip.loadAsync(buffer);
advancedZip.file("xl/charts/chart1.xml", "<chartSpace/>");
advancedZip.file("xl/pivotTables/pivotTable1.xml", "<pivotTableDefinition/>");
advancedZip.file("xl/pivotCache/pivotCacheDefinition1.xml", "<pivotCacheDefinition/>");
fs.writeFileSync(
  path.join(dir, "advanced.xlsx"),
  await advancedZip.generateAsync({ type: "nodebuffer" }),
);

// 截断 ZIP 中央目录，制造可复现的损坏 xlsx。
fs.writeFileSync(path.join(dir, "corrupted.xlsx"), buffer.subarray(0, 512));

// 合成 OLE2 头，仅用于验证旧版 .xls 格式门。
const legacy = Buffer.alloc(512);
Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(legacy);
fs.writeFileSync(path.join(dir, "legacy.xls"), legacy);

console.log("generated:", fs.readdirSync(dir).join(", "));
