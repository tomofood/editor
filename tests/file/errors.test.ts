import { describe, expect, it } from "vitest";

import { FileAccessError } from "../../src/file/adapter";
import {
  assertExtension,
  assertOpenableSize,
  MAX_OPEN_BYTES,
  toUserMessage,
} from "../../src/file/errors";

describe("文件异常文案", () => {
  it("权限失效给出重新选择提示", () => {
    expect(toUserMessage(new FileAccessError("permission-denied", "x"))).toContain("重新选择");
  });

  it("不存在 / IO / 不支持 均有可读文案", () => {
    expect(toUserMessage(new FileAccessError("not-found", "x"))).toContain("不存在");
    expect(toUserMessage(new FileAccessError("io", "x"))).toContain("读写失败");
    expect(toUserMessage(new FileAccessError("unsupported", "x"))).toBe("x");
  });

  it("超过 50MB 抛 too-large 并带当前大小", () => {
    const data = new ArrayBuffer(MAX_OPEN_BYTES + 1);
    const error = (() => {
      try {
        assertOpenableSize(data);
        return null;
      } catch (caught) {
        return caught as FileAccessError;
      }
    })();
    expect(error).toMatchObject({ code: "too-large" });
    expect(error?.message).toContain("50MB");
  });

  it("扩展名不匹配时提示支持的类型", () => {
    expect(() => assertExtension("a.txt", ["docx"])).toThrow(/docx/);
    expect(() => assertExtension("a.DOCX", ["docx", "doc"])).not.toThrow();
  });
});
