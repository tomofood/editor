import { reactive } from "vue";

import type { FileHandle } from "../file/adapter";

export type DocumentFormat = "txt" | "markdown" | "docx" | "xlsx" | "pdf" | "pptx";

function formatFromName(name: string): DocumentFormat {
  if (/\.(md|markdown)$/i.test(name)) return "markdown";
  if (/\.(docx|doc)$/i.test(name)) return "docx";
  if (/\.(xlsx|xls)$/i.test(name)) return "xlsx";
  if (/\.pdf$/i.test(name)) return "pdf";
  if (/\.(pptx|ppt)$/i.test(name)) return "pptx";
  return "txt";
}

export const documentState = reactive({
  active: false,
  handle: null as FileHandle | null,
  name: "",
  format: "txt" as DocumentFormat,
  content: "",
  data: null as ArrayBuffer | null,
  dirty: false,
});

export function openDocument(handle: FileHandle, content: string): void {
  documentState.active = true;
  documentState.handle = handle;
  documentState.name = handle.name;
  documentState.format = formatFromName(handle.name);
  documentState.content = content;
  documentState.data = null;
  documentState.dirty = false;
}

export function newDocument(handle: FileHandle): void {
  documentState.active = true;
  documentState.handle = handle;
  documentState.name = handle.name;
  documentState.format = formatFromName(handle.name);
  documentState.content = "";
  documentState.data = null;
  documentState.dirty = true;
}

export function openBinaryDocument(handle: FileHandle, data: ArrayBuffer): void {
  documentState.active = true;
  documentState.handle = handle;
  documentState.name = handle.name;
  documentState.format = formatFromName(handle.name);
  documentState.content = "";
  documentState.data = data;
  documentState.dirty = false;
}

export function markDirty(): void {
  documentState.dirty = true;
}

export function markSaved(): void {
  documentState.dirty = false;
}

export function closeDocument(): void {
  documentState.active = false;
  documentState.handle = null;
  documentState.name = "";
  documentState.format = "txt";
  documentState.content = "";
  documentState.data = null;
  documentState.dirty = false;
}
