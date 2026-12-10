import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { importDocx } from "../../src/converters/docx";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/docx/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

describe("docx 转换层", () => {
  it("解析中文、标题、列表、表格与内嵌图片", async () => {
    const { html, warnings } = await importDocx(sample("sample.docx"));

    expect(html).toContain("<h1>US-005 docx 样例</h1>");
    expect(html).toContain("<h2>列表与表格</h2>");
    expect(html).toContain("<h3>三级标题</h3>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<ol>");
    expect(html).toContain("<table>");
    expect(html).toContain("苹果");
    expect(html).toContain("香蕉");
    expect(html).toMatch(/<img src="data:image\/png;base64,/);
    expect(Array.isArray(warnings)).toBe(true);
  });

  it("损坏 docx 抛 invalid", async () => {
    await expect(importDocx(sample("corrupted.docx"))).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("旧版 .doc 抛 legacy-doc 并提示另存为 docx", async () => {
    const error = await importDocx(sample("legacy.doc")).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "legacy-doc" });
    expect((error as Error).message).toContain("另存为 .docx");
  });

  it("随机字节抛 invalid", async () => {
    const bytes = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    await expect(importDocx(bytes.buffer)).rejects.toMatchObject({ code: "invalid" });
  });

  it("空文件抛 empty", async () => {
    await expect(importDocx(new ArrayBuffer(0))).rejects.toMatchObject({ code: "empty" });
  });
});
