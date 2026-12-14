/**
 * docx 编辑器的页内查找：在 ProseMirror 文档里找文本并生成高亮装饰。
 * 纯逻辑（不碰 DOM），插件只负责把命中结果画到编辑器视图里。
 */

import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface FindState {
  query: string;
  active: number;
}

export interface FindRange {
  from: number;
  to: number;
}

export const findPluginKey = new PluginKey<FindState>("docxFind");

/** 忽略大小写逐节点查找；不跨节点匹配。 */
export function findRanges(doc: PMNode, query: string): FindRange[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const ranges: FindRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const haystack = node.text.toLowerCase();
    let index = haystack.indexOf(needle);
    while (index !== -1) {
      ranges.push({ from: pos + index, to: pos + index + needle.length });
      index = haystack.indexOf(needle, index + needle.length);
    }
  });
  return ranges;
}

function buildDecorations(doc: PMNode, state: FindState): DecorationSet {
  const ranges = findRanges(doc, state.query);
  if (ranges.length === 0) return DecorationSet.empty;
  return DecorationSet.create(
    doc,
    ranges.map((range, index) =>
      Decoration.inline(range.from, range.to, {
        class: index === state.active ? "docx-find-hit is-active" : "docx-find-hit",
      }),
    ),
  );
}

export const FindExtension = Extension.create({
  name: "docxFind",
  addProseMirrorPlugins() {
    return [createFindPlugin()];
  },
});

export function createFindPlugin(): Plugin<FindState> {
  return new Plugin<FindState>({
    key: findPluginKey,
    state: {
      init: () => ({ query: "", active: 0 }),
      apply(tr, value) {
        const meta = tr.getMeta(findPluginKey) as Partial<FindState> | undefined;
        if (meta) {
          const query = meta.query ?? value.query;
          const active = meta.active ?? (query === value.query ? value.active : 0);
          return { query, active };
        }
        if (!tr.docChanged || !value.query) return value;
        const count = findRanges(tr.doc, value.query).length;
        if (count === 0) return { ...value, active: 0 };
        return { ...value, active: Math.min(value.active, count - 1) };
      },
    },
    props: {
      decorations(state) {
        return buildDecorations(state.doc, findPluginKey.getState(state) ?? { query: "", active: 0 });
      },
    },
  });
}
