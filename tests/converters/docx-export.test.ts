import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { docxHtmlToJson, exportDocx, importDocx } from "../../src/converters/docx";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/docx/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function firstText(node: JSONContent): JSONContent | null {
  if (node.type === "text" && node.text) return node;
  for (const child of node.content ?? []) {
    const found = firstText(child);
    if (found) return found;
  }
  return null;
}

describe("docx 编辑往返", () => {
  it("mammoth HTML 可转成 Tiptap JSON", async () => {
    const { html } = await importDocx(sample("sample.docx"));
    const json = docxHtmlToJson(html);
    expect(json.type).toBe("doc");
    const serialized = JSON.stringify(json);
    expect(serialized).toContain('"heading"');
    expect(serialized).toContain('"table"');
    expect(serialized).toContain('"image"');
  });

  it("导出 docx 后可再次被 mammoth 解析", async () => {
    const { html } = await importDocx(sample("sample.docx"));
    const json = docxHtmlToJson(html);
    const exported = await exportDocx(json);

    expect(Array.from(exported.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const again = await importDocx(toArrayBuffer(exported));
    expect(again.html).toContain("<table>");
    expect(again.html).toMatch(/<img src="data:image\/png;base64,/);
  });

  it("远程图片导出抛 remote-image 错误码", async () => {
    const json: JSONContent = {
      type: "doc",
      content: [{ type: "image", attrs: { src: "https://example.com/a.png" } }],
    };
    const error = await exportDocx(json).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ name: "DocxExportError", code: "remote-image" });
  });

  it("改文字→导出→再解析，修改保留", async () => {
    const { html } = await importDocx(sample("sample.docx"));
    const json = docxHtmlToJson(html);
    const text = firstText(json);
    expect(text).not.toBeNull();
    text!.text = `${text!.text}（已编辑）`;

    const exported = await exportDocx(json);
    const again = await importDocx(toArrayBuffer(exported));
    expect(again.html).toContain("（已编辑）");
    expect(again.html).toContain("<table>");
  });
});
