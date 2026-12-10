import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";

import {
  FileAccessError,
  type CreateFileOptions,
  type FileAdapter,
  type FileFilter,
  type FileHandle,
  type OpenFileOptions,
  type OpenedFile,
} from "./adapter";

/** 桌面端 I/O 依赖，集中定义便于单测替换。 */
export interface DesktopFileIo {
  openDialog: typeof openDialog;
  saveDialog: typeof saveDialog;
  readFile: typeof readFile;
  writeFile: typeof writeFile;
}

const defaultIo: DesktopFileIo = {
  openDialog,
  saveDialog,
  readFile,
  writeFile,
};

function toDialogFilters(filters?: FileFilter[]) {
  return filters?.map((filter) => ({ name: filter.name, extensions: filter.extensions }));
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function mapFsError(error: unknown, path: string): FileAccessError {
  if (error instanceof FileAccessError) return error;

  const message = error instanceof Error ? error.message : String(error);
  if (/no such file|not found|cannot find|os error 2/i.test(message)) {
    return new FileAccessError("not-found", `文件不存在：${path}`, { cause: error, path });
  }
  if (/permission|access is denied|os error 5|denied/i.test(message)) {
    return new FileAccessError("permission-denied", `没有访问权限：${path}`, {
      cause: error,
      path,
    });
  }
  return new FileAccessError("io", `文件读写失败：${path}`, { cause: error, path });
}

export class DesktopFileAdapter implements FileAdapter {
  private readonly io: DesktopFileIo;

  constructor(io: DesktopFileIo = defaultIo) {
    this.io = io;
  }

  async open(options?: OpenFileOptions): Promise<OpenedFile | null> {
    const selected = await this.io.openDialog({
      multiple: false,
      directory: false,
      filters: toDialogFilters(options?.filters),
    });
    if (typeof selected !== "string") return null;

    try {
      const data = await this.io.readFile(selected);
      return {
        handle: { kind: "path", path: selected, name: baseName(selected) },
        data: toArrayBuffer(data),
      };
    } catch (error) {
      throw mapFsError(error, selected);
    }
  }

  async create(options: CreateFileOptions): Promise<FileHandle | null> {
    const selected = await this.io.saveDialog({
      defaultPath: options.suggestedName,
      filters: toDialogFilters(options.filters),
    });
    if (typeof selected !== "string") return null;
    return { kind: "path", path: selected, name: baseName(selected) };
  }

  async save(handle: FileHandle, data: Uint8Array | ArrayBuffer): Promise<void> {
    if (handle.kind !== "path") {
      throw new FileAccessError("unsupported", "当前平台不支持该文件句柄", {
        path: handle.name,
      });
    }
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    try {
      await this.io.writeFile(handle.path, bytes);
    } catch (error) {
      throw mapFsError(error, handle.path);
    }
  }
}
