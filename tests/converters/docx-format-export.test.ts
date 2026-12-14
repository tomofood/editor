import type { JSONContent } from "@tiptap/core";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { exportDocx } from "../../src/converters/docx";

async function documentXml(json: JSONContent): Promise<string> {
  const bytes = await exportDocx(json);
  const zip = await JSZip.loadAsync(bytes);
  const file = zip.file("word/document.xml");
  if (!file) throw new Error("缺少 word/document.xml");
  return file.async("string");
}

describe("docx 格式导出", () => {
  it("字体族、字号与下划线写入 run 属性", async () => {
    const xml = await documentXml({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "格式",
              marks: [
                { type: "fontStyle", attrs: { fontFamily: "SimSun", fontSize: "16px" } },
                { type: "underline" },
              ],
            },
          ],
        },
      ],
    });
    expect(xml).toContain('w:eastAsia="SimSun"');
    expect(xml).toContain('w:sz w:val="24"');
    expect(xml).toMatch(/<w:u[ /]/);
  });

  it("段落对齐与行距写入段落属性", async () => {
    const xml = await documentXml({
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { textAlign: "center", lineHeight: "1.5" },
          content: [{ type: "text", text: "居中" }],
        },
      ],
    });
    expect(xml).toContain('<w:jc w:val="center"');
    expect(xml).toContain('w:line="360"');
  });
});
