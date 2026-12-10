import { describe, expect, it } from "vitest";

import { decodeText, encodeText, TextEncodingError } from "../../src/converters/txt";

describe("txt 转换层", () => {
  it("中文与 emoji 往返一致", () => {
    const text = "你好，编辑器！\n第二行 😀\n";
    const bytes = encodeText(text);
    expect(decodeText(bytes.buffer as ArrayBuffer)).toBe(text);
  });

  it("解码时去掉 UTF-8 BOM", () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0xe4, 0xbd, 0xa0, 0xe5, 0xa5, 0xbd]);
    expect(decodeText(bytes.buffer)).toBe("你好");
  });

  it("非法 UTF-8 抛 TextEncodingError", () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x00]);
    expect(() => decodeText(bytes.buffer)).toThrow(TextEncodingError);
  });

  it("1MB 文本编解码不丢内容", () => {
    const text = "中".repeat(350_000);
    const bytes = encodeText(text);
    expect(bytes.byteLength).toBeGreaterThan(1_000_000);
    const decoded = decodeText(bytes.buffer as ArrayBuffer);
    expect(decoded.length).toBe(text.length);
    expect(decoded.slice(0, 10)).toBe("中".repeat(10));
  });
});
