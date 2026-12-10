import { describe, expect, it } from "vitest";

import { MARKDOWN_FILTER, TXT_FILTER } from "../../src/file/filters";

describe("文件对话框过滤", () => {
  it("txt 只允许 .txt", () => {
    expect(TXT_FILTER).toEqual([{ name: "文本文件", extensions: ["txt"] }]);
  });

  it("Markdown 允许 .md 与 .markdown", () => {
    expect(MARKDOWN_FILTER).toEqual([{ name: "Markdown", extensions: ["md", "markdown"] }]);
  });
});
