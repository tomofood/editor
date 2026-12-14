import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { tiptapExtensions } from "../../src/converters/tiptapExtensions";
import { findRanges } from "../../src/editors/docxFind";

const schema = getSchema(tiptapExtensions);

function docOf(text: string) {
  return schema.nodeFromJSON({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

describe("docx 页内查找", () => {
  it("忽略大小写返回全部命中区间", () => {
    expect(findRanges(docOf("Hello hello world"), "hello")).toEqual([
      { from: 1, to: 6 },
      { from: 7, to: 12 },
    ]);
  });

  it("支持中文与空查询", () => {
    expect(findRanges(docOf("文档查找文档"), "文档")).toEqual([
      { from: 1, to: 3 },
      { from: 5, to: 7 },
    ]);
    expect(findRanges(docOf("文档"), "   ")).toEqual([]);
  });

  it("无命中返回空数组", () => {
    expect(findRanges(docOf("abc"), "zzz")).toEqual([]);
  });
});
