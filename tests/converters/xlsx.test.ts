import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { createEmptyWorkbook, exportXlsx, importXlsx } from "../../src/converters/xlsx";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/xlsx/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe("xlsx 转换层", () => {
  it("读取多 sheet、中文、公式、合并单元格与样式", async () => {
    const { snapshot } = await importXlsx(sample("sample.xlsx"));

    expect(snapshot.sheetOrder).toHaveLength(3);
    expect(snapshot.sheetOrder.map((id) => snapshot.sheets[id]?.name)).toEqual([
      "销售数据",
      "统计",
      "说明",
    ]);

    const sales = snapshot.sheets["sheet-0"];
    expect(sales?.mergeData).toContainEqual({
      startRow: 0,
      endRow: 0,
      startColumn: 0,
      endColumn: 3,
    });
    expect(sales?.cellData?.[0]?.[0]?.v).toBe("2026 年销售数据");
    expect(sales?.cellData?.[0]?.[0]?.s).toMatchObject({ bl: 1 });

    const header = sales?.cellData?.[1]?.[0];
    expect(header?.v).toBe("名称");
    expect(header?.s).toMatchObject({ bl: 1, bg: { rgb: "#D9E1F2" } });

    expect(sales?.cellData?.[2]?.[3]?.f).toBe("=B3*C3");
    expect(sales?.cellData?.[5]?.[3]?.f).toBe("=SUM(D3:D5)");
    expect(sales?.cellData?.[6]?.[2]?.f).toBe("=AVERAGE(C3:C5)");
    expect(sales?.cellData?.[7]?.[3]?.f).toBe('=IF(D6>100,"达标","未达标")');

    const stats = snapshot.sheets["sheet-1"];
    expect(stats?.cellData?.[1]?.[1]?.f).toBe("=SUM(销售数据!D3:D5)");
    expect(stats?.cellData?.[2]?.[1]?.f).toBe("=AVERAGE(销售数据!C3:C5)");
  });

  it("检测图表/透视表并保留其余内容", async () => {
    const { snapshot, warnings } = await importXlsx(sample("advanced.xlsx"));
    expect(warnings.join(" ")).toContain("图表");
    expect(warnings.join(" ")).toContain("透视表");
    expect(snapshot.sheetOrder).toHaveLength(3);
  });

  it("Univer 快照导出后可被 ExcelJS 再读", async () => {
    const { snapshot } = await importXlsx(sample("sample.xlsx"));
    const bytes = await exportXlsx(snapshot);
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);

    const again = await importXlsx(toArrayBuffer(bytes));
    const sales = again.snapshot.sheets["sheet-0"];
    expect(sales?.cellData?.[0]?.[0]?.v).toBe("2026 年销售数据");
    expect(sales?.cellData?.[0]?.[0]?.s).toMatchObject({ bl: 1 });
    expect(sales?.cellData?.[1]?.[0]?.s).toMatchObject({ bl: 1, bg: { rgb: "#D9E1F2" } });
    expect(sales?.cellData?.[2]?.[3]?.s).toMatchObject({ n: { pattern: "0.00" } });
    expect(sales?.cellData?.[5]?.[3]?.f).toBe("=SUM(D3:D5)");
    expect(sales?.mergeData).toContainEqual({
      startRow: 0,
      endRow: 0,
      startColumn: 0,
      endColumn: 3,
    });
  });

  it("空白工作簿可导出并再读", async () => {
    const blank = createEmptyWorkbook("未命名.xlsx");
    expect(blank.sheetOrder).toEqual(["sheet-0"]);

    const bytes = await exportXlsx(blank);
    const again = await importXlsx(toArrayBuffer(bytes));
    expect(again.snapshot.sheetOrder).toHaveLength(1);
    expect(again.snapshot.sheets[again.snapshot.sheetOrder[0]]?.name).toBe("Sheet1");
  });

  it("损坏 xlsx 抛 invalid", async () => {
    await expect(importXlsx(sample("corrupted.xlsx"))).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("旧版 .xls 抛 legacy-xls 并提示另存为 xlsx", async () => {
    const error = await importXlsx(sample("legacy.xls")).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "legacy-xls" });
    expect((error as Error).message).toContain("另存为 .xlsx");
  });

  it("空文件与随机字节抛错", async () => {
    await expect(importXlsx(new ArrayBuffer(0))).rejects.toMatchObject({ code: "empty" });
    await expect(importXlsx(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toMatchObject({
      code: "invalid",
    });
  });
});
