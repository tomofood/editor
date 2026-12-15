import { decodeMarkdown } from "../converters/markdown";
import { decodeText } from "../converters/txt";
import { getFileAdapter } from "../file";
import { FileAccessError, type FileHandle } from "../file/adapter";
import { assertOpenableSize } from "../file/errors";
import { detectFormat, openBinaryDocument, openDocument } from "./document";
import { rememberLocation } from "./lastDir";
import { touchRecent } from "./recent";

/** 按扩展名把已读数据放进对应编辑器；不支持的类型抛 unsupported。 */
export function routeOpen(handle: FileHandle, data: ArrayBuffer): void {
  const format = detectFormat(handle.name);
  if (!format) {
    throw new FileAccessError("unsupported", `不支持的文件类型：${handle.name}`, {
      path: handle.name,
    });
  }
  if (format === "txt") {
    openDocument(handle, decodeText(data));
  } else if (format === "markdown") {
    openDocument(handle, decodeMarkdown(data));
  } else {
    openBinaryDocument(handle, data);
  }
  touchRecent(handle);
  rememberLocation(handle);
}

/** 读取并打开已有句柄（最近文件、启动文件）；失败抛 FileAccessError。 */
export async function openByHandle(handle: FileHandle): Promise<void> {
  const data = await (await getFileAdapter()).read(handle);
  assertOpenableSize(data);
  routeOpen(handle, data);
}
