import { reactive } from "vue";

import type { FileHandle } from "../file/adapter";

export type DocumentFormat = "txt" | "markdown";

function formatFromName(name: string): DocumentFormat {
  return /\.(md|markdown)$/i.test(name) ? "markdown" : "txt";
}

export const documentState = reactive({
  active: false,
  handle: null as FileHandle | null,
  name: "",
  format: "txt" as DocumentFormat,
  content: "",
  dirty: false,
});

export function openDocument(handle: FileHandle, content: string): void {
  documentState.active = true;
  documentState.handle = handle;
  documentState.name = handle.name;
  documentState.format = formatFromName(handle.name);
  documentState.content = content;
  documentState.dirty = false;
}

export function newDocument(handle: FileHandle): void {
  documentState.active = true;
  documentState.handle = handle;
  documentState.name = handle.name;
  documentState.format = formatFromName(handle.name);
  documentState.content = "";
  documentState.dirty = true;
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
  documentState.dirty = false;
}
