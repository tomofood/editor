import type { FileFilter } from "./adapter";

export const TXT_FILTER: FileFilter[] = [{ name: "文本文件", extensions: ["txt"] }];

export const MARKDOWN_FILTER: FileFilter[] = [{ name: "Markdown", extensions: ["md", "markdown"] }];

// 打开时同时允许选择 .doc，便于给出“另存为 .docx”的明确提示。
export const DOCX_FILTER: FileFilter[] = [{ name: "Word 文档", extensions: ["docx", "doc"] }];

// 新建只允许 .docx，避免把 docx 二进制写成 .doc。
export const DOCX_CREATE_FILTER: FileFilter[] = [{ name: "Word 文档", extensions: ["docx"] }];

// 打开时同时允许 .xls，便于给出“另存为 .xlsx”的明确提示。
export const XLSX_FILTER: FileFilter[] = [{ name: "Excel 工作簿", extensions: ["xlsx", "xls"] }];

// 新建只允许 .xlsx，避免把 xlsx 二进制写成 .xls。
export const XLSX_CREATE_FILTER: FileFilter[] = [{ name: "Excel 工作簿", extensions: ["xlsx"] }];

// PDF 仅浏览，不提供新建。
export const PDF_FILTER: FileFilter[] = [{ name: "PDF 文档", extensions: ["pdf"] }];

// 打开时同时允许 .ppt，便于给出“另存为 .pptx”的明确提示；新建在 US-012 另设过滤器。
export const PPTX_FILTER: FileFilter[] = [
  { name: "PowerPoint 演示文稿", extensions: ["pptx", "ppt"] },
];

/** 首页统一“打开”：一次列出全部支持格式，按扩展名路由。 */
export const ALL_OPEN_FILTERS: FileFilter[] = [
  {
    name: "所有支持的文档",
    extensions: ["txt", "md", "markdown", "docx", "doc", "xlsx", "xls", "pptx", "ppt", "pdf"],
  },
  ...TXT_FILTER,
  ...MARKDOWN_FILTER,
  ...DOCX_FILTER,
  ...XLSX_FILTER,
  ...PPTX_FILTER,
  ...PDF_FILTER,
];
