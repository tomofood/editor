/**
 * 运行时能力检测。
 *
 * Univer 与部分 WebView 依赖 Intl.Segmenter（PRD §10 风险项）。
 * 启动时检测，缺失则加载 @formatjs/intl-segmenter polyfill。
 */

export type SegmenterStatus = "native" | "polyfilled" | "unavailable";

type SegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity?: "grapheme" | "word" | "sentence" },
) => { segment(input: string): Iterable<unknown> };

function hasSegmenter(): boolean {
  const intl = Intl as unknown as { Segmenter?: unknown };
  return typeof intl.Segmenter === "function";
}

export async function ensureIntlSegmenter(): Promise<SegmenterStatus> {
  if (hasSegmenter()) return "native";

  try {
    await import("@formatjs/intl-segmenter/polyfill.js");
  } catch {
    return "unavailable";
  }
  return hasSegmenter() ? "polyfilled" : "unavailable";
}

/** 返回 Segmenter 是否可用且能实际切分，用于双端启动自检。 */
export function segmenterWorks(): boolean {
  if (!hasSegmenter()) return false;
  try {
    const Segmenter = (Intl as unknown as { Segmenter: SegmenterCtor }).Segmenter;
    const segments = [...new Segmenter("zh", { granularity: "word" }).segment("中文测试")];
    return segments.length > 0;
  } catch {
    return false;
  }
}
