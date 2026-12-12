/** pptx 转换层：JSZip 读取 OOXML，按 sldIdLst 定页序、按关系文件关联图文；纯函数，不碰 DOM / 文件系统。 */

import JSZip from "jszip";

export type PptxErrorCode = "legacy-ppt" | "invalid" | "empty";

export class PptxParseError extends Error {
  readonly code: PptxErrorCode;
  readonly cause?: unknown;

  constructor(code: PptxErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "PptxParseError";
    this.code = code;
    this.cause = cause;
  }
}

export type PptxBlock =
  { type: "text"; text: string; fontSize?: number } | { type: "image"; src: string; alt: string };

export interface PptxPage {
  index: number;
  title: string;
  blocks: PptxBlock[];
}

export interface PptxImportResult {
  pages: PptxPage[];
  warnings: string[];
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
// OLE2 复合文档：旧版 .ppt，以及加密的 Office 文件都以此开头。
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

const TITLE_MIN_FONT_SIZE = 24;

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function decodeXml(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (lower.startsWith("#x")) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
    return match;
  });
}

/** 解析 Relationships：Id → Target。属性顺序不固定，逐个标签取。 */
function parseRelationships(xml: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of xml.matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const tag = match[0];
    const id = /\bId="([^"]+)"/.exec(tag)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(tag)?.[1];
    if (id && target) map.set(id, target);
  }
  return map;
}

/** 相对路径归一化：baseDir 以 / 结尾。 */
function resolvePath(baseDir: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = (baseDir + target).split("/");
  const output: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      output.pop();
      continue;
    }
    output.push(part);
  }
  return output.join("/");
}

function relsPathFor(partPath: string): string {
  const index = partPath.lastIndexOf("/");
  const dir = index === -1 ? "" : partPath.slice(0, index + 1);
  const name = index === -1 ? partPath : partPath.slice(index + 1);
  return `${dir}_rels/${name}.rels`;
}

function maxFontSize(xml: string): number | undefined {
  let max: number | undefined;
  for (const match of xml.matchAll(/\bsz="(\d+)"/g)) {
    const value = Number(match[1]) / 100;
    if (!max || value > max) max = value;
  }
  return max;
}

function paragraphsOf(xml: string): string {
  const paragraphs: string[] = [];
  for (const paragraph of xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)) {
    const text = [...paragraph[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)]
      .map((match) => decodeXml(match[1]))
      .join("");
    if (text.trim()) paragraphs.push(text.trim());
  }
  return paragraphs.join("\n");
}

function imageAlt(xml: string): string {
  const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(xml)?.[1];
  return name ? decodeXml(name) : "图片";
}

interface SlideContext {
  zip: JSZip;
  slidePath: string;
  rels: Map<string, string>;
  pageIndex: number;
  warnings: string[];
}

async function imageBlock(context: SlideContext, xml: string): Promise<PptxBlock | null> {
  const embed = /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(xml)?.[1];
  if (!embed) return null;
  const target = context.rels.get(embed);
  if (!target) {
    context.warnings.push(`第 ${context.pageIndex} 页图片关系缺失：${embed}`);
    return null;
  }
  const path = resolvePath("ppt/slides/", target);
  const file = context.zip.file(path);
  if (!file) {
    context.warnings.push(`第 ${context.pageIndex} 页图片文件缺失：${path}`);
    return null;
  }
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  const mime = IMAGE_MIME[extension];
  if (!mime) {
    context.warnings.push(`第 ${context.pageIndex} 页图片格式暂不支持：${path}`);
    return null;
  }
  const base64 = await file.async("base64");
  return {
    type: "image",
    src: `data:${mime};base64,${base64}`,
    alt: imageAlt(xml),
  };
}

async function parseSlide(context: SlideContext): Promise<PptxPage | null> {
  const file = context.zip.file(context.slidePath);
  if (!file) {
    context.warnings.push(`缺少幻灯片文件：${context.slidePath}`);
    return null;
  }
  const xml = await file.async("string");
  const blocks: PptxBlock[] = [];
  let title = "";
  let titleSize = 0;

  // 按文档顺序扫描形状、图片、表格；组内形状也会被单独匹配。
  for (const match of xml.matchAll(/<(p:sp|p:pic|p:graphicFrame)\b[\s\S]*?<\/\1>/g)) {
    const [blockXml, kind] = match;
    if (kind === "p:pic") {
      const block = await imageBlock(context, blockXml);
      if (block) blocks.push(block);
      continue;
    }
    const text = paragraphsOf(blockXml);
    if (!text) continue;
    const size = maxFontSize(blockXml);
    if (!title && size && size >= TITLE_MIN_FONT_SIZE) {
      title = text.split("\n")[0] ?? text;
      titleSize = size;
      continue;
    }
    blocks.push({ type: "text", text, ...(size ? { fontSize: size } : {}) });
  }

  // 若标题不是最大字号，取最大字号文本块作为标题。
  if (titleSize > 0) {
    const index = blocks.findIndex(
      (block) => block.type === "text" && (block.fontSize ?? 0) > titleSize,
    );
    if (index !== -1) {
      const [candidate] = blocks.splice(index, 1);
      if (candidate.type === "text") {
        blocks.unshift({ type: "text", text: title });
        title = candidate.text.split("\n")[0] ?? candidate.text;
        titleSize = candidate.fontSize ?? titleSize;
      }
    }
  }

  return {
    index: context.pageIndex,
    title: title || `第 ${context.pageIndex} 页`,
    blocks,
  };
}

export async function importPptx(data: ArrayBuffer): Promise<PptxImportResult> {
  const bytes = new Uint8Array(data);
  if (bytes.length === 0) {
    throw new PptxParseError("empty", "文件为空，无法解析 pptx。");
  }
  if (startsWith(bytes, OLE_SIGNATURE)) {
    throw new PptxParseError(
      "legacy-ppt",
      "检测到旧版 .ppt 或加密的 Office 文件，当前仅支持未加密的 .pptx。请用 PowerPoint/WPS 另存为 .pptx 后重试。",
    );
  }
  if (!startsWith(bytes, ZIP_SIGNATURE)) {
    throw new PptxParseError("invalid", "文件不是有效的 pptx（缺少 ZIP/OOXML 结构）。");
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch (error) {
    throw new PptxParseError(
      "invalid",
      "无法打开 pptx：文件可能已损坏或不是有效的 PowerPoint 文件。",
      error,
    );
  }

  const presentationFile = zip.file("ppt/presentation.xml");
  const presentationRels = zip.file("ppt/_rels/presentation.xml.rels");
  if (!presentationFile || !presentationRels) {
    throw new PptxParseError("invalid", "无法打开 pptx：缺少 PowerPoint 演示文稿结构。");
  }

  let presentationXml: string;
  let relsXml: string;
  try {
    presentationXml = await presentationFile.async("string");
    relsXml = await presentationRels.async("string");
  } catch (error) {
    throw new PptxParseError(
      "invalid",
      "无法打开 pptx：文件可能已损坏或不是有效的 PowerPoint 文件。",
      error,
    );
  }

  const listMatch = /<p:sldIdLst>([\s\S]*?)<\/p:sldIdLst>/.exec(presentationXml);
  if (!listMatch) {
    throw new PptxParseError("invalid", "无法打开 pptx：未找到幻灯片列表（sldIdLst）。");
  }
  const slideIds = [...listMatch[1].matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(
    (match) => match[1],
  );
  if (slideIds.length === 0) {
    throw new PptxParseError("invalid", "无法打开 pptx：演示文稿中没有幻灯片。");
  }

  const rels = parseRelationships(relsXml);
  const warnings: string[] = [];
  const pages: PptxPage[] = [];
  let index = 0;

  for (const id of slideIds) {
    const target = rels.get(id);
    if (!target) {
      warnings.push(`幻灯片关系缺失：${id}`);
      continue;
    }
    const slidePath = resolvePath("ppt/", target);
    index += 1;
    const slideRelsFile = zip.file(relsPathFor(slidePath));
    const slideRels = slideRelsFile
      ? parseRelationships(await slideRelsFile.async("string"))
      : new Map<string, string>();
    const page = await parseSlide({ zip, slidePath, rels: slideRels, pageIndex: index, warnings });
    if (page) pages.push(page);
  }

  if (pages.length === 0) {
    throw new PptxParseError("invalid", "无法打开 pptx：没有可显示的内容。");
  }

  return { pages, warnings };
}
