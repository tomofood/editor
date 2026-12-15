import { beforeEach, describe, expect, it, vi } from "vitest";

import { FileAccessError } from "../../src/file/adapter";
import { AndroidFileAdapter, type AndroidFileIo } from "../../src/file/adapter.android";

const io = {
  showOpenFilePicker: vi.fn(),
  showSaveFilePicker: vi.fn(),
  showOpenDirPicker: vi.fn(),
  createNewDir: vi.fn(),
  createNewFile: vi.fn(),
  readDir: vi.fn(),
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

  it("最近文件有持久读授权时按 URI 读取", async () => {
    io.checkPersistedPickerUriPermission.mockResolvedValue(true);
    io.readFile.mockResolvedValue(new Uint8Array([1, 2, 3]));

    const data = await adapter.read({
      kind: "saf",
      uri: "content://doc/9",
      name: "最近.txt",
      persisted: true,
    });

    expect(io.checkPersistedPickerUriPermission).toHaveBeenCalledWith(
      { uri: "content://doc/9", documentTopTreeUri: null },
      "Read",
    );
    expect(Array.from(new Uint8Array(data))).toEqual([1, 2, 3]);
  });

  it("最近文件授权失效时抛 permission-denied 且不读取", async () => {
    io.checkPersistedPickerUriPermission.mockResolvedValue(false);
    io.checkPickerUriPermission.mockResolvedValue(false);

    await expect(
      adapter.read({ kind: "saf", uri: "content://doc/9", name: "最近.txt", persisted: true }),
    ).rejects.toMatchObject({ code: "permission-denied" });
    expect(io.readFile).not.toHaveBeenCalled();
  });

  it("选择导出目录并持久化 tree 授权", async () => {
    io.showOpenDirPicker.mockResolvedValue({
      uri: "content://tree/down/document",
      documentTopTreeUri: "content://tree/down",
    });
    io.getName.mockResolvedValue("Download");

    const dir = await adapter.pickDirectory();

    expect(io.showOpenDirPicker).toHaveBeenCalledWith({});
    expect(io.persistPickerUriPermission).toHaveBeenCalledWith({
      uri: "content://tree/down/document",
      documentTopTreeUri: "content://tree/down",
    });
    expect(dir).toEqual({
      kind: "saf",
      uri: "content://tree/down/document",
      treeUri: "content://tree/down",
      name: "Download",
    });
  });

  it("目录内创建子目录与图片文件", async () => {
    io.createNewDir.mockResolvedValue({ uri: "content://tree/assets", documentTopTreeUri: null });
    io.createNewFile.mockResolvedValue({ uri: "content://file/1", documentTopTreeUri: null });
    io.writeFile.mockResolvedValue(undefined);

    await adapter.writeInDirectory(
      {
        kind: "saf",
        uri: "content://tree/down/document",
        treeUri: "content://tree/down",
        name: "Download",
      },
      "报告_files/image-1.png",
      new Uint8Array([1, 2, 3]),
    );

    expect(io.createNewDir).toHaveBeenCalledWith(
      { uri: "content://tree/down/document", documentTopTreeUri: "content://tree/down" },
      "报告_files",
    );
    expect(io.createNewFile).toHaveBeenCalledWith(
      { uri: "content://tree/assets", documentTopTreeUri: null },
      "image-1.png",
      "image/png",
    );
    expect(io.writeFile).toHaveBeenCalledWith(
      { uri: "content://file/1", documentTopTreeUri: null },
      new Uint8Array([1, 2, 3]),
    );
  });

  it("SAF 无法读取同目录相对路径，需选择文件夹", async () => {
    await expect(
      adapter.readRelative(
        { kind: "saf", uri: "content://doc/1", name: "报告.md", persisted: true },
        "./报告_files/image-1.png",
      ),
    ).rejects.toMatchObject({ code: "unsupported" });
  });

  it("在已选目录内按路径读取文件", async () => {
    io.readDir
      .mockResolvedValueOnce([
        { type: "Dir", name: "报告_files", uri: { uri: "content://tree/assets" } },
      ])
      .mockResolvedValueOnce([
        { type: "File", name: "image-1.png", uri: { uri: "content://file/1" } },
      ]);
    io.readFile.mockResolvedValue(new Uint8Array([7, 8]));

    const data = await adapter.readInDirectory(
      {
        kind: "saf",
        uri: "content://tree/down/document",
        treeUri: "content://tree/down",
        name: "Download",
      },
      "报告_files/image-1.png",
    );

    expect(data && Array.from(new Uint8Array(data))).toEqual([7, 8]);

    io.readDir.mockResolvedValueOnce([]);
    await expect(
      adapter.readInDirectory(
        {
          kind: "saf",
          uri: "content://tree/down/document",
          treeUri: "content://tree/down",
          name: "Download",
        },
        "missing.png",
      ),
    ).resolves.toBeNull();
  });

  it("resolveStartup 用 getName 解析 content URI，不持久化授权", async () => {
    const uri = "content://com.android.externalstorage.documents/document/primary%3ADownload%2F%E6%A0%B7%E4%BE%8B.docx";
    io.getName.mockResolvedValue("样例.docx");

    await expect(adapter.resolveStartup(uri)).resolves.toEqual({
      kind: "saf",
      uri,
      name: "样例.docx",
      persisted: false,
    });
    expect(io.persistPickerUriPermission).not.toHaveBeenCalled();
  });

  it("resolveStartup 拒绝桌面路径与其它协议", async () => {
    await expect(adapter.resolveStartup("C:\\docs\\a.txt")).resolves.toBeNull();
    await expect(adapter.resolveStartup("https://example.com/a.pdf")).resolves.toBeNull();
  });
});
