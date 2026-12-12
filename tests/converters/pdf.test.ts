import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { loadPdf } from "../../src/converters/pdf";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/pdf/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

describe("pdf 加载", () => {
  it("多页中文 PDF 可加载并提取中文", async () => {
    const pdf = await loadPdf(sample("multi-page.pdf"));
    expect(pdf.pageCount).toBeGreaterThanOrEqual(3);

    const page = await pdf.document.getPage(1);
    const text = await page.getTextContent();
    expect(text.items.map((item) => ("str" in item ? item.str : "")).join("")).toContain(
      "US-009 PDF 浏览样例",
    );
    await pdf.destroy();
  });

  it("加密 PDF 抛 encrypted", async () => {
    const error = await loadPdf(sample("encrypted.pdf")).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "encrypted" });
    expect((error as Error).message).toContain("已加密");
  });

  it("损坏 PDF 抛 invalid", async () => {
    await expect(loadPdf(sample("corrupted.pdf"))).rejects.toMatchObject({ code: "invalid" });
  });

  it("空文件与缺失 PDF 头抛错", async () => {
    await expect(loadPdf(new ArrayBuffer(0))).rejects.toMatchObject({ code: "empty" });
    await expect(loadPdf(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toMatchObject({
      code: "invalid",
    });
  });
});
