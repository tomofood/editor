/** Markdown 转换层：源码编解码与预览渲染，纯函数，不碰 DOM / 文件系统。 */

import MarkdownIt from "markdown-it";

export { decodeText as decodeMarkdown, encodeText as encodeMarkdown } from "./txt";

// html: false 会转义原始 HTML，避免本地文件内容注入脚本；
// linkify 自动识别纯文本链接，表格/代码块由默认 preset 提供。
const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
});

export function renderMarkdown(source: string): string {
  return markdown.render(source);
}
