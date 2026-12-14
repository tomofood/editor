/** docx 转换层：mammoth 导入 HTML / Tiptap JSON，docx.js 导出，纯函数，不碰 DOM / 文件系统。 */

import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html";
import mammoth from "mammoth";
import {
  AlignmentType,
  Document as DocxDocument,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

import { tiptapExtensions } from "./tiptapExtensions";

export type DocxErrorCode = "legacy-doc" | "invalid" | "empty";

export class DocxParseError extends Error {
  readonly code: DocxErrorCode;
  readonly cause?: unknown;

  constructor(code: DocxErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "DocxParseError";
    this.code = code;
    this.cause = cause;
  }
}

export type DocxExportErrorCode = "remote-image" | "generic";

export class DocxExportError extends Error {
  readonly code: DocxExportErrorCode;
  readonly cause?: unknown;

  constructor(message: string, code: DocxExportErrorCode = "generic", cause?: unknown) {
    super(message);
    this.name = "DocxExportError";
    this.code = code;
    this.cause = cause;
  }
}

export interface DocxImportResult {
  html: string;
  warnings: string[];
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
// OLE2 复合文档：旧版 .doc，以及加密的 Office 文件都以此开头。
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const ORDERED_LIST_REFERENCE = "us006-ordered-list";
const ORDERED_LEVELS = Array.from({ length: 9 }, (_, level) => ({
  level,
  format: LevelFormat.DECIMAL,
  text: `%${level + 1}.`,
  alignment: AlignmentType.START,
  style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
}));

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/** mammoth 会保留 hyperlink；把 javascript: 目标替换掉，避免在 WebView 中执行。 */
function sanitizeHtml(html: string): string {
  return html.replace(/href="javascript:[^"]*"/gi, 'href="#"');
}

export async function importDocx(data: ArrayBuffer): Promise<DocxImportResult> {
  const bytes = new Uint8Array(data);
  if (bytes.length === 0) {
    throw new DocxParseError("empty", "文件为空，无法解析 docx。");
  }
  if (startsWith(bytes, OLE_SIGNATURE)) {
    throw new DocxParseError(
      "legacy-doc",
      "检测到旧版 .doc 或加密的 Office 文件，当前仅支持未加密的 .docx。请用 Word/WPS 另存为 .docx 后重试。",
    );
  }
  if (!startsWith(bytes, ZIP_SIGNATURE)) {
    throw new DocxParseError("invalid", "文件不是有效的 docx（缺少 ZIP/OOXML 结构）。");
  }

  try {
    // mammoth 的 Node 构建读 buffer，浏览器构建读 arrayBuffer；
    // 两个键指向同一份 ArrayBuffer，便于 Vitest 与 WebView 共用。
    const input = { arrayBuffer: data, buffer: data } as unknown as { arrayBuffer: ArrayBuffer };
    const result = await mammoth.convertToHtml(input, {
      convertImage: mammoth.images.dataUri,
    });
    return {
      html: sanitizeHtml(result.value),
      warnings: result.messages.map((message) => message.message),
    };
  } catch (error) {
    throw new DocxParseError(
      "invalid",
      "无法解析 docx：文件可能已损坏或不是有效的 Word 文档。",
      error,
    );
  }
}

/** 把 mammoth HTML 转成 Tiptap JSON；与编辑器共用同一份扩展列表。 */
export function docxHtmlToJson(html: string): JSONContent {
  return generateJSON(html, tiptapExtensions) as JSONContent;
}

/** 字号转 docx 的半磅值：px 按 96dpi 折算 pt，pt 直接使用。 */
function parseFontSize(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^([\d.]+)\s*(px|pt)?$/i.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const pt = (match[2] ?? "px").toLowerCase() === "pt" ? amount : amount * 0.75;
  return Math.max(2, Math.round(pt * 2));
}

/** 行内字体族与字号来自 fontStyle 标记。 */
function fontRunOptions(node: JSONContent): { font?: object; size?: number } {
  const mark = node.marks?.find((item) => item.type === "fontStyle");
  const family = typeof mark?.attrs?.fontFamily === "string" ? mark.attrs.fontFamily : "";
  const size = parseFontSize(mark?.attrs?.fontSize);
  return {
    ...(family ? { font: { ascii: family, eastAsia: family, hAnsi: family } } : {}),
    ...(size ? { size } : {}),
  };
}

/** 段落对齐与行距来自 textAlign / lineHeight 属性。 */
function paragraphLayout(node: JSONContent): {
  alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
  spacing?: { line: number; lineRule: (typeof LineRuleType)[keyof typeof LineRuleType] };
} {
  const align = node.attrs?.textAlign;
  const alignment =
    align === "center"
      ? AlignmentType.CENTER
      : align === "right"
        ? AlignmentType.RIGHT
        : align === "justify"
          ? AlignmentType.JUSTIFIED
          : undefined;
  const lineHeight = Number(node.attrs?.lineHeight);
  const spacing =
    Number.isFinite(lineHeight) && lineHeight > 0
      ? { line: Math.round(240 * lineHeight), lineRule: LineRuleType.AUTO }
      : undefined;
  return {
    ...(alignment ? { alignment } : {}),
    ...(spacing ? { spacing } : {}),
  };
}

function inlineRuns(nodes: JSONContent[] | undefined, forceBold = false): TextRun[] {
  const runs: TextRun[] = [];
  for (const node of nodes ?? []) {
    if (node.type === "text") {
      const marks = new Set((node.marks ?? []).map((mark) => mark.type));
      runs.push(
        new TextRun({
          text: node.text ?? "",
          bold: forceBold || marks.has("bold"),
          italics: marks.has("italic"),
          ...(marks.has("underline") ? { underline: {} } : {}),
          ...fontRunOptions(node),
          ...(marks.has("code") ? { font: "Consolas" } : {}),
        }),
      );
    } else if (node.type === "hardBreak") {
      runs.push(new TextRun({ break: 1 }));
    } else if (node.content) {
      runs.push(...inlineRuns(node.content, forceBold));
    } else if (node.text) {
      runs.push(new TextRun({ text: node.text, bold: forceBold }));
    }
  }
  if (runs.length === 0) runs.push(new TextRun(""));
  return runs;
}

function headingLevel(level: unknown): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  if (level === 3) return HeadingLevel.HEADING_3;
  if (level === 2) return HeadingLevel.HEADING_2;
  return HeadingLevel.HEADING_1;
}

function textContent(node: JSONContent): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(textContent).join("");
}

function buildImage(node: JSONContent): ImageRun {
  const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
  const match = /^data:image\/(png|jpe?g|gif|bmp);base64,([a-z0-9+/=\s]+)$/i.exec(src);
  if (!match) {
    throw new DocxExportError("仅支持从 docx 导入的内嵌图片（data URI）保存。", "remote-image");
  }
  const type = match[1].toLowerCase().replace("jpeg", "jpg") as "png" | "jpg" | "gif" | "bmp";
  const data = Uint8Array.from(atob(match[2].replace(/\s/g, "")), (char) => char.charCodeAt(0));
  const width = Math.max(16, Math.min(Number(node.attrs?.width) || 320, 800));
  const height = Math.max(16, Math.min(Number(node.attrs?.height) || 240, 800));
  return new ImageRun({ type, data, transformation: { width, height } });
}

function buildList(
  list: JSONContent,
  kind: "bullet" | "ordered",
  level: number,
): (Paragraph | Table)[] {
  const safeLevel = Math.min(level, 8);
  const paragraphs: (Paragraph | Table)[] = [];
  for (const item of list.content ?? []) {
    for (const child of item.content ?? []) {
      if (child.type === "paragraph") {
        paragraphs.push(
          new Paragraph({
            children: inlineRuns(child.content),
            ...paragraphLayout(child),
            ...(kind === "bullet"
              ? { bullet: { level: safeLevel } }
              : { numbering: { reference: ORDERED_LIST_REFERENCE, level: safeLevel } }),
          }),
        );
      } else if (child.type === "bulletList" || child.type === "orderedList") {
        paragraphs.push(
          ...buildList(child, child.type === "bulletList" ? "bullet" : "ordered", safeLevel + 1),
        );
      } else if (child.type === "image") {
        paragraphs.push(new Paragraph({ children: [buildImage(child)] }));
      } else {
        paragraphs.push(...buildBlocks([child]));
      }
    }
  }
  return paragraphs;
}

function buildTable(node: JSONContent): Table {
  const rows = (node.content ?? []).map(
    (row) =>
      new TableRow({
        children: (row.content ?? []).map((cell) => {
          const cellBlocks = buildBlocks(cell.content ?? []);
          return new TableCell({
            children: cellBlocks.length > 0 ? cellBlocks : [new Paragraph("")],
            ...(Number(cell.attrs?.colspan) > 1 ? { columnSpan: Number(cell.attrs?.colspan) } : {}),
            ...(Number(cell.attrs?.rowspan) > 1 ? { rowSpan: Number(cell.attrs?.rowspan) } : {}),
          });
        }),
      }),
  );
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

function buildBlocks(nodes: JSONContent[] | undefined): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [];
  for (const node of nodes ?? []) {
    switch (node.type) {
      case "paragraph":
        blocks.push(new Paragraph({ children: inlineRuns(node.content), ...paragraphLayout(node) }));
        break;
      case "heading":
        blocks.push(
          new Paragraph({
            heading: headingLevel(node.attrs?.level),
            children: inlineRuns(node.content),
            ...paragraphLayout(node),
          }),
        );
        break;
      case "bulletList":
        blocks.push(...buildList(node, "bullet", 0));
        break;
      case "orderedList":
        blocks.push(...buildList(node, "ordered", 0));
        break;
      case "table":
        blocks.push(buildTable(node));
        break;
      case "image":
        blocks.push(new Paragraph({ children: [buildImage(node)] }));
        break;
      case "codeBlock":
        blocks.push(
          new Paragraph({
            children: [new TextRun({ text: textContent(node), font: "Consolas" })],
          }),
        );
        break;
      case "blockquote":
        blocks.push(...buildBlocks(node.content));
        break;
      case "horizontalRule":
        blocks.push(new Paragraph({ text: "" }));
        break;
      default:
        if (node.content) blocks.push(...buildBlocks(node.content));
        else if (node.text) blocks.push(new Paragraph({ children: inlineRuns([node]) }));
    }
  }
  return blocks;
}

/** Tiptap JSON → docx 二进制；浏览器与 Node 均可调用。 */
export async function exportDocx(content: JSONContent): Promise<Uint8Array> {
  const blocks = buildBlocks(content.content);
  const document = new DocxDocument({
    numbering: { config: [{ reference: ORDERED_LIST_REFERENCE, levels: ORDERED_LEVELS }] },
    sections: [
      {
        children: blocks.length > 0 ? blocks : [new Paragraph("")],
      },
    ],
  });
  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
