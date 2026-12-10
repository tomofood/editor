import { beforeEach, describe, expect, it, vi } from "vitest";

import { FileAccessError } from "../../src/file/adapter";
import { AndroidFileAdapter, type AndroidFileIo } from "../../src/file/adapter.android";

const io = {
  showOpenFilePicker: vi.fn(),
  showSaveFilePicker: vi.fn(),
  getName: vi.fn(),
  persistPickerUriPermission: vi.fn(),
  checkPersistedPickerUriPermission: vi.fn(),
  checkPickerUriPermission: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
};

const adapter = new AndroidFileAdapter(io as unknown as AndroidFileIo);

describe("AndroidFileAdapter", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    io.persistPickerUriPermission.mockResolvedValue(undefined);
  });

  it("用户取消打开时返回 null", async () => {
    io.showOpenFilePicker.mockResolvedValue([]);
    await expect(adapter.open()).resolves.toBeNull();
  });

  it("打开成功时返回 SAF 句柄并持久化授权", async () => {
    io.showOpenFilePicker.mockResolvedValue([{ uri: "content://doc/1" }]);
    io.getName.mockResolvedValue("样例.txt");
    io.readFile.mockResolvedValue(new TextEncoder().encode("你好"));

    const result = await adapter.open({
      filters: [{ name: "文本", extensions: ["txt"] }],
    });

    expect(io.showOpenFilePicker).toHaveBeenCalledWith({
      multiple: false,
      mimeTypes: ["text/plain"],
      needWritePermission: true,
    });
    expect(io.persistPickerUriPermission).toHaveBeenCalledWith({ uri: "content://doc/1" });
    expect(result?.handle).toEqual({
      kind: "saf",
      uri: "content://doc/1",
      name: "样例.txt",
      persisted: true,
    });
    expect(new TextDecoder().decode(result?.data)).toBe("你好");
  });

  it("持久化失败时仍返回句柄但标记 persisted=false", async () => {
    io.showOpenFilePicker.mockResolvedValue([{ uri: "content://doc/2" }]);
    io.getName.mockResolvedValue("a.txt");
    io.persistPickerUriPermission.mockRejectedValue(new Error("provider unsupported"));
    io.readFile.mockResolvedValue(new Uint8Array());

    const result = await adapter.open();

    expect(result?.handle).toMatchObject({ persisted: false });
  });

  it("读取权限被拒时抛 permission-denied", async () => {
    io.showOpenFilePicker.mockResolvedValue([{ uri: "content://doc/3" }]);
    io.getName.mockResolvedValue("secret.txt");
    io.readFile.mockRejectedValue(new Error("Permission denied"));

    await expect(adapter.open()).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("创建返回 SAF 句柄", async () => {
    io.showSaveFilePicker.mockResolvedValue({ uri: "content://doc/new" });
    io.getName.mockResolvedValue("新建.txt");

    const handle = await adapter.create({ suggestedName: "新建.txt" });

    expect(io.showSaveFilePicker).toHaveBeenCalledWith("新建.txt", "text/plain");
    expect(handle).toEqual({
      kind: "saf",
      uri: "content://doc/new",
      name: "新建.txt",
      persisted: true,
    });
  });

  it("用户取消保存时返回 null", async () => {
    io.showSaveFilePicker.mockResolvedValue(null);
    await expect(adapter.create({ suggestedName: "新建.txt" })).resolves.toBeNull();
  });

  it("持久化授权失效且无临时授权时抛 permission-denied 且不写入", async () => {
    io.checkPersistedPickerUriPermission.mockResolvedValue(false);
    io.checkPickerUriPermission.mockResolvedValue(false);

    await expect(
      adapter.save(
        { kind: "saf", uri: "content://doc/1", name: "a.txt", persisted: true },
        new Uint8Array([1]),
      ),
    ).rejects.toMatchObject({ code: "permission-denied" });
    expect(io.writeFile).not.toHaveBeenCalled();
  });

  it("已持久化授权时写回 SAF URI", async () => {
    io.checkPersistedPickerUriPermission.mockResolvedValue(true);

    await adapter.save(
      { kind: "saf", uri: "content://doc/1", name: "a.txt", persisted: true },
      new Uint8Array([1, 2]),
    );

    expect(io.writeFile).toHaveBeenCalledWith("content://doc/1", new Uint8Array([1, 2]));
  });

  it("拒绝非 SAF 句柄", async () => {
    await expect(
      adapter.save({ kind: "path", path: "C:\\a.txt", name: "a.txt" }, new Uint8Array()),
    ).rejects.toBeInstanceOf(FileAccessError);
  });
});
