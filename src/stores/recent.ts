import { reactive } from "vue";

import type { FileHandle } from "../file/adapter";

export interface RecentEntry {
  id: string;
  name: string;
  handle: FileHandle;
  usedAt: number;
}

const STORAGE_KEY = "simpleoffice.recent.v1";
const MAX_RECENT = 8;

export const recentState = reactive<{ entries: RecentEntry[] }>({ entries: [] });

let loaded = false;

function idOf(handle: FileHandle): string {
  if (handle.kind === "path") {
    return `path:${handle.path.replace(/\\/g, "/").toLowerCase()}`;
  }
  return `saf:${handle.uri}`;
}

function toEntry(value: unknown): RecentEntry | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { name?: unknown; usedAt?: unknown; handle?: unknown };
  if (typeof raw.name !== "string" || typeof raw.usedAt !== "number") return null;
  if (!raw.handle || typeof raw.handle !== "object") return null;

  const handle = raw.handle as FileHandle;
  if (handle.kind === "path") {
    if (typeof handle.path !== "string" || typeof handle.name !== "string") return null;
  } else if (handle.kind === "saf") {
    if (typeof handle.uri !== "string" || typeof handle.name !== "string") return null;
  } else {
    return null;
  }

  return {
    id: idOf(handle),
    name: raw.name,
    handle,
    usedAt: raw.usedAt,
  };
}

export function loadRecent(): void {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    recentState.entries = parsed
      .map(toEntry)
      .filter((entry): entry is RecentEntry => entry !== null)
      .slice(0, MAX_RECENT);
  } catch {
    recentState.entries = [];
  }
}

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recentState.entries));
  } catch {
    // 存储不可用或配额不足时不影响当前会话。
  }
}

export function touchRecent(handle: FileHandle): void {
  const entry: RecentEntry = {
    id: idOf(handle),
    name: handle.name,
    handle,
    usedAt: Date.now(),
  };
  recentState.entries = [
    entry,
    ...recentState.entries.filter((item) => item.id !== entry.id),
  ].slice(0, MAX_RECENT);
  persist();
}

export function removeRecent(id: string): void {
  recentState.entries = recentState.entries.filter((entry) => entry.id !== id);
  persist();
}

export function clearRecent(): void {
  recentState.entries = [];
  persist();
}

if (typeof localStorage !== "undefined") {
  loadRecent();
}
