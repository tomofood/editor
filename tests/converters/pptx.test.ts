import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { importPptx } from "../../src/converters/pptx";

function sample(name: string): ArrayBuffer {
  const path = fileURLToPath(new URL(`../samples/pptx/${name}`, import.meta.url));
  const buffer = readFileSync(path);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

describe("pptx 解析", () => {
  it("按 sldIdLst 页序解析 4 页文字与图片", async () => {
    const { pages, warnings } = await importPptx(sample("sample.pptx"));

    expect(pages).toHaveLength(4);
    expect(pages.map((page) => page.title)).toEqual([
      "US-011 演示文稿",
      "要点",
      "表格页",
      "图片页",
    ]);
    expect(warnings).toEqual([]);

    const bulletText = pages[1].blocks
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");
    expect(bulletText).toContain("按页显示文字与图片");
    expect(bulletText).toContain("Mixed text 12345");

    const tableText = pages[2].blocks
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");
    expect(tableText).toContain("苹果");
    expect(tableText).toContain("数量");

    const image = pages[3].blocks.find((block) => block.type === "image");
    expect(image).toMatchObject({ type: "image" });
    expect((image as { src: string }).src).toMatch(/^data:image\/png;base64,/);
    expect((image as { alt: string }).alt.length).toBeGreaterThan(0);
  });

  it("页序由 sldIdLst 决定，而不是文件名", async () => {
    const zip = await JSZip.loadAsync(sample("sample.pptx"));
    const presentation = await zip.file("ppt/presentation.xml")!.async("string");
    const order = /<p:sldIdLst>([\s\S]*?)<\/p:sldIdLst>/.exec(presentation)![1];
    const ids = [...order.matchAll(/<p:sldId\b[^>]*\/>/g)].map((match) => match[0]).reverse();
    const reordered = presentation.replace(order, ids.join(""));
    zip.file("ppt/presentation.xml", reordered);

    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
    const { pages } = await importPptx(arrayBuffer);

    expect(pages.map((page) => page.title)).toEqual([
      "图片页",
      "表格页",
      "要点",
      "US-011 演示文稿",
    ]);
  });

  it("损坏 pptx 抛 invalid", async () => {
    await expect(importPptx(sample("corrupted.pptx"))).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("旧版 .ppt 抛 legacy-ppt 并提示另存为 pptx", async () => {
    const error = await importPptx(sample("legacy.ppt")).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "legacy-ppt" });
    expect((error as Error).message).toContain("另存为 .pptx");
  });

  it("空文件与随机字节抛错", async () => {
    await expect(importPptx(new ArrayBuffer(0))).rejects.toMatchObject({ code: "empty" });
    await expect(importPptx(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toMatchObject({
      code: "invalid",
    });
  });
});
