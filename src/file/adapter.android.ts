import {
  checkPersistedPickerUriPermission,
  checkPickerUriPermission,
  createNewDir,
  createNewFile,
  getName,
  persistPickerUriPermission,
  readDir,
  readFile,
  showOpenDirPicker,
  showOpenFilePicker,
  showSaveFilePicker,
  writeFile,
  type FsUri,
} from "tauri-plugin-android-fs-api";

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

/** Android SAF I/O 依赖，集中定义便于单测替换。 */
export interface AndroidFileIo {
  showOpenFilePicker: typeof showOpenFilePicker;
  showSaveFilePicker: typeof showSaveFilePicker;
  showOpenDirPicker: typeof showOpenDirPicker;
  createNewDir: typeof createNewDir;
  createNewFile: typeof createNewFile;
  readDir: typeof readDir;
  getName: typeof getName;
  persistPickerUriPermission: typeof persistPickerUriPermission;
  checkPersistedPickerUriPermission: typeof checkPersistedPickerUriPermission;
  checkPickerUriPermission: typeof checkPickerUriPermission;
  readFile: typeof readFile;
  writeFile: typeof writeFile;
}

const defaultIo: AndroidFileIo = {
  showOpenFilePicker,
  showSaveFilePicker,
  showOpenDirPicker,
  createNewDir,
  createNewFile,
  readDir,
  getName,
  persistPickerUriPermission,
  checkPersistedPickerUriPermission,
  checkPickerUriPermission,
  readFile,
  writeFile,
};

const MIME_BY_EXTENSION: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ppt: "application/vnd.ms-powerpoint",
  pdf: "application/pdf",
};

function mimeTypesForFilters(filters?: FileFilter[]): string[] | undefined {
  if (!filters?.length) return undefined;
  const mimeTypes = new Set<string>();
  for (const extension of filters.flatMap((filter) => filter.extensions)) {
    const mimeType = MIME_BY_EXTENSION[extension.toLowerCase()];
    if (!mimeType) return undefined;
    mimeTypes.add(mimeType);
  }
  return mimeTypes.size ? [...mimeTypes] : undefined;
}

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  tiff: "image/tiff",
};

function mimeTypeForName(name: string): string | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? IMAGE_MIME_BY_EXTENSION[extension] ?? null;
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function mapSafError(error: unknown, name: string): FileAccessError {
  if (error instanceof FileAccessError) return error;

  const message = error instanceof Error ? error.message : String(error);
  if (/permission|denied|security/i.test(message)) {
    return new FileAccessError("permission-denied", `没有访问权限：${name}`, {
      cause: error,
      path: name,
    });
  }
  if (/not found|does not exist|no such/i.test(message)) {
    return new FileAccessError("not-found", `文件不存在：${name}`, {
      cause: error,
      path: name,
    });
  }
  return new FileAccessError("io", `文件读写失败：${name}`, { cause: error, path: name });
}

export class AndroidFileAdapter implements FileAdapter {
  private readonly io: AndroidFileIo;

  constructor(io: AndroidFileIo = defaultIo) {
    this.io = io;
  }

  async open(options?: OpenFileOptions): Promise<OpenedFile | null> {
    const picked = await this.io.showOpenFilePicker({
      multiple: false,
      mimeTypes: mimeTypesForFilters(options?.filters),
      needWritePermission: true,
    });
    const uri = picked[0];
    if (!uri) return null;

    const name = await this.nameOf(uri);
    const persisted = await this.persist(uri);

    try {
      const data = await this.io.readFile(uri);
      return {
        handle: { kind: "saf", uri: uri.uri, name, persisted },
        data: toArrayBuffer(data),
      };
    } catch (error) {
      throw mapSafError(error, name);
    }
  }

  async resolveStartup(uri: string): Promise<FileHandle | null> {
    // 文件管理器通过 VIEW intent 传入 content://；部分旧应用传 file://。
    if (!/^(content|file):\/\//i.test(uri)) return null;
    const fsUri: FsUri = { uri, documentTopTreeUri: null };
    return { kind: "saf", uri, name: await this.nameOf(fsUri), persisted: false };
  }

  async create(options: CreateFileOptions): Promise<FileHandle | null> {
    const uri = await this.io.showSaveFilePicker(
      options.suggestedName,
      mimeTypeForName(options.suggestedName),
    );
    if (!uri) return null;

    const name = await this.nameOf(uri);
    const persisted = await this.persist(uri);
    return { kind: "saf", uri: uri.uri, name, persisted };
  }

  async save(handle: FileHandle, data: Uint8Array | ArrayBuffer): Promise<void> {
    if (handle.kind !== "saf") {
      throw new FileAccessError("unsupported", "当前平台不支持该文件句柄", {
        path: handle.name,
      });
    }

    const uri = handle.uri;
    const fsUri: FsUri = { uri, documentTopTreeUri: null };
    const hasPersisted = await this.hasPermission(
      this.io.checkPersistedPickerUriPermission(fsUri, "Write"),
    );
    const hasCurrent = hasPersisted
      ? true
      : await this.hasPermission(this.io.checkPickerUriPermission(fsUri, "Write"));
    if (!hasCurrent) {
      throw new FileAccessError("permission-denied", "文件授权已失效，请重新选择保存位置", {
        path: handle.name,
      });
    }

    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    try {
      await this.io.writeFile(uri, bytes);
    } catch (error) {
      throw mapSafError(error, handle.name);
    }
  }

  async read(handle: FileHandle): Promise<ArrayBuffer> {
    if (handle.kind !== "saf") {
      throw new FileAccessError("unsupported", "当前平台不支持该文件句柄", {
        path: handle.name,
      });
    }

    const fsUri: FsUri = { uri: handle.uri, documentTopTreeUri: null };
    const hasPersisted = await this.hasPermission(
      this.io.checkPersistedPickerUriPermission(fsUri, "Read"),
    );
    const hasCurrent = hasPersisted
      ? true
      : await this.hasPermission(this.io.checkPickerUriPermission(fsUri, "Read"));
    if (!hasCurrent) {
      throw new FileAccessError("permission-denied", "文件授权已失效，请重新选择文件", {
        path: handle.name,
      });
    }

    try {
      return toArrayBuffer(await this.io.readFile(fsUri));
    } catch (error) {
      throw mapSafError(error, handle.name);
    }
  }

  async pickDirectory(): Promise<DirectoryHandle | null> {
    const picked = await this.io.showOpenDirPicker({});
    if (!picked) return null;
    const name = await this.nameOf(picked);
    await this.persist(picked);
    return { kind: "saf", uri: picked.uri, treeUri: picked.documentTopTreeUri, name };
  }

  async writeInDirectory(
    dir: DirectoryHandle,
    relativePath: string,
    data: Uint8Array | ArrayBuffer,
  ): Promise<void> {
    if (dir.kind !== "saf") {
      throw new FileAccessError("unsupported", "当前平台不支持该目录句柄");
    }
    const segments = relativePath.split("/").filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) {
      throw new FileAccessError("io", "导出路径为空", { path: relativePath });
    }

    let current: FsUri = { uri: dir.uri, documentTopTreeUri: dir.treeUri };
    try {
      for (const segment of segments) {
        current = await this.io.createNewDir(current, segment);
      }
      const file = await this.io.createNewFile(
        current,
        fileName,
        mimeTypeForName(fileName) ?? "application/octet-stream",
      );
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      await this.io.writeFile(file, bytes);
    } catch (error) {
      throw mapSafError(error, relativePath);
    }
  }

  async readRelative(handle: FileHandle): Promise<ArrayBuffer | null> {
    throw new FileAccessError(
      "unsupported",
      "Android 无法直接读取同目录图片，请选择图片所在文件夹。",
      { path: handle.name },
    );
  }

  async readInDirectory(dir: DirectoryHandle, relativePath: string): Promise<ArrayBuffer | null> {
    if (dir.kind !== "saf") {
      throw new FileAccessError("unsupported", "当前平台不支持该目录句柄");
    }
    const segments = relativePath.split("/").filter(Boolean);
    let current: FsUri = { uri: dir.uri, documentTopTreeUri: dir.treeUri };
    try {
      for (const segment of segments) {
        const entries = await this.io.readDir(current);
        const hit = entries.find((entry) => entry.name === segment);
        if (!hit) return null;
        current = hit.uri;
      }
      return toArrayBuffer(await this.io.readFile(current));
    } catch (error) {
      throw mapSafError(error, relativePath);
    }
  }

  private async nameOf(uri: FsUri): Promise<string> {
    try {
      return await this.io.getName(uri);
    } catch {
      const tail = uri.uri.split("/").pop() || uri.uri;
      try {
        return decodeURIComponent(tail);
      } catch {
        return tail;
      }
    }
  }

  /** 持久化授权失败不算致命：本次会话仍可读写，但重启后需重新选择。 */
  private async persist(uri: FsUri): Promise<boolean> {
    try {
      await this.io.persistPickerUriPermission(uri);
      return true;
    } catch {
      return false;
    }
  }

  private async hasPermission(check: Promise<boolean>): Promise<boolean> {
    try {
      return await check;
    } catch {
      return false;
    }
  }
}
