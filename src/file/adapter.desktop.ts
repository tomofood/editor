import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { mkdir, readFile, writeFile } from "@tauri-apps/plugin-fs";

import {
  FileAccessError,
  type CreateFileOptions,
  type DirectoryHandle,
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
  mkdir: typeof mkdir;
}

const defaultIo: DesktopFileIo = {
  openDialog,
  saveDialog,
  readFile,
  writeFile,
  mkdir,
};

function toDialogFilters(filters?: FileFilter[]) {
  return filters?.map((filter) => ({ name: filter.name, extensions: filter.extensions }));
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "");
}

function joinPath(base: string, relative: string): string {
  const clean = relative.replace(/^\.\//, "").replace(/^\/+/, "");
  return `${normalizePath(base)}/${clean}`;
}

function fromFileUri(uri: string): string {
  try {
    const path = decodeURIComponent(new URL(uri).pathname);
    return /^\/[A-Za-z]:/.test(path) ? path.slice(1) : path;
  } catch {
    return uri;
  }
}

function parentPath(path: string): string {
  const index = path.lastIndexOf("/");
  return index <= 0 ? path : path.slice(0, index);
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
      ...(options?.defaultPath ? { defaultPath: options.defaultPath } : {}),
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

  async resolveStartup(uri: string): Promise<FileHandle | null> {
    // 桌面端只接受文件路径；content:// 是 Android 的来源。
    if (/^(content|https?):/i.test(uri)) return null;
    const path = uri.startsWith("file://") ? fromFileUri(uri) : uri;
    return { kind: "path", path, name: baseName(path) };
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

  async read(handle: FileHandle): Promise<ArrayBuffer> {
    if (handle.kind !== "path") {
      throw new FileAccessError("unsupported", "当前平台不支持该文件句柄", {
        path: handle.name,
      });
    }
    try {
      return toArrayBuffer(await this.io.readFile(handle.path));
    } catch (error) {
      throw mapFsError(error, handle.path);
    }
  }

  async pickDirectory(): Promise<DirectoryHandle | null> {
    const selected = await this.io.openDialog({
      directory: true,
      multiple: false,
      recursive: true,
    });
    if (typeof selected !== "string") return null;
    return { kind: "path", path: selected };
  }

  async writeInDirectory(
    dir: DirectoryHandle,
    relativePath: string,
    data: Uint8Array | ArrayBuffer,
  ): Promise<void> {
    if (dir.kind !== "path") {
      throw new FileAccessError("unsupported", "当前平台不支持该目录句柄");
    }
    const full = joinPath(dir.path, relativePath);
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    try {
      await this.io.mkdir(parentPath(full), { recursive: true });
      await this.io.writeFile(full, bytes);
    } catch (error) {
      throw mapFsError(error, full);
    }
  }

  async readRelative(handle: FileHandle, relativePath: string): Promise<ArrayBuffer | null> {
    if (handle.kind !== "path") {
      throw new FileAccessError(
        "unsupported",
        "当前平台无法直接读取同目录图片，请选择图片所在文件夹。",
        { path: handle.name },
      );
    }
    return this.readOptional(joinPath(parentPath(normalizePath(handle.path)), relativePath));
  }

  async readInDirectory(dir: DirectoryHandle, relativePath: string): Promise<ArrayBuffer | null> {
    if (dir.kind !== "path") {
      throw new FileAccessError("unsupported", "当前平台不支持该目录句柄");
    }
    return this.readOptional(joinPath(dir.path, relativePath));
  }

  private async readOptional(path: string): Promise<ArrayBuffer | null> {
    try {
      return toArrayBuffer(await this.io.readFile(path));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/no such file|not found|cannot find|os error 2/i.test(message)) return null;
      throw mapFsError(error, path);
    }
  }
}
