/** txt 转换层：UTF-8 编解码，纯函数，不碰 DOM / 文件系统。 */

export class TextEncodingError extends Error {
  readonly cause?: unknown;

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "TextEncodingError";
    this.cause = cause;
  }
}

/**
 * 解码 UTF-8 文本。
 * TextDecoder 默认会去掉 BOM；非法字节序列直接报错，避免静默替换导致内容损坏。
 */
export function decodeText(data: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch (error) {
    throw new TextEncodingError("文件不是有效的 UTF-8 文本", error);
  }
}

export function encodeText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
