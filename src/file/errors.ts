/** 文件异常的统一用户文案：UI 只消费 toUserMessage，不直接拼接底层错误。 */

import { FileAccessError } from "./adapter";

export const MAX_OPEN_BYTES = 50 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function toUserMessage(error: unknown): string {
  if (error instanceof FileAccessError) {
    switch (error.code) {
      case "cancelled":
        return "操作已取消。";
      case "not-found":
        return "文件不存在，可能已被移动或删除。";
      case "permission-denied":
        return "没有访问权限或授权已失效，请重新选择文件/保存位置。";
      case "unsupported":
        return error.message || "当前平台或文件类型不支持该操作。";
      case "too-large":
        return error.message || "文件超过 50MB，暂不支持打开。";
      case "io":
        return "文件读写失败，请稍后重试或换一个位置。";
    }
  }
  return error instanceof Error ? error.message : String(error);
}

export function assertOpenableSize(data: ArrayBuffer): void {
  if (data.byteLength > MAX_OPEN_BYTES) {
    throw new FileAccessError(
      "too-large",
      `文件超过 50MB（当前 ${formatSize(data.byteLength)}），暂不支持打开。`,
    );
  }
}

export function assertExtension(name: string, extensions: string[]): void {
  const lower = name.toLowerCase();
  if (!extensions.some((extension) => lower.endsWith(`.${extension}`))) {
    throw new FileAccessError(
      "unsupported",
      `不支持的文件类型：${name}，请选择 ${extensions.map((e) => `.${e}`).join(" / ")} 文件。`,
      { path: name },
    );
  }
}
