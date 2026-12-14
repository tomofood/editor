import type { FileHandle } from "../file/adapter";

const STORAGE_KEY = "simpleoffice.lastdir.v1";

let cached: string | null | undefined;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 取路径所在目录（统一正斜杠）；无分隔符时返回空串。 */
export function directoryOf(path: string): string {
  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const index = normalized.lastIndexOf("/");
  if (index <= 0) return "";
  const dir = normalized.slice(0, index);
  return /^[A-Za-z]:$/.test(dir) ? `${dir}/` : dir;
}

/** 上次打开文件所在目录；仅桌面路径句柄会记录，SAF 由系统自行记忆。 */
export function getLastDir(): string | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (raw && raw.includes("/")) cached = raw;
  } catch {
    cached = null;
  }
  return cached;
}

export function rememberLocation(handle: FileHandle): void {
  if (handle.kind !== "path") return;
  const dir = directoryOf(handle.path);
  if (!dir) return;
  cached = dir;
  try {
    storage()?.setItem(STORAGE_KEY, dir);
  } catch {
    // 存储不可用时不影响本次会话。
  }
}
