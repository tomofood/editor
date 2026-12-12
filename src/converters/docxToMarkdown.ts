/** docx → Markdown 转换层：HTML（mammoth/Tiptap）→ Markdown + 图片资源；纯函数，不碰 DOM / 文件系统。 */

import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

export interface MarkdownAsset {
  /** 相对 md 所在目录的路径，例如 `报告_files/image-1.png`。 */
  path: string;
  fileName: string;
  data: Uint8Array;
}

export interface DocxToMarkdownResult {
  markdown: string;
  assets: MarkdownAsset[];
  warnings: string[];
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/svg+xml": "svg",
  "image/tiff": "tiff",
  "image/x-emf": "emf",
  "image/x-wmf": "wmf",
};

function decodeBase64(value: string): Uint8Array | null {
  try {
    const binary = globalThis.atob(value.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** mammoth 的表格首行是 td；GFM 只转换带表头的表格，这里把首行提升为 th。 */
function promoteTableHeader(html: string): string {
  return html.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => {
    let firstRow = true;
    return table.replace(/<tr\b[\s\S]*?<\/tr>/gi, (row) => {
      if (!firstRow) return row;
      firstRow = false;
      if (/<th\b/i.test(row)) return row;
      return row.replace(/<td\b/gi, "<th").replace(/<\/td>/gi, "</th>");
    });
  });
}

/** 单元格内的 <p> 会产生换行，破坏 GFM 表格；单元格内改为纯文本。 */
function flattenTableCells(html: string): string {
  return html.replace(/<table\b[\s\S]*?<\/table>/gi, (table) =>
    table.replace(/<\/?(?:p|div)\b[^>]*>/gi, ""),
  );
}

/** 文件夹名去掉路径分隔符等不安全字符，保留中文与空格。 */
export function toAssetFolderName(baseName: string): string {
  const cleaned = baseName.replace(/[\\/:*?"<>|]/g, "_").trim();
  return `${cleaned || "document"}_files`;
}

/**
 * @param html mammoth 或 Tiptap 产出的 HTML
 * @param folderName 相对 md 的图片目录名，例如 `报告_files`
 */
export function convertHtmlToMarkdown(html: string, folderName: string): DocxToMarkdownResult {
  const assets: MarkdownAsset[] = [];
  const warnings: string[] = [];
  let imageIndex = 0;

  const withRelativeImages = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /\bsrc="([^"]*)"/i.exec(tag)?.[1] ?? "";
    const dataUri = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(src);
    if (!dataUri) {
      if (src && !src.startsWith("data:")) {
        warnings.push(`未导出图片（非内嵌数据），保留原地址：${src}`);
      }
      return tag;
    }

    const bytes = decodeBase64(dataUri[2]);
    if (!bytes) {
      warnings.push("图片数据无法解码，已跳过。");
      return tag;
    }

    imageIndex += 1;
    const extension = IMAGE_EXTENSIONS[dataUri[1].toLowerCase()] ?? "png";
    const fileName = `image-${imageIndex}.${extension}`;
    assets.push({ path: `${folderName}/${fileName}`, fileName, data: bytes });
    const relative = `./${folderName}/${fileName}`;
    return tag.replace(/\bsrc="[^"]*"/i, `src="${relative}"`);
  });

  const turndown = new TurndownService({
    headingStyle: "atx",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "*",
  });
  turndown.use(gfm);

  let markdown = turndown.turndown(flattenTableCells(promoteTableHeader(withRelativeImages)));
  markdown = markdown.replace(/\n{3,}/g, "\n\n").trim();
  if (markdown) markdown += "\n";

  return { markdown, assets, warnings };
}
