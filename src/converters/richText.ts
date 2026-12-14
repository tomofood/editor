/**
 * docx 编辑器的字体与段落扩展（纯扩展定义，不碰 DOM / 文件系统）。
 *
 * - `fontStyle`：行内字体族与字号，渲染为单个 <span style="...">，避免多个属性各写一份 style。
 * - `lineHeight`：段落 / 标题行距，作为全局属性渲染到同一节点的 style 上（Tiptap 会合并 style）。
 */

import { Extension, Mark } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontStyle: {
      setFontFamily: (fontFamily: string) => ReturnType;
      unsetFontFamily: () => ReturnType;
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
  }
}

function cleanFamily(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/^["']|["']$/g, "");
  return trimmed || null;
}

export const FontStyle = Mark.create({
  name: "fontStyle",
  inclusive: true,

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) => cleanFamily(element.style.fontFamily),
        renderHTML: () => ({}),
      },
      fontSize: {
        default: null,
        parseHTML: (element) => element.style.fontSize || null,
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) => {
          const style = (element as HTMLElement).style;
          return style.fontFamily || style.fontSize ? null : false;
        },
      },
    ];
  },

  renderHTML({ mark }) {
    const styles: string[] = [];
    if (mark.attrs.fontFamily) styles.push(`font-family: ${mark.attrs.fontFamily}`);
    if (mark.attrs.fontSize) styles.push(`font-size: ${mark.attrs.fontSize}`);
    return ["span", styles.length > 0 ? { style: styles.join("; ") } : {}];
  },

  addCommands() {
    return {
      setFontFamily:
        (fontFamily) =>
        ({ commands }) =>
          commands.setMark("fontStyle", { fontFamily }),
      unsetFontFamily:
        () =>
        ({ editor, commands }) => {
          const attrs = editor.getAttributes("fontStyle");
          if (!attrs.fontSize) return commands.unsetMark("fontStyle");
          return commands.setMark("fontStyle", { fontFamily: null });
        },
      setFontSize:
        (fontSize) =>
        ({ commands }) =>
          commands.setMark("fontStyle", { fontSize }),
      unsetFontSize:
        () =>
        ({ editor, commands }) => {
          const attrs = editor.getAttributes("fontStyle");
          if (!attrs.fontFamily) return commands.unsetMark("fontStyle");
          return commands.setMark("fontStyle", { fontSize: null });
        },
    };
  },
});

export const LineHeight = Extension.create({
  name: "lineHeight",

  addOptions() {
    return { types: ["paragraph", "heading"] };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element) => element.style.lineHeight || null,
            renderHTML: (attributes) =>
              attributes.lineHeight ? { style: `line-height: ${attributes.lineHeight}` } : {},
          },
        },
      },
    ];
  },
});
