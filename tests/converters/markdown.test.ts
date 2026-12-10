import { describe, expect, it } from "vitest";

import { decodeMarkdown, encodeMarkdown, renderMarkdown } from "../../src/converters/markdown";

describe("Markdown 转换层", () => {
  it("渲染多级标题", () => {
    const html = renderMarkdown("# 一级\n\n## 二级\n\n### 三级\n");
    expect(html).toContain("<h1>一级</h1>");
    expect(html).toContain("<h2>二级</h2>");
    expect(html).toContain("<h3>三级</h3>");
  });

  it("渲染有序与无序列表", () => {
    const html = renderMarkdown("- 甲\n- 乙\n\n1. 一\n2. 二\n");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>甲</li>");
    expect(html).toContain("<ol>");
    expect(html).toContain("<li>一</li>");
  });

  it("渲染带语言标记的代码块", () => {
    const html = renderMarkdown("\u0060\u0060\u0060ts\nconst n = 1;\n\u0060\u0060\u0060\n");
    expect(html).toContain('<pre><code class="language-ts">');
    expect(html).toContain("const n = 1;");
  });

  it("渲染 GFM 表格", () => {
    const html = renderMarkdown("| 列一 | 列二 |\n| --- | --- |\n| 值一 | 值二 |\n");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>列一</th>");
    expect(html).toContain("<td>值一</td>");
  });

  it("转义原始 HTML，避免注入脚本", () => {
    const html = renderMarkdown('<script>alert("x")</script>');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("不生成 javascript: 链接", () => {
    const html = renderMarkdown("[点我](javascript:alert(1))");
    expect(html).not.toContain('href="javascript:');
  });

  it("中文与 emoji 编解码往返一致", () => {
    const source = "# 标题 😀\n\n- 列表项\n";
    expect(decodeMarkdown(encodeMarkdown(source).buffer as ArrayBuffer)).toBe(source);
  });
});
