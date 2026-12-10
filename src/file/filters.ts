import type { FileFilter } from "./adapter";

export const TXT_FILTER: FileFilter[] = [{ name: "文本文件", extensions: ["txt"] }];

export const MARKDOWN_FILTER: FileFilter[] = [{ name: "Markdown", extensions: ["md", "markdown"] }];
