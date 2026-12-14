import type { Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import StarterKit from "@tiptap/starter-kit";

import { FontStyle, LineHeight } from "./richText";

/**
 * docx 编辑器与 @tiptap/html 的 generateJSON 必须共用这一份扩展列表，
 * 否则 HTML→JSON 与编辑器 schema 不一致。
 */
export const tiptapExtensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
  }),
  Underline,
  TextAlign.configure({ types: ["paragraph", "heading"] }),
  FontStyle,
  LineHeight,
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  Image.configure({ allowBase64: true }),
];
