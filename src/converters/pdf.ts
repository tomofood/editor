/** PDF 转换层：pdfjs-dist 加载与错误归一，纯逻辑，不碰 DOM / 文件系统。 */

import {
  getDocument,
  InvalidPDFException,
  PasswordException,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";

export type PdfErrorCode = "empty" | "encrypted" | "invalid";

export class PdfLoadError extends Error {
  readonly code: PdfErrorCode;
  readonly cause?: unknown;

  constructor(code: PdfErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "PdfLoadError";
    this.code = code;
    this.cause = cause;
  }
}

export interface LoadedPdf {
  document: PDFDocumentProxy;
  pageCount: number;
  destroy: () => Promise<void>;
}

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function startsWithPdf(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_SIGNATURE.length) return false;
  return PDF_SIGNATURE.every((value, index) => bytes[index] === value);
}

/**
 * 加载 PDF。使用 legacy 构建：Node/Vitest 与较旧 Android WebView 都能运行，
 * 避免主构建依赖 Promise.try 等新 API。
 */
export async function loadPdf(data: ArrayBuffer): Promise<LoadedPdf> {
  if (data.byteLength === 0) {
    throw new PdfLoadError("empty", "文件为空，无法打开 PDF。");
  }
  const bytes = new Uint8Array(data);
  if (!startsWithPdf(bytes)) {
    throw new PdfLoadError("invalid", "无法打开 PDF：文件已损坏或不是有效的 PDF。");
  }

  const task = getDocument({ data: bytes });
  try {
    const document = await task.promise;
    return {
      document,
      pageCount: document.numPages,
      destroy: () => task.destroy(),
    };
  } catch (error) {
    void task.destroy().catch(() => undefined);
    if (error instanceof PasswordException) {
      throw new PdfLoadError(
        "encrypted",
        "该 PDF 已加密，当前仅支持未加密的 PDF。请先用其它工具去除密码后重试。",
        error,
      );
    }
    if (error instanceof InvalidPDFException) {
      throw new PdfLoadError("invalid", "无法打开 PDF：文件已损坏或不是有效的 PDF。", error);
    }
    throw new PdfLoadError(
      "invalid",
      `无法打开 PDF：${error instanceof Error ? error.message : String(error)}`,
      error,
    );
  }
}
