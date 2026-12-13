import { describe, expect, it } from "vitest";

import {
  ALL_OPEN_FILTERS,
  DOCX_CREATE_FILTER,
  DOCX_FILTER,
  MARKDOWN_FILTER,
  PDF_FILTER,
  PPTX_FILTER,
  TXT_FILTER,
  XLSX_CREATE_FILTER,
  XLSX_FILTER,
} from "../../src/file/filters";

describe("文件对话框过滤", () => {
  it("txt 只允许 .txt", () => {
    expect(TXT_FILTER).toEqual([{ name: "文本文件", extensions: ["txt"] }]);
  });

  it("Markdown 允许 .md 与 .markdown", () => {
    expect(MARKDOWN_FILTER).toEqual([{ name: "Markdown", extensions: ["md", "markdown"] }]);
  });

  it("打开 docx 同时允许 .doc，新建只允许 .docx", () => {
    expect(DOCX_FILTER).toEqual([{ name: "Word 文档", extensions: ["docx", "doc"] }]);
    expect(DOCX_CREATE_FILTER).toEqual([{ name: "Word 文档", extensions: ["docx"] }]);
  });

  it("打开 xlsx 同时允许 .xls，新建只允许 .xlsx", () => {
    expect(XLSX_FILTER).toEqual([{ name: "Excel 工作簿", extensions: ["xlsx", "xls"] }]);
    expect(XLSX_CREATE_FILTER).toEqual([{ name: "Excel 工作簿", extensions: ["xlsx"] }]);
  });

  it("PDF 只允许 .pdf", () => {
    expect(PDF_FILTER).toEqual([{ name: "PDF 文档", extensions: ["pdf"] }]);
  });

  it("打开 pptx 同时允许 .ppt", () => {
    expect(PPTX_FILTER).toEqual([{ name: "PowerPoint 演示文稿", extensions: ["pptx", "ppt"] }]);
  });

  it("统一打开包含全部支持格式", () => {
    expect(ALL_OPEN_FILTERS[0]).toEqual({
      name: "所有支持的文档",
      extensions: ["txt", "md", "markdown", "docx", "doc", "xlsx", "xls", "pptx", "ppt", "pdf"],
    });
  });
});
