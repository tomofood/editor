import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { convertHtmlToMarkdown, toAssetFolderName } from "../../src/converters/docxToMarkdown";
import { importDocx } from "../../src/converters/docx";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/docx/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

describe("docx → Markdown", () => {
  it("标题/列表/表格/图片转为 Markdown 与相对路径资源", async () => {
    const { html } = await importDocx(sample("sample.docx"));
    const result = convertHtmlToMarkdown(html, "sample_files");

    expect(result.markdown).toContain("# US-005 docx 样例");
    expect(result.markdown).toContain("## 列表与表格");
    expect(result.markdown).toContain("### 三级标题");
    expect(result.markdown).toMatch(/^- +无序项一/m);
    expect(result.markdown).toMatch(/^1\. +有序项一/m);
    expect(result.markdown).toContain("| 名称 | 数量 | 说明 |");
    expect(result.markdown).toContain("| --- | --- | --- |");
    expect(result.markdown).toContain("./sample_files/image-1.png");

    expect(result.assets).toHaveLength(1);
    expect(result.assets[0].path).toBe("sample_files/image-1.png");
    const logo = readFileSync(fileURLToPath(new URL("../samples/docx/logo.png", import.meta.url)));
    expect(Buffer.from(result.assets[0].data).equals(logo)).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("保留远程图片并给出 warning", () => {
    const html = '<p>文字</p><img src="https://example.com/a.png" alt="远程">';
    const result = convertHtmlToMarkdown(html, "doc_files");
    expect(result.markdown).toContain("https://example.com/a.png");
    expect(result.assets).toHaveLength(0);
    expect(result.warnings[0]).toContain("未导出图片");
  });

  it("文件夹名过滤非法字符", () => {
    expect(toAssetFolderName("季度/报告")).toBe("季度_报告_files");
    expect(toAssetFolderName("  ")).toBe("document_files");
  });
});
