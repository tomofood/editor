/**
 * 文件访问抽象层：业务代码唯一的文件出入口（PRD §4）。
 *
 * 句柄持久化策略：
 * - Windows：句柄就是普通路径，重启后仍可直接读写，无需重新授权。
 * - Android：句柄是 SAF content URI。打开/创建时必须调用
 *   takePersistableUriPermission 持久化读/写授权；重启后若授权失效，
 *   适配器返回 permission-denied，由 UI 提示用户重新选择文件，
 *   不得直接崩溃或静默丢数据。
 *
 * 转换层与 UI 只能依赖本文件的类型与 FileAdapter 接口，禁止直接调用
 * 平台文件 API，也不得在 file/ 之外写平台判断。
 */

export type FileFormat = "txt" | "markdown" | "docx" | "xlsx" | "pptx" | "pdf";

export interface FileFilter {
  name: string;
  /** 不带点，例如 ["txt", "md"]；空数组表示所有文件。 */
  extensions: string[];
}

export interface OpenFileOptions {
  filters?: FileFilter[];
}

export interface CreateFileOptions {
  /** 建议文件名（含扩展名）。 */
  suggestedName: string;
  filters?: FileFilter[];
}

export type FileHandle =
  | { kind: "path"; path: string; name: string }
  | { kind: "saf"; uri: string; name: string; persisted: boolean };

export interface OpenedFile {
  handle: FileHandle;
  data: ArrayBuffer;
}

export type FileErrorCode =
  | "cancelled"
  | "not-found"
  | "permission-denied"
  | "unsupported"
  | "too-large"
  | "io";

export class FileAccessError extends Error {
  readonly code: FileErrorCode;
  readonly path?: string;
  readonly cause?: unknown;

  constructor(
    code: FileErrorCode,
    message: string,
    options?: { cause?: unknown; path?: string },
  ) {
    super(message);
    this.name = "FileAccessError";
    this.code = code;
    this.path = options?.path;
    this.cause = options?.cause;
  }
}

export interface FileAdapter {
  /** 弹出系统打开对话框；用户取消返回 null。读失败抛 FileAccessError。 */
  open(options?: OpenFileOptions): Promise<OpenedFile | null>;

  /** 弹出系统保存对话框并返回新句柄；用户取消返回 null。不写入文件。 */
  create(options: CreateFileOptions): Promise<FileHandle | null>;

  /** 写回已有句柄；失败抛 FileAccessError。 */
  save(handle: FileHandle, data: Uint8Array | ArrayBuffer): Promise<void>;
}
