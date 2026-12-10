import {
  checkPersistedPickerUriPermission,
  checkPickerUriPermission,
  getName,
  persistPickerUriPermission,
  readFile,
  showOpenFilePicker,
  showSaveFilePicker,
  writeFile,
  type FsUri,
} from "tauri-plugin-android-fs-api";

import {
  FileAccessError,
  type CreateFileOptions,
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
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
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

function mimeTypeForName(name: string): string | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? null;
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

  private async nameOf(uri: FsUri): Promise<string> {
    try {
      return await this.io.getName(uri);
    } catch {
      return uri.uri.split("/").pop() || uri.uri;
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
