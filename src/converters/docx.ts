/** docx 转换层：mammoth 解析为 HTML，纯函数，不碰 DOM / 文件系统。 */

import mammoth from "mammoth";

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

export interface DocxImportResult {
  html: string;
  warnings: string[];
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
// OLE2 复合文档：旧版 .doc，以及加密的 Office 文件都以此开头。
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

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
