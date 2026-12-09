import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureIntlSegmenter, segmenterWorks } from "../../src/env/capabilities";

const intl = Intl as unknown as { Segmenter?: unknown };
const nativeSegmenter = intl.Segmenter;

describe("Intl.Segmenter 能力检测", () => {
  afterEach(() => {
    Object.defineProperty(Intl, "Segmenter", {
      value: nativeSegmenter,
      writable: true,
      configurable: true,
      enumerable: false,
    });
    vi.doUnmock("@formatjs/intl-segmenter/polyfill.js");
    vi.resetModules();
  });

  beforeEach(() => {
    if (nativeSegmenter) {
      Object.defineProperty(Intl, "Segmenter", {
        value: nativeSegmenter,
        writable: true,
        configurable: true,
        enumerable: false,
      });
    }
  });

  it("原生支持时直接返回 native 且可切分中文", async () => {
    expect(await ensureIntlSegmenter()).toBe("native");
    expect(segmenterWorks()).toBe(true);
  });

  it("缺失时加载 polyfill 并可用", async () => {
    delete intl.Segmenter;
    expect(segmenterWorks()).toBe(false);
    expect(await ensureIntlSegmenter()).toBe("polyfilled");
    expect(segmenterWorks()).toBe(true);
  });

  it("polyfill 加载失败时返回 unavailable 且不抛错", async () => {
    delete intl.Segmenter;
    vi.doMock("@formatjs/intl-segmenter/polyfill.js", () => {
      throw new Error("load failed");
    });
    expect(await ensureIntlSegmenter()).toBe("unavailable");
  });
});
