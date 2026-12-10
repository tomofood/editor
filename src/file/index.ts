import type { FileAdapter } from "./adapter";

/** 按运行平台返回文件适配器；平台判断仅允许出现在 file/ 目录。 */
export async function createFileAdapter(): Promise<FileAdapter> {
  if (/Android/i.test(navigator.userAgent)) {
    const { AndroidFileAdapter } = await import("./adapter.android");
    return new AndroidFileAdapter();
  }
  const { DesktopFileAdapter } = await import("./adapter.desktop");
  return new DesktopFileAdapter();
}
