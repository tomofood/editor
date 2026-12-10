import { beforeEach, describe, expect, it, vi } from "vitest";

import { FileAccessError } from "../../src/file/adapter";
import { DesktopFileAdapter, type DesktopFileIo } from "../../src/file/adapter.desktop";

const io = {
  openDialog: vi.fn(),
  saveDialog: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
};

const adapter = new DesktopFileAdapter(io as unknown as DesktopFileIo);

describe("DesktopFileAdapter", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("用户取消打开时返回 null", async () => {
    io.openDialog.mockResolvedValue(null);
    await expect(adapter.open()).resolves.toBeNull();
  });

  it("打开成功时返回路径句柄与内容", async () => {
    io.openDialog.mockResolvedValue("C:\\docs\\样例.txt");
    io.readFile.mockResolvedValue(new TextEncoder().encode("你好"));

    const result = await adapter.open({
      filters: [{ name: "文本", extensions: ["txt"] }],
    });

    expect(io.openDialog).toHaveBeenCalledWith({
      multiple: false,
      directory: false,
      filters: [{ name: "文本", extensions: ["txt"] }],
    });
    expect(result?.handle).toEqual({
      kind: "path",
      path: "C:\\docs\\样例.txt",
      name: "样例.txt",
    });
    expect(new TextDecoder().decode(result?.data)).toBe("你好");
  });

  it("文件不存在时抛 not-found", async () => {
    io.openDialog.mockResolvedValue("C:\\docs\\missing.txt");
    io.readFile.mockRejectedValue(new Error("No such file or directory (os error 2)"));

    await expect(adapter.open()).rejects.toMatchObject({ code: "not-found" });
  });

  it("权限拒绝时抛 permission-denied 并保留路径", async () => {
    io.openDialog.mockResolvedValue("C:\\docs\\secret.txt");
    io.readFile.mockRejectedValue(new Error("Access is denied. (os error 5)"));

    const error = await adapter.open().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(FileAccessError);
    expect(error).toMatchObject({
      code: "permission-denied",
      path: "C:\\docs\\secret.txt",
    });
  });

  it("创建只选路径不写文件，并转发扩展名过滤", async () => {
    io.saveDialog.mockResolvedValue("C:\\docs\\新建.md");

    const handle = await adapter.create({
      suggestedName: "新建.md",
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
    });

    expect(io.writeFile).not.toHaveBeenCalled();
    expect(io.saveDialog).toHaveBeenCalledWith({
      defaultPath: "新建.md",
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
    });
    expect(handle).toEqual({
      kind: "path",
      path: "C:\\docs\\新建.md",
      name: "新建.md",
    });
  });

  it("用户取消保存时返回 null", async () => {
    io.saveDialog.mockResolvedValue(null);
    await expect(adapter.create({ suggestedName: "新建.txt" })).resolves.toBeNull();
  });

  it("保存写回原路径并接受 ArrayBuffer", async () => {
    io.writeFile.mockResolvedValue(undefined);
    const data = new Uint8Array([1, 2, 3]).buffer;

    await adapter.save({ kind: "path", path: "C:\\docs\\a.bin", name: "a.bin" }, data);

    const [path, bytes] = io.writeFile.mock.calls[0];
    expect(path).toBe("C:\\docs\\a.bin");
    expect(Array.from(bytes as Uint8Array)).toEqual([1, 2, 3]);
  });

  it("保存时拒绝非桌面句柄", async () => {
    await expect(
      adapter.save(
        { kind: "saf", uri: "content://x", name: "x", persisted: true },
        new Uint8Array(),
      ),
    ).rejects.toMatchObject({ code: "unsupported" });
  });
});
