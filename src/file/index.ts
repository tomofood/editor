import type { FileAdapter } from "./adapter";

/** 按运行平台返回文件适配器；平台判断仅允许出现在 file/ 目录。 */
let adapterPromise: Promise<FileAdapter> | null = null;

/** 单例适配器，供各页面复用。 */
export function getFileAdapter(): Promise<FileAdapter> {
  adapterPromise ??= createFileAdapter();
  return adapterPromise;
}

export async function createFileAdapter(): Promise<FileAdapter> {
  if (/Android/i.test(navigator.userAgent)) {
    const { AndroidFileAdapter } = await import("./adapter.android");
    return new AndroidFileAdapter();
  }
  const { DesktopFileAdapter } = await import("./adapter.desktop");
  return new DesktopFileAdapter();
}
