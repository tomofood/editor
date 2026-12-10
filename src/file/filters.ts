import type { FileFilter } from "./adapter";

export const TXT_FILTER: FileFilter[] = [{ name: "文本文件", extensions: ["txt"] }];

export const MARKDOWN_FILTER: FileFilter[] = [{ name: "Markdown", extensions: ["md", "markdown"] }];

// 同时允许选择 .doc，便于在打开后给出“另存为 .docx”的明确提示。
export const DOCX_FILTER: FileFilter[] = [{ name: "Word 文档", extensions: ["docx", "doc"] }];
